package com.dilocondibujos;

import com.dilocondibujos.domain.ClientIdentity;
import com.dilocondibujos.domain.ErrorCode;
import com.dilocondibujos.domain.GameException;
import com.dilocondibujos.domain.GameSnapshot;
import com.dilocondibujos.domain.GameStatus;
import com.dilocondibujos.domain.Team;
import com.dilocondibujos.domain.TurnOutcome;
import com.dilocondibujos.service.GameEngineService;
import com.dilocondibujos.service.SettingsService;
import com.dilocondibujos.support.TestWsClient;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.TestPropertySource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@TestPropertySource(properties = {
        "app.game.override-turn-duration-ms=650",
        "app.game.timer-tick-ms=150",
        "app.game.auto-advance-delay-ms=700"
})
class TimerAndConcurrencyIntegrationTest {

    @TempDir
    static Path tempDir;

    @DynamicPropertySource
    static void registerProperties(DynamicPropertyRegistry registry) {
        registry.add("app.db.path", () -> tempDir.resolve("timer-test.db").toString());
    }

    @LocalServerPort
    int port;

    @Autowired
    SettingsService settingsService;

    @Autowired
    GameEngineService engine;

    @Autowired
    ObjectMapper objectMapper;

    @Test
    void ca06ServerAuthoritativeTimerExpiresAndRejectsLateMarkGuessed() throws Exception {
        settingsService.updateSettings(60, 2, "Equipo Sol", "Equipo Ola", true, null);
        GameEngineService.CreatedGame game = engine.createGame();
        var ana = engine.joinPlayer(game.roomCode(), "Ana", Team.TEAM_1);
        var sofia = engine.joinPlayer(game.roomCode(), "Sofía", Team.TEAM_2);

        engine.startGame(game.roomCode(), game.hostToken());

        String hostUrl = "ws://localhost:" + port + "/sayItWithDrawings/ws?roomCode=" + game.roomCode() + "&role=HOST&token=" + game.hostToken();
        String anaUrl = "ws://localhost:" + port + "/sayItWithDrawings/ws?roomCode=" + game.roomCode() + "&role=PLAYER&token=" + ana.playerToken();
        String sofiaUrl = "ws://localhost:" + port + "/sayItWithDrawings/ws?roomCode=" + game.roomCode() + "&role=PLAYER&token=" + sofia.playerToken();

        try (TestWsClient hostWs = TestWsClient.open(hostUrl, objectMapper);
             TestWsClient anaWs = TestWsClient.open(anaUrl, objectMapper);
             TestWsClient sofiaWs = TestWsClient.open(sofiaUrl, objectMapper)) {

            hostWs.awaitEvent("GAME_STATE_UPDATED", 3000);
            anaWs.awaitEvent("GAME_STATE_UPDATED", 3000);
            sofiaWs.awaitEvent("GAME_STATE_UPDATED", 3000);

            // Start drawing
            anaWs.send("START_DRAWING");
            JsonNode secretWord = anaWs.awaitEvent("DRAWER_SECRET_WORD", 3000);
            assertThat(secretWord.path("payload").path("word").asString()).isNotBlank();

            // Non-drawer (Sofía) and Host cannot send MARK_GUESSED
            sofiaWs.send("MARK_GUESSED");
            JsonNode sofiaErr = sofiaWs.awaitEvent("ERROR", 3000);
            assertThat(sofiaErr.path("payload").path("code").asString()).isEqualTo("FORBIDDEN");

            hostWs.send("MARK_GUESSED");
            JsonNode hostErr = hostWs.awaitEvent("ERROR", 3000);
            assertThat(hostErr.path("payload").path("code").asString()).isEqualTo("FORBIDDEN");

            // Wait for server-authoritative timer to expire (650ms)
            JsonNode tick = hostWs.awaitEvent("TIMER_TICK", 3000);
            assertThat(tick.path("payload").has("remainingSeconds")).isTrue();
            assertThat(tick.path("payload").has("endsAtEpochMs")).isTrue();

            JsonNode finished = hostWs.awaitEvent("TURN_FINISHED", 3000);
            assertThat(finished.path("payload").path("outcome").asString()).isEqualTo("TIMEOUT");
            assertThat(finished.path("payload").path("awardedTeam").isNull()).isTrue();
            assertThat(finished.path("payload").path("scores").path("TEAM_1").asInt()).isZero();
            assertThat(finished.path("payload").path("revealedWord").asString())
                    .isEqualTo(secretWord.path("payload").path("word").asString());

            // Late MARK_GUESSED from active drawer MUST be rejected with TURN_TIME_EXPIRED
            anaWs.send("MARK_GUESSED");
            JsonNode lateErr = anaWs.awaitEvent("ERROR", 3000);
            assertThat(lateErr.path("payload").path("code").asString()).isEqualTo("TURN_TIME_EXPIRED");

            // Score remains 0
            GameSnapshot afterTimeout = engine.getGameSnapshot(game.roomCode());
            assertThat(afterTimeout.status()).isEqualTo(GameStatus.TURN_RESULT);
            assertThat(afterTimeout.activeTurn().outcome()).isEqualTo(TurnOutcome.TIMEOUT);
            assertThat(afterTimeout.scores().get(Team.TEAM_1)).isZero();
        }
    }

