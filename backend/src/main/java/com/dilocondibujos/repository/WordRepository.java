package com.dilocondibujos.repository;

import com.dilocondibujos.domain.Difficulty;
import com.dilocondibujos.domain.Word;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public class WordRepository {

    private final JdbcClient jdbcClient;

    public WordRepository(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    public List<Word> findAll() {
        return jdbcClient.sql("SELECT id, text, category, difficulty FROM words ORDER BY id")
                .query((rs, rowNum) -> new Word(
                        rs.getLong("id"),
                        rs.getString("text"),
                        rs.getString("category"),
                        Difficulty.valueOf(rs.getString("difficulty"))
                ))
                .list();
    }

    public long count() {
        return jdbcClient.sql("SELECT COUNT(*) FROM words")
                .query(Long.class)
                .single();
    }
}
