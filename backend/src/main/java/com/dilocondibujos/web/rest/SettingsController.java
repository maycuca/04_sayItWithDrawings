package com.dilocondibujos.web.rest;

import com.dilocondibujos.domain.AppSettings;
import com.dilocondibujos.service.SettingsService;
import com.dilocondibujos.web.rest.RestDtos.UpdateSettingsRequest;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/settings")
public class SettingsController {

    private final SettingsService settingsService;

    public SettingsController(SettingsService settingsService) {
        this.settingsService = settingsService;
    }

    @GetMapping
    public AppSettings getSettings() {
        return settingsService.getSettings();
    }

    @PutMapping
    public AppSettings updateSettings(@Valid @RequestBody UpdateSettingsRequest request) {
        return settingsService.updateSettings(
                request.turnDurationSeconds(),
                request.maxRounds(),
                request.team1Name(),
                request.team2Name(),
                request.soundEnabled(),
                request.customBaseUrl()
        );
    }
}
