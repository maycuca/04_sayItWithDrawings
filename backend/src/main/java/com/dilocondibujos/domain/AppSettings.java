package com.dilocondibujos.domain;

public record AppSettings(
        int turnDurationSeconds,
        int maxRounds,
        String team1Name,
        String team2Name,
        boolean soundEnabled,
        String customBaseUrl
) {
    public GameSettingsSnapshot toGameSettingsSnapshot() {
        return new GameSettingsSnapshot(
                turnDurationSeconds,
                maxRounds,
                team1Name,
                team2Name,
                soundEnabled
        );
    }
}
