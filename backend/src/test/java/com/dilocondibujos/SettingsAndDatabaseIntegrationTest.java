package com.dilocondibujos;

import com.dilocondibujos.domain.Word;
import com.dilocondibujos.repository.WordRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Path;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class SettingsAndDatabaseIntegrationTest {

    @TempDir
    static Path tempDir;

    @DynamicPropertySource
    static void registerProperties(DynamicPropertyRegistry registry) {
        registry.add("app.db.path", () -> tempDir.resolve("settings-test.db").toString());
    }

    @LocalServerPort
    int port;

    @Autowired
    JdbcClient jdbcClient;

    @Autowired
    WordRepository wordRepository;

    @Autowired
    ObjectMapper objectMapper;

    private final HttpClient http = HttpClient.newHttpClient();

    private String baseUrl() {
        return "http://localhost:" + port + "/sayItWithDrawings";
    }

    @Test
    void databaseIsConfiguredWithWalModeForeignKeysAndSpanishWordSeed() {
        String journalMode = jdbcClient.sql("PRAGMA journal_mode;")
                .query(String.class)
                .single();
        Integer foreignKeys = jdbcClient.sql("PRAGMA foreign_keys;")
                .query(Integer.class)
                .single();

        assertThat(journalMode).isEqualToIgnoringCase("wal");
        assertThat(foreignKeys).isEqualTo(1);

        List<Word> words = wordRepository.findAll();
        assertThat(words).hasSize(200);

        Set<String> categories = words.stream().map(Word::category).collect(Collectors.toSet());
        assertThat(categories).containsExactlyInAnyOrder(
                "Animales",
                "Comida y Bebida",
                "Objetos",
                "Acciones",
                "Lugares",
                "Fantasía y Diversión",
                "Cine",
                "Fútbol"
        );
    }

    @Test
    void ca01SettingsPersistAndApplyToNewGames() throws Exception {
        // Default settings check
        HttpResponse<String> initialResp = http.send(
                HttpRequest.newBuilder(URI.create(baseUrl() + "/api/settings")).GET().build(),
                HttpResponse.BodyHandlers.ofString()
        );
        assertThat(initialResp.statusCode()).isEqualTo(200);
        JsonNode initial = objectMapper.readTree(initialResp.body());
        assertThat(initial.get("turnDurationSeconds").asInt()).isEqualTo(60);
        assertThat(initial.get("maxRounds").asInt()).isEqualTo(5);
        assertThat(initial.get("team1Name").asString()).isEqualTo("Equipo Sol");
        assertThat(initial.get("team2Name").asString()).isEqualTo("Equipo Ola");
        assertThat(initial.get("soundEnabled").asBoolean()).isTrue();

        // Update settings to 45s and 3 rounds (CA-01)
        String putBody = """
                {
                  "turnDurationSeconds": 45,
                  "maxRounds": 3,
                  "team1Name": "Estrellas",
                  "team2Name": "Cometas",
                  "soundEnabled": false,
                  "customBaseUrl": "http://192.168.10.5:5173/"
                }
                """;
        HttpResponse<String> putResp = http.send(
                HttpRequest.newBuilder(URI.create(baseUrl() + "/api/settings"))
                        .header("Content-Type", "application/json")
                        .PUT(HttpRequest.BodyPublishers.ofString(putBody))
                        .build(),
                HttpResponse.BodyHandlers.ofString()
        );
        assertThat(putResp.statusCode()).isEqualTo(200);
        JsonNode updated = objectMapper.readTree(putResp.body());
        assertThat(updated.get("turnDurationSeconds").asInt()).isEqualTo(45);
        assertThat(updated.get("maxRounds").asInt()).isEqualTo(3);
        assertThat(updated.get("team1Name").asString()).isEqualTo("Estrellas");
        assertThat(updated.get("team2Name").asString()).isEqualTo("Cometas");
        assertThat(updated.get("soundEnabled").asBoolean()).isFalse();
        assertThat(updated.get("customBaseUrl").asString()).isEqualTo("http://192.168.10.5:5173");

        // Verify GET /api/system/network reflects customBaseUrl when configured
        HttpResponse<String> netResp = http.send(
                HttpRequest.newBuilder(URI.create(baseUrl() + "/api/system/network")).GET().build(),
                HttpResponse.BodyHandlers.ofString()
        );
        assertThat(netResp.statusCode()).isEqualTo(200);
        JsonNode netJson = objectMapper.readTree(netResp.body());
        assertThat(netJson.get("detectedIp").asString()).isNotBlank();
        assertThat(netJson.get("suggestedJoinBaseUrl").asString()).isEqualTo("http://192.168.10.5:5173");

        // Verify new game inherits updated settings
        HttpResponse<String> createGameResp = http.send(
                HttpRequest.newBuilder(URI.create(baseUrl() + "/api/games"))
                        .POST(HttpRequest.BodyPublishers.noBody())
                        .build(),
                HttpResponse.BodyHandlers.ofString()
        );
        assertThat(createGameResp.statusCode()).isEqualTo(201);
        JsonNode created = objectMapper.readTree(createGameResp.body());
        JsonNode gameSettings = created.path("state").path("settings");
        assertThat(gameSettings.get("turnDurationSeconds").asInt()).isEqualTo(45);
        assertThat(gameSettings.get("maxRounds").asInt()).isEqualTo(3);
        assertThat(gameSettings.get("team1Name").asString()).isEqualTo("Estrellas");
        assertThat(gameSettings.get("team2Name").asString()).isEqualTo("Cometas");

        // Reset customBaseUrl to null and check auto-detected URL uses port 5173
        String resetBody = """
                {
                  "turnDurationSeconds": 60,
                  "maxRounds": 5,
                  "team1Name": "Equipo Sol",
                  "team2Name": "Equipo Ola",
                  "soundEnabled": true,
                  "customBaseUrl": null
                }
                """;
        HttpResponse<String> resetResp = http.send(
                HttpRequest.newBuilder(URI.create(baseUrl() + "/api/settings"))
                        .header("Content-Type", "application/json")
                        .PUT(HttpRequest.BodyPublishers.ofString(resetBody))
                        .build(),
                HttpResponse.BodyHandlers.ofString()
        );
        assertThat(resetResp.statusCode()).isEqualTo(200);

        HttpResponse<String> autoNetResp = http.send(
                HttpRequest.newBuilder(URI.create(baseUrl() + "/api/system/network")).GET().build(),
                HttpResponse.BodyHandlers.ofString()
        );
        JsonNode autoNet = objectMapper.readTree(autoNetResp.body());
        assertThat(autoNet.get("suggestedJoinBaseUrl").asString())
                .isEqualTo("http://" + autoNet.get("detectedIp").asString() + ":5173");
    }

    @Test
    void settingsValidationRejectsInvalidValuesWithStandardError() throws Exception {
        String invalidDuration = """
                {
                  "turnDurationSeconds": 10,
                  "maxRounds": 5,
                  "team1Name": "Equipo Sol",
                  "team2Name": "Equipo Ola",
                  "soundEnabled": true,
                  "customBaseUrl": null
                }
                """;
        HttpResponse<String> resp1 = http.send(
                HttpRequest.newBuilder(URI.create(baseUrl() + "/api/settings"))
                        .header("Content-Type", "application/json")
                        .PUT(HttpRequest.BodyPublishers.ofString(invalidDuration))
                        .build(),
                HttpResponse.BodyHandlers.ofString()
        );
        assertThat(resp1.statusCode()).isEqualTo(400);
        JsonNode err1 = objectMapper.readTree(resp1.body());
        assertThat(err1.get("code").asString()).isEqualTo("VALIDATION_ERROR");
        assertThat(err1.get("message").asString()).isNotBlank();

        String invalidRounds = """
                {
                  "turnDurationSeconds": 60,
                  "maxRounds": 25,
                  "team1Name": "Equipo Sol",
                  "team2Name": "Equipo Ola",
                  "soundEnabled": true,
                  "customBaseUrl": null
                }
                """;
        HttpResponse<String> resp2 = http.send(
                HttpRequest.newBuilder(URI.create(baseUrl() + "/api/settings"))
                        .header("Content-Type", "application/json")
                        .PUT(HttpRequest.BodyPublishers.ofString(invalidRounds))
                        .build(),
                HttpResponse.BodyHandlers.ofString()
        );
        assertThat(resp2.statusCode()).isEqualTo(400);
        assertThat(objectMapper.readTree(resp2.body()).get("code").asString()).isEqualTo("VALIDATION_ERROR");

        String shortTeamName = """
                {
                  "turnDurationSeconds": 60,
                  "maxRounds": 5,
                  "team1Name": "A",
                  "team2Name": "Equipo Ola",
                  "soundEnabled": true,
                  "customBaseUrl": null
                }
                """;
        HttpResponse<String> resp3 = http.send(
                HttpRequest.newBuilder(URI.create(baseUrl() + "/api/settings"))
                        .header("Content-Type", "application/json")
                        .PUT(HttpRequest.BodyPublishers.ofString(shortTeamName))
                        .build(),
                HttpResponse.BodyHandlers.ofString()
        );
        assertThat(resp3.statusCode()).isEqualTo(400);
        assertThat(objectMapper.readTree(resp3.body()).get("code").asString()).isEqualTo("VALIDATION_ERROR");
    }
}
