package com.dilocondibujos.repository;

import com.dilocondibujos.domain.PlayerRecord;
import com.dilocondibujos.domain.Team;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;

@Repository
public class PlayerRepository {

    private final JdbcClient jdbcClient;

    public PlayerRepository(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    public void insert(PlayerRecord player) {
        jdbcClient.sql("""
                        INSERT INTO players (
                            id, game_id, token, name, team, join_order, connected, created_at
                        ) VALUES (
                            :id, :gameId, :token, :name, :team, :joinOrder, :connected, :createdAt
                        )
                        """)
                .param("id", player.id())
                .param("gameId", player.gameId())
                .param("token", player.token())
                .param("name", player.name())
                .param("team", player.team().name())
                .param("joinOrder", player.joinOrder())
                .param("connected", player.connected() ? 1 : 0)
                .param("createdAt", player.createdAt().toString())
                .update();
    }

    public void updateConnected(String playerId, boolean connected) {
        jdbcClient.sql("UPDATE players SET connected = :connected WHERE id = :id")
                .param("id", playerId)
                .param("connected", connected ? 1 : 0)
                .update();
    }

    public int deleteByIdAndGameId(String playerId, String gameId) {
        return jdbcClient.sql("DELETE FROM players WHERE id = :id AND game_id = :gameId")
                .param("id", playerId)
                .param("gameId", gameId)
                .update();
    }

    public List<PlayerRecord> findByGameId(String gameId) {
        return jdbcClient.sql("""
                        SELECT id, game_id, token, name, team, join_order, connected, created_at
                        FROM players
                        WHERE game_id = :gameId
                        ORDER BY join_order ASC, created_at ASC
                        """)
                .param("gameId", gameId)
                .query((rs, rowNum) -> new PlayerRecord(
                        rs.getString("id"),
                        rs.getString("game_id"),
                        rs.getString("token"),
                        rs.getString("name"),
                        Team.valueOf(rs.getString("team")),
                        rs.getInt("join_order"),
                        rs.getInt("connected") != 0,
                        Instant.parse(rs.getString("created_at"))
                ))
                .list();
    }
}
