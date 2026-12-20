package com.dilocondibujos.domain;

import org.springframework.http.HttpStatus;

public enum ErrorCode {
    VALIDATION_ERROR(HttpStatus.BAD_REQUEST),
    INVALID_MESSAGE(HttpStatus.BAD_REQUEST),
    UNAUTHORIZED(HttpStatus.UNAUTHORIZED),
    FORBIDDEN(HttpStatus.FORBIDDEN),
    GAME_NOT_FOUND(HttpStatus.NOT_FOUND),
    PLAYER_NOT_FOUND(HttpStatus.NOT_FOUND),
    DUPLICATE_PLAYER_NAME(HttpStatus.CONFLICT),
    MIN_PLAYERS_REQUIRED(HttpStatus.CONFLICT),
    INVALID_GAME_STATE(HttpStatus.CONFLICT),
    TURN_TIME_EXPIRED(HttpStatus.CONFLICT),
    INTERNAL_ERROR(HttpStatus.INTERNAL_SERVER_ERROR);

    private final HttpStatus httpStatus;

    ErrorCode(HttpStatus httpStatus) {
        this.httpStatus = httpStatus;
    }

    public HttpStatus httpStatus() {
        return httpStatus;
    }
}
