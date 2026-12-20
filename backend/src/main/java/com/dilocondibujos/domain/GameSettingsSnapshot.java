package com.dilocondibujos.domain;

public record GameSettingsSnapshot(
        int turnDurationSeconds,
        int maxRounds,
        String team1Name,
        String team2Name,
        boolean soundEnabled
) {
}
