package com.dilocondibujos.service;

import com.dilocondibujos.config.AppProperties;
import com.dilocondibujos.domain.AppSettings;
import com.dilocondibujos.domain.ClientIdentity;
import com.dilocondibujos.domain.ClientRole;
import com.dilocondibujos.domain.ErrorCode;
import com.dilocondibujos.domain.GameException;
import com.dilocondibujos.domain.GameRecord;
import com.dilocondibujos.domain.GameSnapshot;
import com.dilocondibujos.domain.GameStatus;
import com.dilocondibujos.domain.PlayerRecord;
import com.dilocondibujos.domain.Point;
import com.dilocondibujos.domain.Stroke;
import com.dilocondibujos.domain.Team;
import com.dilocondibujos.domain.TurnOutcome;
import com.dilocondibujos.domain.TurnRecord;
import com.dilocondibujos.domain.Word;
import com.dilocondibujos.repository.GameRepository;
import com.dilocondibujos.repository.PlayerRepository;
import com.dilocondibujos.repository.TurnRepository;
import com.dilocondibujos.web.ws.RoomEventBroadcaster;
import com.dilocondibujos.web.ws.WsPayloads.DrawerSecretWordPayload;
import com.dilocondibujos.web.ws.WsPayloads.StrokeEndPayload;
import com.dilocondibujos.web.ws.WsPayloads.StrokePointsPayload;
import com.dilocondibujos.web.ws.WsPayloads.StrokeStartPayload;
import com.dilocondibujos.web.ws.WsPayloads.TimerTickPayload;
import com.dilocondibujos.web.ws.WsPayloads.TurnFinishedPayload;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.security.SecureRandom;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

@Service
public class GameEngineService {

    private static final Logger log = LoggerFactory.getLogger(GameEngineService.class);
    private static final String ROOM_CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final int ROOM_CODE_LENGTH = 4;
    private static final int MIN_PLAYER_NAME_LENGTH = 2;
    private static final int MAX_PLAYER_NAME_LENGTH = 20;

    private final SecureRandom secureRandom = new SecureRandom();
    private final Map<String, GameRoom> rooms = new ConcurrentHashMap<>();

    private final SettingsService settingsService;
    private final WordService wordService;
    private final CanvasStore canvasStore;
    private final GameRepository gameRepository;
    private final PlayerRepository playerRepository;
    private final TurnRepository turnRepository;
    private final RoomEventBroadcaster broadcaster;
    private final ScheduledExecutorService scheduler;
    private final Clock clock;
    private final AppProperties appProperties;

    public GameEngineService(
            SettingsService settingsService,
            WordService wordService,
            CanvasStore canvasStore,
            GameRepository gameRepository,
            PlayerRepository playerRepository,
            TurnRepository turnRepository,
            RoomEventBroadcaster broadcaster,
            ScheduledExecutorService scheduler,
            Clock clock,
            AppProperties appProperties
    ) {
        this.settingsService = settingsService;
        this.wordService = wordService;
        this.canvasStore = canvasStore;
        this.gameRepository = gameRepository;
        this.playerRepository = playerRepository;
        this.turnRepository = turnRepository;
        this.broadcaster = broadcaster;
        this.scheduler = scheduler;
        this.clock = clock;
        this.appProperties = appProperties;
    }

    public CreatedGame createGame() {
        AppSettings settings = settingsService.getSettings();
        String gameId = UUID.randomUUID().toString();
        String roomCode = generateUniqueRoomCode();
        String hostToken = UUID.randomUUID().toString();
        Instant now = clock.instant();

        GameRoom room = new GameRoom(
                gameId,
                roomCode,
                hostToken,
                settings.turnDurationSeconds(),
                settings.maxRounds(),
                settings.team1Name(),
                settings.team2Name(),
                settings.soundEnabled()
        );

        gameRepository.insert(new GameRecord(
                gameId,
                roomCode,
                GameStatus.LOBBY,
                settings.turnDurationSeconds(),
                settings.maxRounds(),
                1,
                settings.team1Name(),
                settings.team2Name(),
                0,
                0,
                now,
                null
        ));

        rooms.put(roomCode, room);
        GameSnapshot snapshot = room.toSnapshot(now);
        log.info("Created game {} with roomCode {}", gameId, roomCode);
        return new CreatedGame(gameId, roomCode, hostToken, snapshot);
    }

