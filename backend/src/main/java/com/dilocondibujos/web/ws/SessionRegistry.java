package com.dilocondibujos.web.ws;

import com.dilocondibujos.domain.ClientIdentity;
import com.dilocondibujos.domain.GameSnapshot;
import com.dilocondibujos.domain.Stroke;
import com.dilocondibujos.web.ws.WsPayloads.CanvasSyncPayload;
import com.dilocondibujos.web.ws.WsPayloads.DrawerSecretWordPayload;
import com.dilocondibujos.web.ws.WsPayloads.StrokeEndPayload;
import com.dilocondibujos.web.ws.WsPayloads.StrokePointsPayload;
import com.dilocondibujos.web.ws.WsPayloads.StrokeStartPayload;
import com.dilocondibujos.web.ws.WsPayloads.TimerTickPayload;
import com.dilocondibujos.web.ws.WsPayloads.TurnFinishedPayload;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.ConcurrentWebSocketSessionDecorator;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

@Component
public class SessionRegistry implements RoomEventBroadcaster {

    private static final Logger log = LoggerFactory.getLogger(SessionRegistry.class);
    private static final int SEND_TIME_LIMIT_MS = 5_000;
    private static final int BUFFER_SIZE_LIMIT_BYTES = 512 * 1024;

    private final ObjectMapper objectMapper;
    private final Map<String, RegisteredSession> sessionsById = new ConcurrentHashMap<>();
    private final Map<String, Set<String>> sessionIdsByRoom = new ConcurrentHashMap<>();

