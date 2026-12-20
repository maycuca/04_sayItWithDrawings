package com.dilocondibujos.domain;

public record ActiveTurnSnapshot(
        String turnId,
        int roundNumber,
        int turnNumber,
        Team team,
        String drawerId,
        String drawerName,
        GameStatus phase,
        int durationSeconds,
        int remainingSeconds,
        Long endsAtEpochMs,
        TurnOutcome outcome,
        String revealedWord
) {
}