    public GameSnapshot getGameSnapshot(String rawRoomCode) {
        GameRoom room = requireRoom(rawRoomCode);
        room.lock.lock();
        try {
            return room.toSnapshot(clock.instant());
        } finally {
            room.lock.unlock();
        }
    }

    public JoinedPlayer joinPlayer(String rawRoomCode, String rawName, Team team) {
        if (team == null) {
            throw new GameException(ErrorCode.VALIDATION_ERROR, "Debes elegir un equipo (TEAM_1 o TEAM_2).");
        }
        String name = normalizePlayerName(rawName);
        GameRoom room = requireRoom(rawRoomCode);

        room.lock.lock();
        try {
            if (room.status == GameStatus.GAME_OVER) {
                throw new GameException(ErrorCode.INVALID_GAME_STATE, "La partida ya terminó; no se pueden unir nuevos jugadores.");
            }
            if (room.hasPlayerNameIgnoreCase(name)) {
                throw new GameException(ErrorCode.DUPLICATE_PLAYER_NAME, "Ya existe un jugador con ese nombre en la sala.");
            }

            String playerId = UUID.randomUUID().toString();
            String playerToken = UUID.randomUUID().toString();
            int joinOrder = room.nextJoinOrderForTeam(team);
            Instant now = clock.instant();

            PlayerRecord player = new PlayerRecord(
                    playerId,
                    room.gameId,
                    playerToken,
                    name,
                    team,
                    joinOrder,
                    true,
                    now
            );

            playerRepository.insert(player);
            room.playersForTeam(team).add(player);

            GameSnapshot snapshot = room.toSnapshot(now);
            broadcaster.broadcastGameState(room.roomCode, snapshot);

            return new JoinedPlayer(playerId, playerToken, name, team, room.roomCode);
        } finally {
            room.lock.unlock();
        }
    }

    public JoinedPlayer reconnectPlayer(String rawRoomCode, String playerId) {
        GameRoom room = requireRoom(rawRoomCode);

        room.lock.lock();
        try {
            PlayerRecord player = room.findPlayerById(playerId)
                    .orElseThrow(() -> new GameException(
                            ErrorCode.PLAYER_NOT_FOUND,
                            "Jugador no encontrado en esta sala."
                    ));
            boolean changed = room.updatePlayerConnected(player.id(), true);
            if (changed) {
                playerRepository.updateConnected(player.id(), true);
                broadcaster.broadcastGameState(room.roomCode, room.toSnapshot(clock.instant()));
            }
            return new JoinedPlayer(
                    player.id(),
                    player.token(),
                    player.name(),
                    player.team(),
                    room.roomCode
            );
        } finally {
            room.lock.unlock();
        }
    }

    public void kickPlayer(String rawRoomCode, String hostToken, String playerId) {
        GameRoom room = requireRoom(rawRoomCode);
        String roomCode;

        room.lock.lock();
        try {
            requireHostToken(room, hostToken);
            if (room.status != GameStatus.LOBBY) {
                throw new GameException(ErrorCode.INVALID_GAME_STATE, "Solo se pueden expulsar jugadores en el Lobby.");
            }
            boolean removed = room.removePlayerById(playerId);
            if (!removed) {
                throw new GameException(ErrorCode.PLAYER_NOT_FOUND, "Jugador no encontrado en esta sala.");
            }
            playerRepository.deleteByIdAndGameId(playerId, room.gameId);
            roomCode = room.roomCode;
            broadcaster.broadcastGameState(room.roomCode, room.toSnapshot(clock.instant()));
        } finally {
            room.lock.unlock();
        }

        // Disconnect WebSocket outside lock to avoid re-entrant callback contention
        broadcaster.disconnectPlayer(roomCode, playerId, "Expulsado del lobby por el host");
    }

