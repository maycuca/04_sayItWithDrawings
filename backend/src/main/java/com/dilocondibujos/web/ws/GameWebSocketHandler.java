package com.dilocondibujos.web.ws;

import com.dilocondibujos.domain.ClientIdentity;
import com.dilocondibujos.domain.ClientRole;
import com.dilocondibujos.domain.ErrorCode;
import com.dilocondibujos.domain.GameException;
import com.dilocondibujos.service.GameEngineService;
import com.dilocondibujos.web.ws.WsPayloads.CanvasSyncPayload;
import com.dilocondibujos.web.ws.WsPayloads.ErrorPayload;
import com.dilocondibujos.web.ws.WsPayloads.StrokeEndPayload;
import com.dilocondibujos.web.ws.WsPayloads.StrokePointsPayload;
import com.dilocondibujos.web.ws.WsPayloads.StrokeStartPayload;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.util.MultiValueMap;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.TextWebSocketHandler;
import org.springframework.web.util.UriComponentsBuilder;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.net.URI;
import java.util.Locale;

@Component
public class GameWebSocketHandler extends TextWebSocketHandler {

    private static final Logger log = LoggerFactory.getLogger(GameWebSocketHandler.class);

    private final GameEngineService gameEngineService;
    private final SessionRegistry sessionRegistry;
    private final ObjectMapper objectMapper;

    public GameWebSocketHandler(
            GameEngineService gameEngineService,
            SessionRegistry sessionRegistry,
            ObjectMapper objectMapper
    ) {
        this.gameEngineService = gameEngineService;
        this.sessionRegistry = sessionRegistry;
        this.objectMapper = objectMapper;
    }

