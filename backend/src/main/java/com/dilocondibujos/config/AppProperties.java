package com.dilocondibujos.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app")
public record AppProperties(
        Db db,
        Frontend frontend,
        Game game
) {
    public AppProperties {
        if (db == null) {
            db = new Db("data/dilo-con-dibujos.db");
        }
        if (frontend == null) {
            frontend = new Frontend(5173);
        }
        if (game == null) {
            game = new Game(1000L, 0L, 3500L);
        }
    }

    public record Db(String path) {
        public Db {
            if (path == null || path.isBlank()) {
                path = "data/dilo-con-dibujos.db";
            }
        }
    }

    public record Frontend(int port) {
        public Frontend {
            if (port <= 0) {
                port = 5173;
            }
        }
    }

    public record Game(long timerTickMs, long overrideTurnDurationMs, long autoAdvanceDelayMs) {
        public Game {
            if (timerTickMs <= 0) {
                timerTickMs = 1000L;
            }
            if (overrideTurnDurationMs < 0) {
                overrideTurnDurationMs = 0L;
            }
            if (autoAdvanceDelayMs < 0) {
                autoAdvanceDelayMs = 3500L;
            }
        }
    }
}