    public GameSnapshot startGame(String rawRoomCode, String hostToken) {
        GameRoom room = requireRoom(rawRoomCode);
        room.lock.lock();
        try {
            requireHostToken(room, hostToken);
            if (room.status != GameStatus.LOBBY) {
                throw new GameException(ErrorCode.INVALID_GAME_STATE, "La partida solo puede iniciarse desde LOBBY.");
            }
            if (room.team1Players.isEmpty() || room.team2Players.isEmpty()) {
                throw new GameException(
                        ErrorCode.MIN_PLAYERS_REQUIRED,
                        "Se requiere al menos 1 jugador en cada equipo para iniciar la partida."
                );
            }

            room.currentRound = 1;
            room.currentTeam = Team.TEAM_1;
            room.team1Cursor = 0;
            room.team2Cursor = 0;
            room.turnNumberSeq = 0;

            prepareNextTurnLocked(room);
            persistGameState(room, null);

            GameSnapshot snapshot = room.toSnapshot(clock.instant());
            broadcaster.broadcastCanvasClear(room.roomCode);
            broadcaster.broadcastGameState(room.roomCode, snapshot);
            return snapshot;
        } finally {
            room.lock.unlock();
        }
    }

    public GameSnapshot nextTurn(String rawRoomCode, String hostToken) {
        GameRoom room = requireRoom(rawRoomCode);
        room.lock.lock();
        try {
            requireHostToken(room, hostToken);
            if (room.status != GameStatus.TURN_RESULT) {
                throw new GameException(ErrorCode.INVALID_GAME_STATE, "Solo se puede avanzar al siguiente turno desde TURN_RESULT.");
            }
            return advanceFromTurnResultLocked(room, clock.instant());
        } finally {
            room.lock.unlock();
        }
    }

    public GameSnapshot skipTurn(String rawRoomCode, String hostToken) {
        GameRoom room = requireRoom(rawRoomCode);
        room.lock.lock();
        try {
            requireHostToken(room, hostToken);
            if (room.status != GameStatus.TURN_READY && room.status != GameStatus.DRAWING) {
                throw new GameException(ErrorCode.INVALID_GAME_STATE, "Solo se puede saltar un turno en TURN_READY o DRAWING.");
            }

            Instant now = clock.instant();
            room.cancelTimers();

            GameRoom.ActiveTurnState turn = room.activeTurn;
            if (turn.word == null) {
                turn.word = wordService.pickNextWord(room.usedWordIds, room.lastWordId);
                room.lastWordId = turn.word.id();
            }

            int remaining = room.status == GameStatus.DRAWING
                    ? room.computeRemainingSeconds(now, turn.endsAt)
                    : 0;
            finishTurnLocked(room, TurnOutcome.SKIPPED, null, remaining, now);
            return room.toSnapshot(now);
        } finally {
            room.lock.unlock();
        }
    }

    public GameSnapshot startTiebreaker(String rawRoomCode, String hostToken) {
        GameRoom room = requireRoom(rawRoomCode);
        room.lock.lock();
        try {
            requireHostToken(room, hostToken);
            if (room.status != GameStatus.GAME_OVER) {
                throw new GameException(ErrorCode.INVALID_GAME_STATE, "El desempate solo está disponible en GAME_OVER.");
            }
            if (room.team1Score != room.team2Score) {
                throw new GameException(ErrorCode.INVALID_GAME_STATE, "Solo se puede iniciar desempate si el marcador está empatado.");
            }

            room.maxRounds++;
            room.currentRound = room.maxRounds;
            room.currentTeam = Team.TEAM_1;

            prepareNextTurnLocked(room);
            persistGameState(room, null);

            GameSnapshot snapshot = room.toSnapshot(clock.instant());
            broadcaster.broadcastCanvasClear(room.roomCode);
            broadcaster.broadcastGameState(room.roomCode, snapshot);
            return snapshot;
        } finally {
            room.lock.unlock();
        }
    }

    public GameSnapshot startRematch(String rawRoomCode, String hostToken) {
        GameRoom room = requireRoom(rawRoomCode);
        room.lock.lock();
        try {
            requireHostToken(room, hostToken);
            if (room.status != GameStatus.GAME_OVER) {
                throw new GameException(ErrorCode.INVALID_GAME_STATE, "La revancha solo está disponible en GAME_OVER.");
            }
            if (room.team1Players.isEmpty() || room.team2Players.isEmpty()) {
                throw new GameException(ErrorCode.MIN_PLAYERS_REQUIRED, "Se requiere al menos 1 jugador por equipo.");
            }

            room.team1Score = 0;
            room.team2Score = 0;
            room.maxRounds = room.initialMaxRounds;
            room.currentRound = 1;
            room.currentTeam = Team.TEAM_1;
            room.team1Cursor = 0;
            room.team2Cursor = 0;
            room.usedWordIds.clear();

            prepareNextTurnLocked(room);
            persistGameState(room, null);

            GameSnapshot snapshot = room.toSnapshot(clock.instant());
            broadcaster.broadcastCanvasClear(room.roomCode);
            broadcaster.broadcastGameState(room.roomCode, snapshot);
            return snapshot;
        } finally {
            room.lock.unlock();
        }
    }

