package com.dilocondibujos.domain;

public record PlayerSummary(
        String id,
        String name,
        Team team,
        boolean connected,
        int joinOrder
) {
}
