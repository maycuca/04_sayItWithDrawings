package com.dilocondibujos.repository;

import com.dilocondibujos.domain.AppSettings;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.Optional;

@Repository
public class SettingsRepository {

    private final JdbcClient jdbcClient;

    public SettingsRepository(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    public Optional<AppSettings> findSettings() {
        return jdbcClient.sql("""
                        SELECT turn_duration_seconds, max_rounds, team1_name, team2_name, sound_enabled, custom_base_url
                        FROM app_settings
                        WHERE id = 1
                        """)
                .query((rs, rowNum) -> new AppSettings(
                        rs.getInt("turn_duration_seconds"),
                        rs.getInt("max_rounds"),
                        rs.getString("team1_name"),
                        rs.getString("team2_name"),
                        rs.getInt("sound_enabled") != 0,
                        rs.getString("custom_base_url")
                ))
                .optional();
    }

    public AppSettings saveSettings(AppSettings settings) {
        jdbcClient.sql("""
                        INSERT INTO app_settings (
                            id, turn_duration_seconds, max_rounds, team1_name, team2_name, sound_enabled, custom_base_url, updated_at
                        ) VALUES (1, :turnDurationSeconds, :maxRounds, :team1Name, :team2Name, :soundEnabled, :customBaseUrl, :updatedAt)
                        ON CONFLICT(id) DO UPDATE SET
                            turn_duration_seconds = excluded.turn_duration_seconds,
                            max_rounds = excluded.max_rounds,
                            team1_name = excluded.team1_name,
                            team2_name = excluded.team2_name,
                            sound_enabled = excluded.sound_enabled,
                            custom_base_url = excluded.custom_base_url,
                            updated_at = excluded.updated_at
                        """)
                .param("turnDurationSeconds", settings.turnDurationSeconds())
                .param("maxRounds", settings.maxRounds())
                .param("team1Name", settings.team1Name())
                .param("team2Name", settings.team2Name())
                .param("soundEnabled", settings.soundEnabled() ? 1 : 0)
                .param("customBaseUrl", settings.customBaseUrl())
                .param("updatedAt", Instant.now().toString())
                .update();
        return settings;
    }
}