    @Override
    public void afterConnectionEstablished(WebSocketSession session) throws Exception {
        URI uri = session.getUri();
        if (uri == null) {
            rejectAndClose(session, ErrorCode.UNAUTHORIZED, "URI de conexión inválida.");
            return;
        }

        MultiValueMap<String, String> params = UriComponentsBuilder.fromUri(uri).build().getQueryParams();
        String roomCode = params.getFirst("roomCode");
        String roleStr = params.getFirst("role");
        String token = params.getFirst("token");

        ClientRole role;
        try {
            if (roleStr == null || roleStr.isBlank()) {
                throw new IllegalArgumentException("Missing role");
            }
            role = ClientRole.valueOf(roleStr.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            rejectAndClose(session, ErrorCode.UNAUTHORIZED, "Rol inválido; debe ser HOST o PLAYER.");
            return;
        }

        GameEngineService.ConnectionContext context;
        try {
            context = gameEngineService.authenticateAndConnect(roomCode, role, token);
        } catch (GameException ex) {
            rejectAndClose(session, ex.errorCode(), ex.getMessage());
            return;
        }

        SessionRegistry.RegisteredSession registered = sessionRegistry.register(session, context.identity());

        // 1. Send immediate GAME_STATE_UPDATED to connecting client (and others if connection status changed)
        sessionRegistry.sendToSession(registered.session(), new WsEnvelope("GAME_STATE_UPDATED", context.snapshot()));
        if (context.connectionStateChanged()) {
            sessionRegistry.broadcastToRoom(
                    context.identity().roomCode(),
                    new WsEnvelope("GAME_STATE_UPDATED", context.snapshot()),
                    registered.sessionId()
            );
        }

        // 2. Send CANVAS_SYNC if in DRAWING or TURN_RESULT
        if (context.canvasStrokes() != null) {
            sessionRegistry.sendToSession(
                    registered.session(),
                    new WsEnvelope("CANVAS_SYNC", new CanvasSyncPayload(context.canvasStrokes()))
            );
        }

        // 3. Send DRAWER_SECRET_WORD ONLY if this client is the active drawer in DRAWING
        if (context.secretWord() != null) {
            sessionRegistry.sendToSession(
                    registered.session(),
                    new WsEnvelope("DRAWER_SECRET_WORD", context.secretWord())
            );
        }
    }

    @Override
    protected void handleTextMessage(WebSocketSession session, TextMessage message) {
        SessionRegistry.RegisteredSession registered = sessionRegistry.get(session.getId()).orElse(null);
        if (registered == null) {
            return;
        }

        try {
            JsonNode root = objectMapper.readTree(message.getPayload());
            JsonNode typeNode = root.get("type");
            if (typeNode == null || !typeNode.isString() || typeNode.stringValue().isBlank()) {
                sendError(registered, ErrorCode.INVALID_MESSAGE, "Falta el campo 'type' en el mensaje WebSocket.");
                return;
            }
            String type = typeNode.stringValue().trim();
            JsonNode payloadNode = root.get("payload");
            ClientIdentity identity = registered.identity();

            switch (type) {
                case "PING" -> sessionRegistry.sendToSession(
                        registered.session(),
                        new WsEnvelope("PONG", WsPayloads.EMPTY)
                );
                case "START_DRAWING" -> gameEngineService.handleStartDrawing(identity);
                case "MARK_GUESSED" -> gameEngineService.handleMarkGuessed(identity);
                case "STROKE_START" -> {
                    StrokeStartPayload payload = parsePayload(payloadNode, StrokeStartPayload.class);
                    gameEngineService.handleStrokeStart(identity, registered.sessionId(), payload);
                }
                case "STROKE_POINTS" -> {
                    StrokePointsPayload payload = parsePayload(payloadNode, StrokePointsPayload.class);
                    gameEngineService.handleStrokePoints(identity, registered.sessionId(), payload);
                }
                case "STROKE_END" -> {
                    StrokeEndPayload payload = parsePayload(payloadNode, StrokeEndPayload.class);
                    gameEngineService.handleStrokeEnd(identity, registered.sessionId(), payload);
                }
                case "CANVAS_UNDO" -> gameEngineService.handleCanvasUndo(identity);
                case "CANVAS_CLEAR" -> gameEngineService.handleCanvasClear(identity);
                default -> sendError(registered, ErrorCode.INVALID_MESSAGE, "Evento WebSocket desconocido: " + type);
            }
        } catch (GameException ex) {
            sendError(registered, ex.errorCode(), ex.getMessage());
        } catch (JacksonException ex) {
            sendError(registered, ErrorCode.INVALID_MESSAGE, "Formato JSON inválido.");
        } catch (Exception ex) {
            log.error("Unexpected error handling WS message for session {}", session.getId(), ex);
            sendError(registered, ErrorCode.INTERNAL_ERROR, "Error interno al procesar el mensaje.");
        }
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        sessionRegistry.unregister(session.getId()).ifPresent(removed -> {
            if (removed.identity() instanceof ClientIdentity.PlayerIdentity player) {
                boolean stillConnected = sessionRegistry.hasActivePlayerSession(player.roomCode(), player.playerId());
                if (!stillConnected) {
                    gameEngineService.handlePlayerDisconnected(player.roomCode(), player.playerId());
                }
            }
        });
    }

    private <T> T parsePayload(JsonNode payloadNode, Class<T> targetClass) {
        if (payloadNode == null || payloadNode.isNull()) {
            throw new GameException(ErrorCode.INVALID_MESSAGE, "Falta el campo 'payload' en el mensaje.");
        }
        return objectMapper.treeToValue(payloadNode, targetClass);
    }

    private void sendError(SessionRegistry.RegisteredSession registered, ErrorCode code, String message) {
        sessionRegistry.sendToSession(
                registered.session(),
                new WsEnvelope("ERROR", new ErrorPayload(code.name(), message))
        );
    }

    private void rejectAndClose(WebSocketSession session, ErrorCode code, String message) throws Exception {
        sessionRegistry.sendToSession(
                session,
                new WsEnvelope("ERROR", new ErrorPayload(code.name(), message))
        );
        if (session.isOpen()) {
            session.close(new CloseStatus(CloseStatus.POLICY_VIOLATION.getCode(), code.name()));
        }
    }
}
