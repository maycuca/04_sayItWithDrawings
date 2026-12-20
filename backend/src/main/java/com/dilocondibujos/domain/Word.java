package com.dilocondibujos.domain;

public record Word(
        long id,
        String text,
        String category,
        Difficulty difficulty
) {
}