    @Test
    void concurrentMarkGuessedAttemptsNeverDoubleAwardScore() throws Exception {
        settingsService.updateSettings(60, 2, "Equipo Sol", "Equipo Ola", true, null);
        GameEngineService.CreatedGame game = engine.createGame();
        var ana = engine.joinPlayer(game.roomCode(), "Ana", Team.TEAM_1);
        engine.joinPlayer(game.roomCode(), "Sofía", Team.TEAM_2);

        engine.startGame(game.roomCode(), game.hostToken());
        ClientIdentity anaIdentity = new ClientIdentity.PlayerIdentity(game.roomCode(), ana.playerId(), ana.name(), Team.TEAM_1);
        engine.handleStartDrawing(anaIdentity);

        int threads = 8;
        CountDownLatch startGate = new CountDownLatch(1);
        AtomicInteger successes = new AtomicInteger(0);
        AtomicInteger rejections = new AtomicInteger(0);

        try (ExecutorService pool = Executors.newFixedThreadPool(threads)) {
            List<Future<?>> futures = new ArrayList<>();
            for (int i = 0; i < threads; i++) {
                futures.add(pool.submit(() -> {
                    try {
                        startGate.await();
                        engine.handleMarkGuessed(anaIdentity);
                        successes.incrementAndGet();
                    } catch (GameException ex) {
                        rejections.incrementAndGet();
                    } catch (InterruptedException ex) {
                        Thread.currentThread().interrupt();
                    }
                }));
            }
            startGate.countDown();
            for (Future<?> f : futures) {
                f.get();
            }
        }

        // Exactly 1 thread wins, all other 7 are rejected cleanly
        assertThat(successes.get()).isEqualTo(1);
        assertThat(rejections.get()).isEqualTo(threads - 1);

        GameSnapshot snap = engine.getGameSnapshot(game.roomCode());
        assertThat(snap.status()).isEqualTo(GameStatus.TURN_RESULT);
        assertThat(snap.scores().get(Team.TEAM_1)).isEqualTo(1);

        // Subsequent attempt is rejected
        assertThatThrownBy(() -> engine.handleMarkGuessed(anaIdentity))
                .isInstanceOf(GameException.class)
                .extracting(e -> ((GameException) e).errorCode())
                .isEqualTo(ErrorCode.INVALID_GAME_STATE);
    }

    @Test
    void autoAdvancesToNextTurnAfterGuessedAndToGameOverAfterTimeout() throws Exception {
        settingsService.updateSettings(60, 1, "Equipo Sol", "Equipo Ola", true, null);
        GameEngineService.CreatedGame game = engine.createGame();
        var ana = engine.joinPlayer(game.roomCode(), "Ana", Team.TEAM_1);
        var sofia = engine.joinPlayer(game.roomCode(), "Sofía", Team.TEAM_2);

        engine.startGame(game.roomCode(), game.hostToken());

        String hostUrl = "ws://localhost:" + port + "/sayItWithDrawings/ws?roomCode=" + game.roomCode() + "&role=HOST&token=" + game.hostToken();
        String anaUrl = "ws://localhost:" + port + "/sayItWithDrawings/ws?roomCode=" + game.roomCode() + "&role=PLAYER&token=" + ana.playerToken();
        String sofiaUrl = "ws://localhost:" + port + "/sayItWithDrawings/ws?roomCode=" + game.roomCode() + "&role=PLAYER&token=" + sofia.playerToken();

        try (TestWsClient hostWs = TestWsClient.open(hostUrl, objectMapper);
             TestWsClient anaWs = TestWsClient.open(anaUrl, objectMapper);
             TestWsClient sofiaWs = TestWsClient.open(sofiaUrl, objectMapper)) {

            hostWs.awaitEvent("GAME_STATE_UPDATED", 3000);
            anaWs.awaitEvent("GAME_STATE_UPDATED", 3000);
            sofiaWs.awaitEvent("GAME_STATE_UPDATED", 3000);

            // Turn 1: Ana draws and marks guessed -> should auto-advance to Sofía TURN_READY
            anaWs.send("START_DRAWING");
            anaWs.awaitEvent("DRAWER_SECRET_WORD", 3000);
            anaWs.send("MARK_GUESSED");

            JsonNode turn1Finished = hostWs.awaitEvent("TURN_FINISHED", 3000);
            assertThat(turn1Finished.path("payload").path("outcome").asString()).isEqualTo("GUESSED");

            JsonNode autoTurn2 = hostWs.awaitEventMatching(
                    "GAME_STATE_UPDATED",
                    msg -> "TURN_READY".equals(msg.path("payload").path("status").asString())
                            && "Sofía".equals(msg.path("payload").path("activeTurn").path("drawerName").asString()),
                    3000
            );
            assertThat(autoTurn2.path("payload").path("scores").path("TEAM_1").asInt()).isEqualTo(1);

            // Turn 2: Sofía starts drawing and times out -> should auto-advance to GAME_OVER
            sofiaWs.send("START_DRAWING");
            sofiaWs.awaitEvent("DRAWER_SECRET_WORD", 3000);

            JsonNode turn2Finished = hostWs.awaitEvent("TURN_FINISHED", 3000);
            assertThat(turn2Finished.path("payload").path("outcome").asString()).isEqualTo("TIMEOUT");

            JsonNode autoGameOver = hostWs.awaitEventMatching(
                    "GAME_STATE_UPDATED",
                    msg -> "GAME_OVER".equals(msg.path("payload").path("status").asString()),
                    3000
            );
            assertThat(autoGameOver.path("payload").path("scores").path("TEAM_1").asInt()).isEqualTo(1);
            assertThat(autoGameOver.path("payload").path("scores").path("TEAM_2").asInt()).isZero();
        }
    }
}
