package com.dilocondibujos.domain;

public record Point(double x, double y) {
    public Point clamped() {
        double cx = Math.max(0.0, Math.min(1.0, x));
        double cy = Math.max(0.0, Math.min(1.0, y));
        return new Point(cx, cy);
    }
}
