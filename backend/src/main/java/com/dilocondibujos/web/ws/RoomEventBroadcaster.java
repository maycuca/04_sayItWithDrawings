package com.dilocondibujos.web.ws;

import com.dilocondibujos.domain.GameSnapshot;
import com.dilocondibujos.domain.Stroke;
import com.dilocondibujos.web.ws.WsPayloads.DrawerSecretWordPayload;
import com.dilocondibujos.web.ws.WsPayloads.StrokeEndPayload;
import com.dilocondibujos.web.ws.WsPayloads.StrokePointsPayload;
import com.dilocondibujos.web.ws.WsPayloads.StrokeStartPayload;
import com.dilocondibujos.web.ws.WsPayloads.TimerTickPayload;
import com.dilocondibujos.web.ws.WsPayloads.TurnFinishedPayload;

import java.util.List;

public interface RoomEventBroadcaster {

    void broadcastGameState(String roomCode, GameSnapshot snapshot);

    void broadcastTimerTick(String roomCode, TimerTickPayload payload);

    void sendDrawerSecretWord(String roomCode, String drawerPlayerId, DrawerSecretWordPayload payload);

    void broadcastStrokeStart(String roomCode, String excludeSessionId, StrokeStartPayload payload);

    void broadcastStrokePoints(String roomCode, String excludeSessionId, StrokePointsPayload payload);

    void broadcastStrokeEnd(String roomCode, String excludeSessionId, StrokeEndPayload payload);

    void broadcastCanvasClear(String roomCode);

    void broadcastCanvasSync(String roomCode, List<Stroke> strokes);

    void broadcastTurnFinished(String roomCode, TurnFinishedPayload payload);

    void disconnectPlayer(String roomCode, String playerId, String reason);
}
