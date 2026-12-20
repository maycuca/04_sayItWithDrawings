package com.dilocondibujos.domain;

import java.time.Instant;

public record TurnRecord(
        String id,
        String gameId,
        int roundNumber,
        int turnNumber,
        Team team,
        String drawerPlayerId,
        long wordId,
        TurnOutcome outcome,
        int remainingSeconds,
        Instant startedAt,
        Instant endedAt
) {
}
