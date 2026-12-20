package com.dilocondibujos;

import com.dilocondibujos.domain.ClientIdentity;
import com.dilocondibujos.domain.ErrorCode;
import com.dilocondibujos.domain.GameException;
import com.dilocondibujos.domain.GameSnapshot;
import com.dilocondibujos.domain.GameStatus;
import com.dilocondibujos.domain.Team;
import com.dilocondibujos.domain.TurnOutcome;
import com.dilocondibujos.domain.TurnRecord;
import com.dilocondibujos.repository.TurnRepository;
import com.dilocondibujos.service.GameEngineService;
import com.dilocondibujos.service.SettingsService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
class GameRotationAndLifecycleTest {

    @TempDir
    static Path tempDir;

    @DynamicPropertySource
    static void registerProperties(DynamicPropertyRegistry registry) {
        registry.add("app.db.path", () -> tempDir.resolve("rotation-test.db").toString());
    }

    @Autowired
    SettingsService settingsService;

    @Autowired
    GameEngineService engine;

    @Autowired
    TurnRepository turnRepository;

    @Test
    void ca02LobbyValidationDuplicateNamesKickAndMinPlayers() {
        settingsService.updateSettings(60, 2, "Equipo Sol", "Equipo Ola", true, null);
        GameEngineService.CreatedGame game = engine.createGame();

        assertThat(game.roomCode()).hasSize(4);
        assertThat(game.state().status()).isEqualTo(GameStatus.LOBBY);

        var ana = engine.joinPlayer(game.roomCode(), "  Ana  ", Team.TEAM_1);
        assertThat(ana.name()).isEqualTo("Ana");

        // Case-insensitive duplicate rejected
        assertThatThrownBy(() -> engine.joinPlayer(game.roomCode(), "ana", Team.TEAM_2))
                .isInstanceOf(GameException.class)
                .extracting(e -> ((GameException) e).errorCode())
                .isEqualTo(ErrorCode.DUPLICATE_PLAYER_NAME);

        // Cannot start with only TEAM_1 having players
        assertThatThrownBy(() -> engine.startGame(game.roomCode(), game.hostToken()))
                .isInstanceOf(GameException.class)
                .extracting(e -> ((GameException) e).errorCode())
                .isEqualTo(ErrorCode.MIN_PLAYERS_REQUIRED);

        // Wrong host token rejected
        assertThatThrownBy(() -> engine.kickPlayer(game.roomCode(), "wrong-token", ana.playerId()))
                .isInstanceOf(GameException.class)
                .extracting(e -> ((GameException) e).errorCode())
                .isEqualTo(ErrorCode.UNAUTHORIZED);

        // Kick works with valid host token and allows name reuse
        engine.kickPlayer(game.roomCode(), game.hostToken(), ana.playerId());
        GameSnapshot afterKick = engine.getGameSnapshot(game.roomCode());
        assertThat(afterKick.teams().get(Team.TEAM_1)).isEmpty();

        var anaAgain = engine.joinPlayer(game.roomCode(), "Ana", Team.TEAM_1);
        assertThat(anaAgain.name()).isEqualTo("Ana");
    }