    // --- WebSocket authentication & lifecycle ---

    public ConnectionContext authenticateAndConnect(String rawRoomCode, ClientRole role, String token) {
        if (role == null || token == null || token.isBlank()) {
            throw new GameException(ErrorCode.UNAUTHORIZED, "Credenciales de conexión inválidas.");
        }
        GameRoom room = requireRoom(rawRoomCode);
        room.lock.lock();
        try {
            ClientIdentity identity;
            boolean connectionStateChanged = false;
            if (role == ClientRole.HOST) {
                if (!room.hostToken.equals(token)) {
                    throw new GameException(ErrorCode.UNAUTHORIZED, "Token de host inválido.");
                }
                identity = new ClientIdentity.HostIdentity(room.roomCode);
            } else {
                PlayerRecord player = room.findPlayerByToken(token)
                        .orElseThrow(() -> new GameException(ErrorCode.UNAUTHORIZED, "Token de jugador inválido."));
                identity = new ClientIdentity.PlayerIdentity(room.roomCode, player.id(), player.name(), player.team());
                connectionStateChanged = room.updatePlayerConnected(player.id(), true);
                if (connectionStateChanged) {
                    playerRepository.updateConnected(player.id(), true);
                }
            }

            Instant now = clock.instant();
            GameSnapshot snapshot = room.toSnapshot(now);

            List<Stroke> strokes = (room.status == GameStatus.DRAWING || room.status == GameStatus.TURN_RESULT)
                    ? canvasStore.getStrokes(room.roomCode)
                    : null;

            DrawerSecretWordPayload secretWord = null;
            if (identity instanceof ClientIdentity.PlayerIdentity playerId
                    && room.status == GameStatus.DRAWING
                    && room.activeTurn != null
                    && room.activeTurn.drawerId.equals(playerId.playerId())
                    && room.activeTurn.word != null) {
                secretWord = new DrawerSecretWordPayload(
                        room.activeTurn.turnId,
                        room.activeTurn.word.text(),
                        room.activeTurn.word.category()
                );
            }

            return new ConnectionContext(identity, snapshot, strokes, secretWord, connectionStateChanged);
        } finally {
            room.lock.unlock();
        }
    }

    public void handlePlayerDisconnected(String rawRoomCode, String playerId) {
        GameRoom room = rooms.get(normalizeRoomCode(rawRoomCode));
        if (room == null) {
            return;
        }
        room.lock.lock();
        try {
            boolean changed = room.updatePlayerConnected(playerId, false);
            if (changed) {
                playerRepository.updateConnected(playerId, false);
                broadcaster.broadcastGameState(room.roomCode, room.toSnapshot(clock.instant()));
            }
        } finally {
            room.lock.unlock();
        }
    }

    // --- WebSocket gameplay commands ---

