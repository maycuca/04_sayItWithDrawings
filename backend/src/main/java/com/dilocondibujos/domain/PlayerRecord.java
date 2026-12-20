package com.dilocondibujos.domain;

import java.time.Instant;

public record PlayerRecord(
        String id,
        String gameId,
        String token,
        String name,
        Team team,
        int joinOrder,
        boolean connected,
        Instant createdAt
) {
    public PlayerSummary toSummary() {
        return new PlayerSummary(id, name, team, connected, joinOrder);
    }

    public PlayerRecord withConnected(boolean newConnected) {
        return new PlayerRecord(id, gameId, token, name, team, joinOrder, newConnected, createdAt);
    }
}