    @Test
    void ca03Ca05Ca07ExactRotationScoringAndGameOver() {
        settingsService.updateSettings(60, 2, "Equipo Sol", "Equipo Ola", true, null);
        GameEngineService.CreatedGame game = engine.createGame();

        var ana = engine.joinPlayer(game.roomCode(), "Ana", Team.TEAM_1);
        var luis = engine.joinPlayer(game.roomCode(), "Luis", Team.TEAM_1);
        var sofia = engine.joinPlayer(game.roomCode(), "Sofía", Team.TEAM_2);
        var carlos = engine.joinPlayer(game.roomCode(), "Carlos", Team.TEAM_2);

        GameSnapshot snap = engine.startGame(game.roomCode(), game.hostToken());
        assertThat(snap.status()).isEqualTo(GameStatus.TURN_READY);

        List<String> assignedDrawers = new ArrayList<>();
        Set<String> seenWords = new HashSet<>();

        // 4 consecutive turns: Ana (R1) -> Sofía (R1) -> Luis (R2) -> Carlos (R2)
        for (int turnIdx = 0; turnIdx < 4; turnIdx++) {
            snap = engine.getGameSnapshot(game.roomCode());
            assertThat(snap.status()).isEqualTo(GameStatus.TURN_READY);
            assertThat(snap.activeTurn().revealedWord()).isNull();
            assignedDrawers.add(snap.activeTurn().drawerName() + " (R" + snap.activeTurn().roundNumber() + ")");

            ClientIdentity drawerIdentity = new ClientIdentity.PlayerIdentity(
                    game.roomCode(),
                    snap.activeTurn().drawerId(),
                    snap.activeTurn().drawerName(),
                    snap.activeTurn().team()
            );

            engine.handleStartDrawing(drawerIdentity);
            GameSnapshot drawingSnap = engine.getGameSnapshot(game.roomCode());
            assertThat(drawingSnap.status()).isEqualTo(GameStatus.DRAWING);
            assertThat(drawingSnap.activeTurn().revealedWord()).isNull();

            // Team 1 guesses both turns, Team 2 skips one and guesses one
            if (turnIdx == 1) {
                GameSnapshot skipped = engine.skipTurn(game.roomCode(), game.hostToken());
                assertThat(skipped.activeTurn().outcome()).isEqualTo(TurnOutcome.SKIPPED);
                assertThat(skipped.activeTurn().revealedWord()).isNotBlank();
                seenWords.add(skipped.activeTurn().revealedWord());
            } else {
                engine.handleMarkGuessed(drawerIdentity);
                GameSnapshot resultSnap = engine.getGameSnapshot(game.roomCode());
                assertThat(resultSnap.status()).isEqualTo(GameStatus.TURN_RESULT);
                assertThat(resultSnap.activeTurn().outcome()).isEqualTo(TurnOutcome.GUESSED);
                assertThat(resultSnap.activeTurn().revealedWord()).isNotBlank();
                seenWords.add(resultSnap.activeTurn().revealedWord());
            }

            snap = engine.nextTurn(game.roomCode(), game.hostToken());
        }

        // CA-03 exact drawer sequence
        assertThat(assignedDrawers).containsExactly(
                "Ana (R1)", "Sofía (R1)", "Luis (R2)", "Carlos (R2)"
        );
        // Word non-repetition
        assertThat(seenWords).hasSize(4);

        // CA-07 game over & scores
        assertThat(snap.status()).isEqualTo(GameStatus.GAME_OVER);
        assertThat(snap.scores().get(Team.TEAM_1)).isEqualTo(2);
        assertThat(snap.scores().get(Team.TEAM_2)).isEqualTo(1);
        assertThat(snap.activeTurn()).isNull();
        assertThat(snap.nextDrawer()).isNull();

        // Turns persisted in SQLite
        List<TurnRecord> persistedTurns = turnRepository.findByGameId(game.gameId());
        assertThat(persistedTurns).hasSize(4);

        // Tiebreaker rejected when not tied
        assertThatThrownBy(() -> engine.startTiebreaker(game.roomCode(), game.hostToken()))
                .isInstanceOf(GameException.class)
                .extracting(e -> ((GameException) e).errorCode())
                .isEqualTo(ErrorCode.INVALID_GAME_STATE);

        // Rematch resets scores and round while preserving players
        GameSnapshot rematch = engine.startRematch(game.roomCode(), game.hostToken());
        assertThat(rematch.status()).isEqualTo(GameStatus.TURN_READY);
        assertThat(rematch.currentRound()).isEqualTo(1);
        assertThat(rematch.scores().get(Team.TEAM_1)).isZero();
        assertThat(rematch.scores().get(Team.TEAM_2)).isZero();
        assertThat(rematch.teams().get(Team.TEAM_1)).hasSize(2);
        assertThat(rematch.teams().get(Team.TEAM_2)).hasSize(2);
        assertThat(rematch.activeTurn().drawerId()).isEqualTo(ana.playerId());
        assertThat(rematch.nextDrawer().playerId()).isEqualTo(sofia.playerId());
        assertThat(luis.playerId()).isNotBlank();
        assertThat(carlos.playerId()).isNotBlank();
    }

