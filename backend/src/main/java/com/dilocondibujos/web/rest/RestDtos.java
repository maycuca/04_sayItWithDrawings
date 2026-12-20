package com.dilocondibujos.web.rest;

import com.dilocondibujos.domain.GameSnapshot;
import com.dilocondibujos.domain.Team;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public final class RestDtos {

    private RestDtos() {
    }

    public record ErrorResponse(String code, String message) {
    }

    public record UpdateSettingsRequest(
            @NotNull(message = "La duración del turno es obligatoria.")
            @Min(value = 15, message = "La duración del turno debe ser al menos 15 segundos.")
            @Max(value = 180, message = "La duración del turno no puede superar 180 segundos.")
            Integer turnDurationSeconds,

            @NotNull(message = "El máximo de rondas es obligatorio.")
            @Min(value = 1, message = "El máximo de rondas debe ser al menos 1.")
            @Max(value = 20, message = "El máximo de rondas no puede superar 20.")
            Integer maxRounds,

            @NotBlank(message = "El nombre del Equipo 1 es obligatorio.")
            @Size(min = 2, max = 24, message = "El nombre del Equipo 1 debe tener entre 2 y 24 caracteres.")
            String team1Name,

            @NotBlank(message = "El nombre del Equipo 2 es obligatorio.")
            @Size(min = 2, max = 24, message = "El nombre del Equipo 2 debe tener entre 2 y 24 caracteres.")
            String team2Name,

            @NotNull(message = "El campo soundEnabled es obligatorio.")
            Boolean soundEnabled,

            String customBaseUrl
    ) {
    }

    public record CreateGameResponse(
            String gameId,
            String roomCode,
            String hostToken,
            GameSnapshot state
    ) {
    }

    public record JoinPlayerRequest(
            @NotBlank(message = "El nombre del jugador es obligatorio.")
            @Size(min = 2, max = 20, message = "El nombre debe tener entre 2 y 20 caracteres.")
            String name,

            @NotNull(message = "Debes seleccionar un equipo.")
            Team team
    ) {
    }

    public record JoinPlayerResponse(
            String playerId,
            String playerToken,
            String name,
            Team team,
            String roomCode
    ) {
    }
}
