package com.dilocondibujos;

import com.dilocondibujos.support.TestWsClient;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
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
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class RealtimeWebSocketAndCanvasIntegrationTest {

    @TempDir
    static Path tempDir;

    @DynamicPropertySource
    static void registerProperties(DynamicPropertyRegistry registry) {
        registry.add("app.db.path", () -> tempDir.resolve("ws-canvas-test.db").toString());
    }

    @LocalServerPort
    int port;

    @Autowired
    ObjectMapper objectMapper;

    private final HttpClient http = HttpClient.newHttpClient();

    private String restUrl(String path) {
        return "http://localhost:" + port + "/sayItWithDrawings" + path;
    }

    private String wsUrl(String roomCode, String role, String token) {
        return "ws://localhost:" + port + "/sayItWithDrawings/ws?roomCode=" + roomCode + "&role=" + role + "&token=" + token;
    }

    @Test
    void fullRealtimeFlowCanvasSyncSecretWordPrivacyAndReconnection() throws Exception {
        // 1. Create game via REST
        HttpResponse<String> createResp = http.send(
                HttpRequest.newBuilder(URI.create(restUrl("/api/games")))
                        .POST(HttpRequest.BodyPublishers.noBody())
                        .build(),
                HttpResponse.BodyHandlers.ofString()
        );
        assertThat(createResp.statusCode()).isEqualTo(201);
        JsonNode created = objectMapper.readTree(createResp.body());
        String roomCode = created.get("roomCode").asString();
        String hostToken = created.get("hostToken").asString();

        // 2. Host connects via WS -> receives initial GAME_STATE_UPDATED
        try (TestWsClient hostWs = TestWsClient.open(wsUrl(roomCode, "HOST", hostToken), objectMapper)) {
            JsonNode initialLobby = hostWs.awaitEvent("GAME_STATE_UPDATED", 3000);
            assertThat(initialLobby.path("payload").path("status").asString()).isEqualTo("LOBBY");

            // CA-02: Ana joins via REST -> Host sees Ana in TEAM_1 in < 1s
            long joinStartMs = System.currentTimeMillis();
            HttpResponse<String> anaResp = http.send(
                    HttpRequest.newBuilder(URI.create(restUrl("/api/games/" + roomCode + "/players")))
                            .header("Content-Type", "application/json")
                            .POST(HttpRequest.BodyPublishers.ofString("{\"name\":\"Ana\",\"team\":\"TEAM_1\"}"))
                            .build(),
                    HttpResponse.BodyHandlers.ofString()
            );
            assertThat(anaResp.statusCode()).isEqualTo(201);
            JsonNode anaJson = objectMapper.readTree(anaResp.body());
            String anaToken = anaJson.get("playerToken").asString();

            JsonNode lobbyWithAna = hostWs.awaitMatching(
                    msg -> "GAME_STATE_UPDATED".equals(msg.path("type").asString())
                            && msg.path("payload").path("teams").path("TEAM_1").size() == 1,
                    1000
            );
            long elapsedMs = System.currentTimeMillis() - joinStartMs;
            assertThat(elapsedMs).isLessThan(1000);
            assertThat(lobbyWithAna.path("payload").path("teams").path("TEAM_1").get(0).path("name").asString())
                    .isEqualTo("Ana");

            // Sofía joins TEAM_2
            HttpResponse<String> sofiaResp = http.send(
                    HttpRequest.newBuilder(URI.create(restUrl("/api/games/" + roomCode + "/players")))
                            .header("Content-Type", "application/json")
                            .POST(HttpRequest.BodyPublishers.ofString("{\"name\":\"Sofía\",\"team\":\"TEAM_2\"}"))
                            .build(),
                    HttpResponse.BodyHandlers.ofString()
            );
            assertThat(sofiaResp.statusCode()).isEqualTo(201);
            String sofiaToken = objectMapper.readTree(sofiaResp.body()).get("playerToken").asString();

            // Start game via REST
            HttpResponse<String> startResp = http.send(
                    HttpRequest.newBuilder(URI.create(restUrl("/api/games/" + roomCode + "/start")))
                            .header("X-Host-Token", hostToken)
                            .POST(HttpRequest.BodyPublishers.noBody())
                            .build(),
                    HttpResponse.BodyHandlers.ofString()
            );
            assertThat(startResp.statusCode()).isEqualTo(200);
            assertThat(objectMapper.readTree(startResp.body()).path("status").asString()).isEqualTo("TURN_READY");

            try (TestWsClient anaWs = TestWsClient.open(wsUrl(roomCode, "PLAYER", anaToken), objectMapper);
                 TestWsClient sofiaWs = TestWsClient.open(wsUrl(roomCode, "PLAYER", sofiaToken), objectMapper)) {

                anaWs.awaitEvent("GAME_STATE_UPDATED", 3000);
                sofiaWs.awaitEvent("GAME_STATE_UPDATED", 3000);

                // PING -> PONG keepalive
                anaWs.send("PING");
                anaWs.awaitEvent("PONG", 3000);

                // Ana starts drawing
                anaWs.send("START_DRAWING");

                // ONLY Ana receives DRAWER_SECRET_WORD
                JsonNode secretMsg = anaWs.awaitEvent("DRAWER_SECRET_WORD", 3000);
                String secretWord = secretMsg.path("payload").path("word").asString();
                assertThat(secretWord).isNotBlank();
                assertThat(secretMsg.path("payload").path("category").asString()).isNotBlank();

                // Host receives GAME_STATE_UPDATED with status=DRAWING and revealedWord=null
                JsonNode hostDrawingState = hostWs.awaitMatching(
                        msg -> "GAME_STATE_UPDATED".equals(msg.path("type").asString())
                                && "DRAWING".equals(msg.path("payload").path("status").asString()),
                        3000
                );
                assertThat(hostDrawingState.path("payload").path("activeTurn").path("revealedWord").isNull()).isTrue();

                // REST GET /api/games/{roomCode} MUST also never leak revealedWord during DRAWING
                HttpResponse<String> getGameResp = http.send(
                        HttpRequest.newBuilder(URI.create(restUrl("/api/games/" + roomCode))).GET().build(),
                        HttpResponse.BodyHandlers.ofString()
                );
                assertThat(getGameResp.statusCode()).isEqualTo(200);
                assertThat(objectMapper.readTree(getGameResp.body()).path("activeTurn").path("revealedWord").isNull())
                        .isTrue();

                // CA-04: Ana draws 2 strokes -> Host receives STROKE_START, STROKE_POINTS, STROKE_END
                anaWs.send("STROKE_START", Map.of(
                        "strokeId", "s1",
                        "color", "#FF4D6D",
                        "size", 0.011,
                        "isEraser", false,
                        "point", Map.of("x", 0.25, "y", 0.35)
                ));
                JsonNode hostStrokeStart = hostWs.awaitEvent("STROKE_START", 3000);
                assertThat(hostStrokeStart.path("payload").path("strokeId").asString()).isEqualTo("s1");
                assertThat(hostStrokeStart.path("payload").path("color").asString()).isEqualTo("#FF4D6D");
                assertThat(hostStrokeStart.path("payload").path("isEraser").asBoolean()).isFalse();
                assertThat(hostStrokeStart.path("payload").has("isEraser")).isTrue();

                anaWs.send("STROKE_POINTS", Map.of(
                        "strokeId", "s1",
                        "points", List.of(Map.of("x", 0.30, "y", 0.40), Map.of("x", 0.40, "y", 0.50))
                ));
                JsonNode hostStrokePoints = hostWs.awaitEvent("STROKE_POINTS", 3000);
                assertThat(hostStrokePoints.path("payload").path("points")).hasSize(2);

                anaWs.send("STROKE_END", Map.of("strokeId", "s1"));
                JsonNode hostStrokeEnd = hostWs.awaitEvent("STROKE_END", 3000);
                assertThat(hostStrokeEnd.path("payload").path("strokeId").asString()).isEqualTo("s1");

                // Second stroke + UNDO
                anaWs.send("STROKE_START", Map.of(
                        "strokeId", "s2",
                        "color", "#2EC4B6",
                        "size", 0.022,
                        "isEraser", false,
                        "point", Map.of("x", 0.60, "y", 0.60)
                ));
                hostWs.awaitEvent("STROKE_START", 3000);

                anaWs.send("CANVAS_UNDO");
                JsonNode syncAfterUndo = hostWs.awaitEvent("CANVAS_SYNC", 3000);
                assertThat(syncAfterUndo.path("payload").path("strokes")).hasSize(1);
                assertThat(syncAfterUndo.path("payload").path("strokes").get(0).path("strokeId").asString())
                        .isEqualTo("s1");
                assertThat(syncAfterUndo.path("payload").path("strokes").get(0).path("points")).hasSize(3);

                // Reconnection test: Ana reconnects on a new socket -> receives GAME_STATE_UPDATED, CANVAS_SYNC, AND DRAWER_SECRET_WORD
                try (TestWsClient anaReconnect = TestWsClient.open(wsUrl(roomCode, "PLAYER", anaToken), objectMapper)) {
                    anaReconnect.awaitEvent("GAME_STATE_UPDATED", 3000);
                    JsonNode reconSync = anaReconnect.awaitEvent("CANVAS_SYNC", 3000);
                    assertThat(reconSync.path("payload").path("strokes")).hasSize(1);
                    JsonNode reconSecret = anaReconnect.awaitEvent("DRAWER_SECRET_WORD", 3000);
                    assertThat(reconSecret.path("payload").path("word").asString()).isEqualTo(secretWord);
                }

                // Reconnection test: Host reconnects -> receives GAME_STATE_UPDATED and CANVAS_SYNC, NEVER DRAWER_SECRET_WORD
                try (TestWsClient hostReconnect = TestWsClient.open(wsUrl(roomCode, "HOST", hostToken), objectMapper)) {
                    hostReconnect.awaitEvent("GAME_STATE_UPDATED", 3000);
                    JsonNode hostSync = hostReconnect.awaitEvent("CANVAS_SYNC", 3000);
                    assertThat(hostSync.path("payload").path("strokes")).hasSize(1);
                    List<JsonNode> extraHostEvents = hostReconnect.drainEvents(250);
                    assertThat(extraHostEvents)
                            .noneMatch(ev -> "DRAWER_SECRET_WORD".equals(ev.path("type").asString()));
                }

                // Verify Sofía NEVER received DRAWER_SECRET_WORD
                List<JsonNode> sofiaEvents = sofiaWs.drainEvents(250);
                assertThat(sofiaEvents)
                        .noneMatch(ev -> "DRAWER_SECRET_WORD".equals(ev.path("type").asString()));

                // CANVAS_CLEAR empties canvas
                anaWs.send("CANVAS_CLEAR");
                hostWs.awaitEvent("CANVAS_CLEAR", 3000);

                // CA-05: Ana marks guessed -> +1 point, word revealed, TURN_FINISHED + GAME_STATE_UPDATED
                anaWs.send("MARK_GUESSED");
                JsonNode turnFinished = hostWs.awaitEvent("TURN_FINISHED", 3000);
                assertThat(turnFinished.path("payload").path("outcome").asString()).isEqualTo("GUESSED");
                assertThat(turnFinished.path("payload").path("awardedTeam").asString()).isEqualTo("TEAM_1");
                assertThat(turnFinished.path("payload").path("revealedWord").asString()).isEqualTo(secretWord);
                assertThat(turnFinished.path("payload").path("scores").path("TEAM_1").asInt()).isEqualTo(1);

                JsonNode resultState = hostWs.awaitMatching(
                        msg -> "GAME_STATE_UPDATED".equals(msg.path("type").asString())
                                && "TURN_RESULT".equals(msg.path("payload").path("status").asString()),
                        3000
                );
                assertThat(resultState.path("payload").path("activeTurn").path("revealedWord").asString())
                        .isEqualTo(secretWord);
            }
        }
    }

    @Test
    void invalidWebSocketTokenReceivesErrorAndCloses() throws Exception {
        HttpResponse<String> createResp = http.send(
                HttpRequest.newBuilder(URI.create(restUrl("/api/games")))
                        .POST(HttpRequest.BodyPublishers.noBody())
                        .build(),
                HttpResponse.BodyHandlers.ofString()
        );
        String roomCode = objectMapper.readTree(createResp.body()).get("roomCode").asString();

        try (TestWsClient badClient = TestWsClient.open(wsUrl(roomCode, "HOST", "bad-token"), objectMapper)) {
            JsonNode err = badClient.awaitEvent("ERROR", 3000);
            assertThat(err.path("payload").path("code").asString()).isEqualTo("UNAUTHORIZED");
            int closeCode = badClient.awaitCloseCode(3000);
            assertThat(closeCode).isEqualTo(1008);
        }
    }
}
