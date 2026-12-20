package com.dilocondibujos.repository;

import com.dilocondibujos.domain.Team;
import com.dilocondibujos.domain.TurnOutcome;
import com.dilocondibujos.domain.TurnRecord;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;

@Repository
public class TurnRepository {

    private final JdbcClient jdbcClient;

    public TurnRepository(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    public void insert(TurnRecord turn) {
        jdbcClient.sql("""
                        INSERT INTO turns (
                            id, game_id, round_number, turn_number, team, drawer_player_id,
                            word_id, outcome, remaining_seconds, started_at, ended_at
                        ) VALUES (
                            :id, :gameId, :roundNumber, :turnNumber, :team, :drawerPlayerId,
                            :wordId, :outcome, :remainingSeconds, :startedAt, :endedAt
                        )
                        """)
                .param("id", turn.id())
                .param("gameId", turn.gameId())
                .param("roundNumber", turn.roundNumber())
                .param("turnNumber", turn.turnNumber())
                .param("team", turn.team().name())
                .param("drawerPlayerId", turn.drawerPlayerId())
                .param("wordId", turn.wordId())
                .param("outcome", turn.outcome().name())
                .param("remainingSeconds", turn.remainingSeconds())
                .param("startedAt", turn.startedAt() != null ? turn.startedAt().toString() : null)
                .param("endedAt", turn.endedAt().toString())
                .update();
    }

    public List<TurnRecord> findByGameId(String gameId) {
        return jdbcClient.sql("""
                        SELECT id, game_id, round_number, turn_number, team, drawer_player_id,
                               word_id, outcome, remaining_seconds, started_at, ended_at
                        FROM turns
                        WHERE game_id = :gameId
                        ORDER BY turn_number ASC
                        """)
                .param("gameId", gameId)
                .query((rs, rowNum) -> {
                    String startedAtStr = rs.getString("started_at");
                    return new TurnRecord(
                            rs.getString("id"),
                            rs.getString("game_id"),
                            rs.getInt("round_number"),
                            rs.getInt("turn_number"),
                            Team.valueOf(rs.getString("team")),
                            rs.getString("drawer_player_id"),
                            rs.getLong("word_id"),
                            TurnOutcome.valueOf(rs.getString("outcome")),
                            rs.getInt("remaining_seconds"),
                            startedAtStr != null ? Instant.parse(startedAtStr) : null,
                            Instant.parse(rs.getString("ended_at"))
                    );
                })
                .list();
    }
}