    public void handleStartDrawing(ClientIdentity actor) {
        GameRoom room = requireRoom(actor.roomCode());
        room.lock.lock();
        try {
            if (room.status != GameStatus.TURN_READY || room.activeTurn == null) {
                throw new GameException(ErrorCode.INVALID_GAME_STATE, "El turno no está listo para iniciar el dibujo.");
            }
            boolean allowed = switch (actor) {
                case ClientIdentity.HostIdentity ignored -> true;
                case ClientIdentity.PlayerIdentity p -> p.playerId().equals(room.activeTurn.drawerId);
            };
            if (!allowed) {
                throw new GameException(ErrorCode.FORBIDDEN, "Solo el dibujante activo o el host pueden iniciar el turno.");
            }

            Word word = wordService.pickNextWord(room.usedWordIds, room.lastWordId);
            room.lastWordId = word.id();

            long durationMs = appProperties.game().overrideTurnDurationMs() > 0
                    ? appProperties.game().overrideTurnDurationMs()
                    : room.turnDurationSeconds * 1000L;

            Instant now = clock.instant();
            Instant endsAt = now.plusMillis(durationMs);

            GameRoom.ActiveTurnState turn = room.activeTurn;
            turn.word = word;
            turn.startedAt = now;
            turn.endsAt = endsAt;
            room.status = GameStatus.DRAWING;

            canvasStore.clear(room.roomCode);
            persistGameState(room, null);

            String turnId = turn.turnId;
            String roomCode = room.roomCode;
            long tickMs = appProperties.game().timerTickMs();

            room.cancelTimers();
            room.timeoutFuture = scheduler.schedule(
                    () -> handleTurnTimeout(roomCode, turnId),
                    durationMs,
                    TimeUnit.MILLISECONDS
            );
            room.tickFuture = scheduler.scheduleAtFixedRate(
                    () -> handleTimerTick(roomCode, turnId),
                    tickMs,
                    tickMs,
                    TimeUnit.MILLISECONDS
            );

            // Send secret word EXCLUSIVELY to active drawer
            broadcaster.sendDrawerSecretWord(
                    room.roomCode,
                    turn.drawerId,
                    new DrawerSecretWordPayload(turn.turnId, word.text(), word.category())
            );
            // Broadcast public snapshot (revealedWord is ALWAYS null during DRAWING)
            broadcaster.broadcastGameState(room.roomCode, room.toSnapshot(now));
        } finally {
            room.lock.unlock();
        }
    }

    public void handleMarkGuessed(ClientIdentity actor) {
        GameRoom room = requireRoom(actor.roomCode());
        room.lock.lock();
        try {
            if (!(actor instanceof ClientIdentity.PlayerIdentity player)) {
                throw new GameException(ErrorCode.FORBIDDEN, "Solo el dibujante activo puede marcar ¡Adivinaron!.");
            }
            if (room.activeTurn == null || !room.activeTurn.drawerId.equals(player.playerId())) {
                throw new GameException(ErrorCode.FORBIDDEN, "Solo el dibujante activo puede marcar ¡Adivinaron!.");
            }

            Instant now = clock.instant();

            // Late request right after timer task already moved the turn to TIMEOUT
            if (room.status == GameStatus.TURN_RESULT && room.activeTurn.outcome == TurnOutcome.TIMEOUT) {
                throw new GameException(ErrorCode.TURN_TIME_EXPIRED, "El tiempo del turno ya se agotó.");
            }

            if (room.status != GameStatus.DRAWING) {
                throw new GameException(ErrorCode.INVALID_GAME_STATE, "El turno no está en fase de dibujo.");
            }

            // Strict server-authoritative clock enforcement
            if (room.activeTurn.endsAt == null || !now.isBefore(room.activeTurn.endsAt)) {
                room.cancelTimers();
                finishTurnLocked(room, TurnOutcome.TIMEOUT, null, 0, now);
                throw new GameException(ErrorCode.TURN_TIME_EXPIRED, "El tiempo del turno ya se agotó.");
            }

            room.cancelTimers();
            int remainingSeconds = Math.max(1, room.computeRemainingSeconds(now, room.activeTurn.endsAt));
            Team awardedTeam = room.activeTurn.team;
            room.awardPointTo(awardedTeam);
            finishTurnLocked(room, TurnOutcome.GUESSED, awardedTeam, remainingSeconds, now);
        } finally {
            room.lock.unlock();
        }
    }

    public void handleStrokeStart(ClientIdentity actor, String sessionId, StrokeStartPayload payload) {
        if (payload == null || payload.strokeId() == null || payload.strokeId().isBlank() || payload.point() == null) {
            throw new GameException(ErrorCode.INVALID_MESSAGE, "Datos de inicio de trazo inválidos.");
        }
        GameRoom room = requireRoom(actor.roomCode());
        room.lock.lock();
        try {
            requireActiveDrawerInDrawing(room, actor);
            String color = (payload.color() == null || payload.color().isBlank()) ? "#111111" : payload.color();
            double size = Math.max(0.001, Math.min(0.15, payload.size()));
            Point clamped = payload.point().clamped();

            canvasStore.startStroke(room.roomCode, payload.strokeId(), color, size, payload.isEraser(), clamped);
            StrokeStartPayload sanitized = new StrokeStartPayload(
                    payload.strokeId(), color, size, payload.isEraser(), clamped
            );
            broadcaster.broadcastStrokeStart(room.roomCode, sessionId, sanitized);
        } finally {
            room.lock.unlock();
        }
    }