    @Test
    void unevenTeamsRotationAndLateJoinerAndTiebreaker() {
        // Spec RN-02 example: Team 1 = [Ana, Luis], Team 2 = [Sofía, Carlos, Marta], 4 rounds
        settingsService.updateSettings(60, 4, "Sol", "Ola", true, null);
        GameEngineService.CreatedGame game = engine.createGame();

        engine.joinPlayer(game.roomCode(), "Ana", Team.TEAM_1);
        engine.joinPlayer(game.roomCode(), "Luis", Team.TEAM_1);
        engine.joinPlayer(game.roomCode(), "Sofía", Team.TEAM_2);
        engine.joinPlayer(game.roomCode(), "Carlos", Team.TEAM_2);
        engine.joinPlayer(game.roomCode(), "Marta", Team.TEAM_2);

        engine.startGame(game.roomCode(), game.hostToken());

        List<String> sequence = new ArrayList<>();
        for (int i = 0; i < 8; i++) {
            GameSnapshot snap = engine.getGameSnapshot(game.roomCode());
            sequence.add(snap.activeTurn().drawerName());
            // Skip from TURN_READY directly -> tests TURN_READY -> SKIPPED too!
            engine.skipTurn(game.roomCode(), game.hostToken());
            engine.nextTurn(game.roomCode(), game.hostToken());
        }

        assertThat(sequence).containsExactly(
                "Ana", "Sofía",
                "Luis", "Carlos",
                "Ana", "Marta",
                "Luis", "Sofía"
        );

        // Score is 0-0 -> tied -> tiebreaker allowed!
        GameSnapshot over = engine.getGameSnapshot(game.roomCode());
        assertThat(over.status()).isEqualTo(GameStatus.GAME_OVER);

        GameSnapshot tiebreaker = engine.startTiebreaker(game.roomCode(), game.hostToken());
        assertThat(tiebreaker.status()).isEqualTo(GameStatus.TURN_READY);
        assertThat(tiebreaker.settings().maxRounds()).isEqualTo(5);
        assertThat(tiebreaker.currentRound()).isEqualTo(5);
        assertThat(tiebreaker.activeTurn().drawerName()).isEqualTo("Ana");

        // Late joiner joins TEAM_1 during active game without disrupting current turn
        engine.joinPlayer(game.roomCode(), "Pedro", Team.TEAM_1);
        GameSnapshot afterLateJoin = engine.getGameSnapshot(game.roomCode());
        assertThat(afterLateJoin.activeTurn().drawerName()).isEqualTo("Ana");
        assertThat(afterLateJoin.teams().get(Team.TEAM_1)).hasSize(3);
    }

    @Test
    void reconnectPlayerPreservesActiveSessionAndToken() {
        GameEngineService.CreatedGame game = engine.createGame();
        GameEngineService.JoinedPlayer ana = engine.joinPlayer(game.roomCode(), "Ana", Team.TEAM_1);
        engine.joinPlayer(game.roomCode(), "Sofía", Team.TEAM_2);
        engine.startGame(game.roomCode(), game.hostToken());

        GameEngineService.JoinedPlayer reconnected = engine.reconnectPlayer(game.roomCode(), ana.playerId());
        assertThat(reconnected.playerId()).isEqualTo(ana.playerId());
        assertThat(reconnected.playerToken()).isEqualTo(ana.playerToken());
        assertThat(reconnected.name()).isEqualTo("Ana");
        assertThat(reconnected.team()).isEqualTo(Team.TEAM_1);
        assertThat(reconnected.roomCode()).isEqualTo(game.roomCode());

        assertThatThrownBy(() -> engine.reconnectPlayer(game.roomCode(), "unknown-id"))
                .isInstanceOf(GameException.class)
                .extracting(ex -> ((GameException) ex).errorCode())
                .isEqualTo(ErrorCode.PLAYER_NOT_FOUND);
    }
}
