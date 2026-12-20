package com.dilocondibujos.service;

import com.dilocondibujos.domain.AppSettings;
import com.dilocondibujos.domain.ErrorCode;
import com.dilocondibujos.domain.GameException;
import com.dilocondibujos.repository.SettingsRepository;
import org.springframework.stereotype.Service;

@Service
public class SettingsService {

    public static final int MIN_TURN_DURATION_SECONDS = 15;
    public static final int MAX_TURN_DURATION_SECONDS = 180;
    public static final int MIN_ROUNDS = 1;
    public static final int MAX_ROUNDS = 20;
    public static final int MIN_TEAM_NAME_LENGTH = 2;
    public static final int MAX_TEAM_NAME_LENGTH = 24;

    private static final AppSettings DEFAULT_SETTINGS = new AppSettings(
            60,
            5,
            "Equipo Sol",
            "Equipo Ola",
            true,
            null
    );

    private final SettingsRepository settingsRepository;

    public SettingsService(SettingsRepository settingsRepository) {
        this.settingsRepository = settingsRepository;
    }

    public AppSettings getSettings() {
        return settingsRepository.findSettings().orElse(DEFAULT_SETTINGS);
    }

    public AppSettings updateSettings(
            int turnDurationSeconds,
            int maxRounds,
            String team1Name,
            String team2Name,
            boolean soundEnabled,
            String customBaseUrl
    ) {
        if (turnDurationSeconds < MIN_TURN_DURATION_SECONDS || turnDurationSeconds > MAX_TURN_DURATION_SECONDS) {
            throw new GameException(
                    ErrorCode.VALIDATION_ERROR,
                    "La duración del turno debe estar entre " + MIN_TURN_DURATION_SECONDS + " y " + MAX_TURN_DURATION_SECONDS + " segundos."
            );
        }
        if (maxRounds < MIN_ROUNDS || maxRounds > MAX_ROUNDS) {
            throw new GameException(
                    ErrorCode.VALIDATION_ERROR,
                    "El máximo de rondas debe estar entre " + MIN_ROUNDS + " y " + MAX_ROUNDS + "."
            );
        }

        String normalizedTeam1 = normalizeTeamName(team1Name, "Equipo 1");
        String normalizedTeam2 = normalizeTeamName(team2Name, "Equipo 2");
        String normalizedBaseUrl = normalizeCustomBaseUrl(customBaseUrl);

        AppSettings updated = new AppSettings(
                turnDurationSeconds,
                maxRounds,
                normalizedTeam1,
                normalizedTeam2,
                soundEnabled,
                normalizedBaseUrl
        );
        return settingsRepository.saveSettings(updated);
    }

    private String normalizeTeamName(String name, String label) {
        if (name == null || name.isBlank()) {
            throw new GameException(ErrorCode.VALIDATION_ERROR, "El nombre de " + label + " no puede estar vacío.");
        }
        String trimmed = name.trim();
        if (trimmed.length() < MIN_TEAM_NAME_LENGTH || trimmed.length() > MAX_TEAM_NAME_LENGTH) {
            throw new GameException(
                    ErrorCode.VALIDATION_ERROR,
                    "El nombre de " + label + " debe tener entre " + MIN_TEAM_NAME_LENGTH + " y " + MAX_TEAM_NAME_LENGTH + " caracteres."
            );
        }
        return trimmed;
    }

    private String normalizeCustomBaseUrl(String customBaseUrl) {
        if (customBaseUrl == null || customBaseUrl.isBlank()) {
            return null;
        }
        String trimmed = customBaseUrl.trim();
        while (trimmed.endsWith("/")) {
            trimmed = trimmed.substring(0, trimmed.length() - 1);
        }
        return trimmed.isEmpty() ? null : trimmed;
    }
}