    public void handleStrokePoints(ClientIdentity actor, String sessionId, StrokePointsPayload payload) {
        if (payload == null || payload.strokeId() == null || payload.strokeId().isBlank()
                || payload.points() == null || payload.points().isEmpty()) {
            throw new GameException(ErrorCode.INVALID_MESSAGE, "Datos de puntos de trazo inválidos.");
        }
        GameRoom room = requireRoom(actor.roomCode());
        room.lock.lock();
        try {
            requireActiveDrawerInDrawing(room, actor);
            List<Point> clampedPoints = payload.points().stream()
                    .filter(p -> p != null)
                    .map(Point::clamped)
                    .toList();
            if (clampedPoints.isEmpty()) {
                return;
            }
            canvasStore.appendPoints(room.roomCode, payload.strokeId(), clampedPoints);
            broadcaster.broadcastStrokePoints(
                    room.roomCode,
                    sessionId,
                    new StrokePointsPayload(payload.strokeId(), clampedPoints)
            );
        } finally {
            room.lock.unlock();
        }
    }

    public void handleStrokeEnd(ClientIdentity actor, String sessionId, StrokeEndPayload payload) {
        if (payload == null || payload.strokeId() == null || payload.strokeId().isBlank()) {
            throw new GameException(ErrorCode.INVALID_MESSAGE, "Datos de fin de trazo inválidos.");
        }
        GameRoom room = requireRoom(actor.roomCode());
        room.lock.lock();
        try {
            requireActiveDrawerInDrawing(room, actor);
            canvasStore.endStroke(room.roomCode, payload.strokeId());
            broadcaster.broadcastStrokeEnd(room.roomCode, sessionId, payload);
        } finally {
            room.lock.unlock();
        }
    }

    public void handleCanvasUndo(ClientIdentity actor) {
        GameRoom room = requireRoom(actor.roomCode());
        room.lock.lock();
        try {
            requireActiveDrawerInDrawing(room, actor);
            List<Stroke> strokes = canvasStore.undoLastStroke(room.roomCode);
            broadcaster.broadcastCanvasSync(room.roomCode, strokes);
        } finally {
            room.lock.unlock();
        }
    }

    public void handleCanvasClear(ClientIdentity actor) {
        GameRoom room = requireRoom(actor.roomCode());
        room.lock.lock();
        try {
            requireActiveDrawerInDrawing(room, actor);
            canvasStore.clear(room.roomCode);
            broadcaster.broadcastCanvasClear(room.roomCode);
        } finally {
            room.lock.unlock();
        }
    }

    // --- Internal timer callbacks ---

    private void handleTimerTick(String roomCode, String expectedTurnId) {
        GameRoom room = rooms.get(roomCode);
        if (room == null) {
            return;
        }
        room.lock.lock();
        try {
            if (room.status != GameStatus.DRAWING
                    || room.activeTurn == null
                    || !room.activeTurn.turnId.equals(expectedTurnId)) {
                return;
            }
            Instant now = clock.instant();
            if (!now.isBefore(room.activeTurn.endsAt)) {
                room.cancelTimers();
                finishTurnLocked(room, TurnOutcome.TIMEOUT, null, 0, now);
                return;
            }
            int remainingSeconds = room.computeRemainingSeconds(now, room.activeTurn.endsAt);
            broadcaster.broadcastTimerTick(
                    room.roomCode,
                    new TimerTickPayload(remainingSeconds, room.activeTurn.endsAt.toEpochMilli())
            );
        } catch (Exception ex) {
            log.error("Error during timer tick for room {}", roomCode, ex);
        } finally {
            room.lock.unlock();
        }
    }

