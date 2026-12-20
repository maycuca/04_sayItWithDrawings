package com.dilocondibujos.web.ws;

import com.dilocondibujos.domain.Point;
import com.dilocondibujos.domain.Stroke;
import com.dilocondibujos.domain.Team;
import com.dilocondibujos.domain.TurnOutcome;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.List;
import java.util.Map;

public final class WsPayloads {

    private WsPayloads() {
    }

    public static final Map<String, Object> EMPTY = Map.of();

    public record ErrorPayload(String code, String message) {
    }

    public record TimerTickPayload(int remainingSeconds, long endsAtEpochMs) {
    }

    public record DrawerSecretWordPayload(String turnId, String word, String category) {
    }

    public record StrokeStartPayload(
            String strokeId,
            String color,
            double size,
            @JsonProperty("isEraser") boolean isEraser,
            Point point
    ) {
    }

    public record StrokePointsPayload(
            String strokeId,
            List<Point> points
    ) {
    }

    public record StrokeEndPayload(String strokeId) {
    }

    public record CanvasSyncPayload(List<Stroke> strokes) {
    }

    public record TurnFinishedPayload(
            TurnOutcome outcome,
            String revealedWord,
            Team awardedTeam,
            Map<Team, Integer> scores
    ) {
    }
}
