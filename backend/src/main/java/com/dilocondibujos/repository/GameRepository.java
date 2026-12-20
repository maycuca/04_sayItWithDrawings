package com.dilocondibujos.repository;

import com.dilocondibujos.domain.GameRecord;
import com.dilocondibujos.domain.GameStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.Optional;

@Repository
public class GameRepository {

    private final JdbcClient jdbcClient;

    public GameRepository(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    public void insert(GameRecord game) {
        jdbcClient.sql("""
                        INSERT INTO games (
                            id, room_code, status, turn_duration_seconds, max_rounds, current_round,
                            team1_name, team2_name, team1_score, team2_score, created_at, finished_at
                        ) VALUES (
                            :id, :roomCode, :status, :turnDurationSeconds, :maxRounds, :currentRound,
                            :team1Name, :team2Name, :team1Score, :team2Score, :createdAt, :finishedAt
                        )
                        """)
                .param("id", game.id())
                .param("roomCode", game.roomCode())
                .param("status", game.status().name())
                .param("turnDurationSeconds", game.turnDurationSeconds())
                .param("maxRounds", game.maxRounds())
                .param("currentRound", game.currentRound())
                .param("team1Name", game.team1Name())
                .param("team2Name", game.team2Name())
                .param("team1Score", game.team1Score())
                .param("team2Score", game.team2Score())
                .param("createdAt", game.createdAt().toString())
                .param("finishedAt", game.finishedAt() != null ? game.finishedAt().toString() : null)
                .update();
    }

    public void updateState(String gameId, GameStatus status, int maxRounds, int currentRound,
                            int team1Score, int team2Score, Instant finishedAt) {
        jdbcClient.sql("""
                        UPDATE games
                        SET status = :status,
                            max_rounds = :maxRounds,
                            current_round = :currentRound,
                            team1_score = :team1Score,
                            team2_score = :team2Score,
                            finished_at = :finishedAt
                        WHERE id = :id
                        """)
                .param("id", gameId)
                .param("status", status.name())
                .param("maxRounds", maxRounds)
                .param("currentRound", currentRound)
                .param("team1Score", team1Score)
                .param("team2Score", team2Score)
                .param("finishedAt", finishedAt != null ? finishedAt.toString() : null)
                .update();
    }

    public boolean existsByRoomCode(String roomCode) {
        Integer count = jdbcClient.sql("SELECT COUNT(*) FROM games WHERE room_code = :roomCode")
                .param("roomCode", roomCode)
                .query(Integer.class)
                .single();
        return count != null && count > 0;
    }

    public Optional<GameRecord> findByRoomCode(String roomCode) {
        return jdbcClient.sql("""
                        SELECT id, room_code, status, turn_duration_seconds, max_rounds, current_round,
                               team1_name, team2_name, team1_score, team2_score, created_at, finished_at
                        FROM games
                        WHERE room_code = :roomCode
                        """)
                .param("roomCode", roomCode)
                .query((rs, rowNum) -> {
                    String finishedAtStr = rs.getString("finished_at");
                    return new GameRecord(
                            rs.getString("id"),
                            rs.getString("room_code"),
                            GameStatus.valueOf(rs.getString("status")),
                            rs.getInt("turn_duration_seconds"),
                            rs.getInt("max_rounds"),
                            rs.getInt("current_round"),
                            rs.getString("team1_name"),
                            rs.getString("team2_name"),
                            rs.getInt("team1_score"),
                            rs.getInt("team2_score"),
                            Instant.parse(rs.getString("created_at")),
                            finishedAtStr != null ? Instant.parse(finishedAtStr) : null
                    );
                })
                .optional();
    }
}