    private void handleTurnTimeout(String roomCode, String expectedTurnId) {
        GameRoom room = rooms.get(roomCode);
        if (room == null) {
            return;
        }
        room.lock.lock();
        try {
            if (room.status != GameStatus.DRAWING
                    || room.activeTurn == null
                    || !room.activeTurn.turnId.equals(expectedTurnId)) {
                return;
            }
            Instant now = clock.instant();
            room.cancelTimers();
            finishTurnLocked(room, TurnOutcome.TIMEOUT, null, 0, now);
        } catch (Exception ex) {
            log.error("Error handling turn timeout for room {}", roomCode, ex);
        } finally {
            room.lock.unlock();
        }
    }

    private void handleAutoAdvance(String roomCode, String expectedTurnId) {
        GameRoom room = rooms.get(roomCode);
        if (room == null) {
            return;
        }
        room.lock.lock();
        try {
            if (room.status != GameStatus.TURN_RESULT
                    || room.activeTurn == null
                    || !room.activeTurn.turnId.equals(expectedTurnId)) {
                return;
            }
            advanceFromTurnResultLocked(room, clock.instant());
        } catch (Exception ex) {
            log.error("Error auto-advancing turn for room {}", roomCode, ex);
        } finally {
            room.lock.unlock();
        }
    }

    private GameSnapshot advanceFromTurnResultLocked(GameRoom room, Instant now) {
        room.cancelTimers();
        canvasStore.clear(room.roomCode);

        if (room.currentTeam == Team.TEAM_1) {
            room.currentTeam = Team.TEAM_2;
            prepareNextTurnLocked(room);
            persistGameState(room, null);
            broadcaster.broadcastCanvasClear(room.roomCode);
        } else {
            if (room.currentRound < room.maxRounds) {
                room.currentRound++;
                room.currentTeam = Team.TEAM_1;
                prepareNextTurnLocked(room);
                persistGameState(room, null);
                broadcaster.broadcastCanvasClear(room.roomCode);
            } else {
                room.status = GameStatus.GAME_OVER;
                room.activeTurn = null;
                persistGameState(room, now);
            }
        }

        GameSnapshot snapshot = room.toSnapshot(now);
        broadcaster.broadcastGameState(room.roomCode, snapshot);
        return snapshot;
    }

    // --- Internal helpers (must hold room.lock) ---

    private void prepareNextTurnLocked(GameRoom room) {
        PlayerRecord drawer = room.selectNextDrawerForCurrentTeam();
        room.turnNumberSeq++;
        room.activeTurn = new GameRoom.ActiveTurnState(
                UUID.randomUUID().toString(),
                room.currentRound,
                room.turnNumberSeq,
                room.currentTeam,
                drawer.id(),
                drawer.name()
        );
        room.status = GameStatus.TURN_READY;
        canvasStore.clear(room.roomCode);
    }

    private void finishTurnLocked(
            GameRoom room,
            TurnOutcome outcome,
            Team awardedTeam,
            int remainingSeconds,
            Instant endedAt
    ) {
        GameRoom.ActiveTurnState turn = room.activeTurn;
        turn.outcome = outcome;
        turn.finalRemainingSeconds = remainingSeconds;
        long autoAdvanceDelayMs = appProperties.game().autoAdvanceDelayMs();
        turn.resultEndsAt = autoAdvanceDelayMs > 0 ? endedAt.plusMillis(autoAdvanceDelayMs) : null;
        room.status = GameStatus.TURN_RESULT;

        turnRepository.insert(new TurnRecord(
                turn.turnId,
                room.gameId,
                turn.roundNumber,
                turn.turnNumber,
                turn.team,
                turn.drawerId,
                turn.word.id(),
                outcome,
                remainingSeconds,
                turn.startedAt,
                endedAt
        ));
        persistGameState(room, null);

        if (outcome == TurnOutcome.TIMEOUT && turn.endsAt != null) {
            broadcaster.broadcastTimerTick(room.roomCode, new TimerTickPayload(0, turn.endsAt.toEpochMilli()));
        }

        broadcaster.broadcastTurnFinished(
                room.roomCode,
                new TurnFinishedPayload(
                        outcome,
                        turn.word.text(),
                        awardedTeam,
                        room.scoresMap()
                )
        );
        broadcaster.broadcastGameState(room.roomCode, room.toSnapshot(endedAt));

        if (autoAdvanceDelayMs > 0) {
            String roomCode = room.roomCode;
            String finishedTurnId = turn.turnId;
            room.autoAdvanceFuture = scheduler.schedule(
                    () -> handleAutoAdvance(roomCode, finishedTurnId),
                    autoAdvanceDelayMs,
                    TimeUnit.MILLISECONDS
            );
        }
    }

