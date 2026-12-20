package com.dilocondibujos.domain;

import java.util.List;
import java.util.Map;

public record GameSnapshot(
        String roomCode,
        GameStatus status,
        GameSettingsSnapshot settings,
        int currentRound,
        Map<Team, Integer> scores,
        Map<Team, List<PlayerSummary>> teams,
        ActiveTurnSnapshot activeTurn,
        NextDrawerSnapshot nextDrawer
) {
}