    public SessionRegistry(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    public RegisteredSession register(WebSocketSession rawSession, ClientIdentity identity) {
        WebSocketSession safeSession = new ConcurrentWebSocketSessionDecorator(
                rawSession, SEND_TIME_LIMIT_MS, BUFFER_SIZE_LIMIT_BYTES
        );
        RegisteredSession registered = new RegisteredSession(rawSession.getId(), safeSession, identity);
        sessionsById.put(rawSession.getId(), registered);
        sessionIdsByRoom.computeIfAbsent(identity.roomCode(), k -> ConcurrentHashMap.newKeySet())
                .add(rawSession.getId());
        return registered;
    }

    public Optional<RegisteredSession> unregister(String sessionId) {
        RegisteredSession removed = sessionsById.remove(sessionId);
        if (removed != null) {
            Set<String> roomSessions = sessionIdsByRoom.get(removed.identity().roomCode());
            if (roomSessions != null) {
                roomSessions.remove(sessionId);
                if (roomSessions.isEmpty()) {
                    sessionIdsByRoom.remove(removed.identity().roomCode(), roomSessions);
                }
            }
        }
        return Optional.ofNullable(removed);
    }

    public Optional<RegisteredSession> get(String sessionId) {
        return Optional.ofNullable(sessionsById.get(sessionId));
    }

    public boolean hasActivePlayerSession(String roomCode, String playerId) {
        Set<String> ids = sessionIdsByRoom.get(roomCode);
        if (ids == null) {
            return false;
        }
        for (String id : ids) {
            RegisteredSession session = sessionsById.get(id);
            if (session != null
                    && session.session().isOpen()
                    && session.identity() instanceof ClientIdentity.PlayerIdentity p
                    && p.playerId().equals(playerId)) {
                return true;
            }
        }
        return false;
    }

    public void sendToSession(WebSocketSession session, WsEnvelope envelope) {
        if (session == null || !session.isOpen()) {
            return;
        }
        try {
            String json = objectMapper.writeValueAsString(envelope);
            session.sendMessage(new TextMessage(json));
        } catch (Exception ex) {
            log.debug("Failed to send WS message {} to session {}: {}", envelope.type(), session.getId(), ex.getMessage());
        }
    }

    public void sendToRegistered(String sessionId, WsEnvelope envelope) {
        RegisteredSession registered = sessionsById.get(sessionId);
        if (registered != null) {
            sendToSession(registered.session(), envelope);
        }
    }

    public void broadcastToRoom(String roomCode, WsEnvelope envelope, String excludeSessionId) {
        Set<String> ids = sessionIdsByRoom.get(roomCode);
        if (ids == null || ids.isEmpty()) {
            return;
        }
        String json;
        try {
            json = objectMapper.writeValueAsString(envelope);
        } catch (Exception ex) {
            log.error("Failed to serialize WS envelope {}: {}", envelope.type(), ex.getMessage());
            return;
        }
        TextMessage textMessage = new TextMessage(json);
        for (String id : ids) {
            if (excludeSessionId != null && excludeSessionId.equals(id)) {
                continue;
            }
            RegisteredSession registered = sessionsById.get(id);
            if (registered != null && registered.session().isOpen()) {
                try {
                    registered.session().sendMessage(textMessage);
                } catch (Exception ex) {
                    log.debug("Failed to send broadcast {} to session {}: {}", envelope.type(), id, ex.getMessage());
                }
            }
        }
    }

    @Override
    public void broadcastGameState(String roomCode, GameSnapshot snapshot) {
        broadcastToRoom(roomCode, new WsEnvelope("GAME_STATE_UPDATED", snapshot), null);
    }

    @Override
    public void broadcastTimerTick(String roomCode, TimerTickPayload payload) {
        broadcastToRoom(roomCode, new WsEnvelope("TIMER_TICK", payload), null);
    }

    @Override
    public void sendDrawerSecretWord(String roomCode, String drawerPlayerId, DrawerSecretWordPayload payload) {
        Set<String> ids = sessionIdsByRoom.get(roomCode);
        if (ids == null || ids.isEmpty()) {
            return;
        }
        WsEnvelope envelope = new WsEnvelope("DRAWER_SECRET_WORD", payload);
        for (String id : ids) {
            RegisteredSession registered = sessionsById.get(id);
            if (registered != null
                    && registered.identity() instanceof ClientIdentity.PlayerIdentity player
                    && player.playerId().equals(drawerPlayerId)) {
                sendToSession(registered.session(), envelope);
            }
        }
    }

    @Override
    public void broadcastStrokeStart(String roomCode, String excludeSessionId, StrokeStartPayload payload) {
        broadcastToRoom(roomCode, new WsEnvelope("STROKE_START", payload), excludeSessionId);
    }

    @Override
    public void broadcastStrokePoints(String roomCode, String excludeSessionId, StrokePointsPayload payload) {
        broadcastToRoom(roomCode, new WsEnvelope("STROKE_POINTS", payload), excludeSessionId);
    }

    @Override
    public void broadcastStrokeEnd(String roomCode, String excludeSessionId, StrokeEndPayload payload) {
        broadcastToRoom(roomCode, new WsEnvelope("STROKE_END", payload), excludeSessionId);
    }

    @Override
    public void broadcastCanvasClear(String roomCode) {
        broadcastToRoom(roomCode, new WsEnvelope("CANVAS_CLEAR", WsPayloads.EMPTY), null);
    }

    @Override
    public void broadcastCanvasSync(String roomCode, List<Stroke> strokes) {
        broadcastToRoom(roomCode, new WsEnvelope("CANVAS_SYNC", new CanvasSyncPayload(strokes)), null);
    }

    @Override
    public void broadcastTurnFinished(String roomCode, TurnFinishedPayload payload) {
        broadcastToRoom(roomCode, new WsEnvelope("TURN_FINISHED", payload), null);
    }

    @Override
    public void disconnectPlayer(String roomCode, String playerId, String reason) {
        Set<String> ids = sessionIdsByRoom.get(roomCode);
        if (ids == null || ids.isEmpty()) {
            return;
        }
        for (String id : List.copyOf(ids)) {
            RegisteredSession registered = sessionsById.get(id);
            if (registered != null
                    && registered.identity() instanceof ClientIdentity.PlayerIdentity player
                    && player.playerId().equals(playerId)) {
                unregister(id);
                if (registered.session().isOpen()) {
                    try {
                        registered.session().close(new CloseStatus(CloseStatus.POLICY_VIOLATION.getCode(), reason));
                    } catch (IOException ex) {
                        log.debug("Error closing kicked player session {}: {}", id, ex.getMessage());
                    }
                }
            }
        }
    }

    public record RegisteredSession(String sessionId, WebSocketSession session, ClientIdentity identity) {
    }
}
