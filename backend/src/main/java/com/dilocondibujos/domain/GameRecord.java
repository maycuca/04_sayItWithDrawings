package com.dilocondibujos.domain;

import java.time.Instant;

public record GameRecord(
        String id,
        String roomCode,
        GameStatus status,
        int turnDurationSeconds,
        int maxRounds,
        int currentRound,
        String team1Name,
        String team2Name,
        int team1Score,
        int team2Score,
        Instant createdAt,
        Instant finishedAt
) {
}