    private void persistGameState(GameRoom room, Instant finishedAt) {
        gameRepository.updateState(
                room.gameId,
                room.status,
                room.maxRounds,
                room.currentRound,
                room.team1Score,
                room.team2Score,
                finishedAt
        );
    }

    private void requireActiveDrawerInDrawing(GameRoom room, ClientIdentity actor) {
        if (!(actor instanceof ClientIdentity.PlayerIdentity player)
                || room.activeTurn == null
                || !room.activeTurn.drawerId.equals(player.playerId())) {
            throw new GameException(ErrorCode.FORBIDDEN, "Solo el dibujante activo puede dibujar en este turno.");
        }
        if (room.status != GameStatus.DRAWING) {
            throw new GameException(ErrorCode.INVALID_GAME_STATE, "No se puede dibujar fuera de la fase DRAWING.");
        }
        if (room.activeTurn.endsAt != null && !clock.instant().isBefore(room.activeTurn.endsAt)) {
            throw new GameException(ErrorCode.TURN_TIME_EXPIRED, "El tiempo del turno ya se agotó.");
        }
    }

    private void requireHostToken(GameRoom room, String hostToken) {
        if (hostToken == null || !room.hostToken.equals(hostToken)) {
            throw new GameException(ErrorCode.UNAUTHORIZED, "Token de host inválido o ausente.");
        }
    }

    private GameRoom requireRoom(String rawRoomCode) {
        String code = normalizeRoomCode(rawRoomCode);
        GameRoom room = rooms.get(code);
        if (room == null) {
            throw new GameException(ErrorCode.GAME_NOT_FOUND, "No se encontró ninguna partida con el código " + code + ".");
        }
        return room;
    }

    private String normalizeRoomCode(String rawRoomCode) {
        if (rawRoomCode == null || rawRoomCode.isBlank()) {
            throw new GameException(ErrorCode.GAME_NOT_FOUND, "Código de sala inválido.");
        }
        return rawRoomCode.trim().toUpperCase(Locale.ROOT);
    }

    private String normalizePlayerName(String rawName) {
        if (rawName == null || rawName.isBlank()) {
            throw new GameException(ErrorCode.VALIDATION_ERROR, "El nombre del jugador es obligatorio.");
        }
        String trimmed = rawName.trim();
        if (trimmed.length() < MIN_PLAYER_NAME_LENGTH || trimmed.length() > MAX_PLAYER_NAME_LENGTH) {
            throw new GameException(
                    ErrorCode.VALIDATION_ERROR,
                    "El nombre debe tener entre " + MIN_PLAYER_NAME_LENGTH + " y " + MAX_PLAYER_NAME_LENGTH + " caracteres."
            );
        }
        return trimmed;
    }

    private String generateUniqueRoomCode() {
        for (int attempt = 0; attempt < 100; attempt++) {
            StringBuilder sb = new StringBuilder(ROOM_CODE_LENGTH);
            for (int i = 0; i < ROOM_CODE_LENGTH; i++) {
                sb.append(ROOM_CODE_CHARS.charAt(secureRandom.nextInt(ROOM_CODE_CHARS.length())));
            }
            String candidate = sb.toString();
            if (!rooms.containsKey(candidate) && !gameRepository.existsByRoomCode(candidate)) {
                return candidate;
            }
        }
        throw new GameException(ErrorCode.INTERNAL_ERROR, "No se pudo generar un código de sala único.");
    }

    // --- Return records ---

    public record CreatedGame(String gameId, String roomCode, String hostToken, GameSnapshot state) {
    }

    public record JoinedPlayer(String playerId, String playerToken, String name, Team team, String roomCode) {
    }

    public record ConnectionContext(
            ClientIdentity identity,
            GameSnapshot snapshot,
            List<Stroke> canvasStrokes,
            DrawerSecretWordPayload secretWord,
            boolean connectionStateChanged
    ) {
    }
}
