package com.dilocondibujos.domain;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.List;

public record Stroke(
        String strokeId,
        String color,
        double size,
        @JsonProperty("isEraser") boolean isEraser,
        List<Point> points
) {
}
