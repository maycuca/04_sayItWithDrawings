package com.dilocondibujos.web.rest;

import com.dilocondibujos.domain.GameSnapshot;
import com.dilocondibujos.service.GameEngineService;
import com.dilocondibujos.web.rest.RestDtos.CreateGameResponse;
import com.dilocondibujos.web.rest.RestDtos.JoinPlayerRequest;
import com.dilocondibujos.web.rest.RestDtos.JoinPlayerResponse;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/games")
public class GameController {

    private static final String HOST_TOKEN_HEADER = "X-Host-Token";

    private final GameEngineService gameEngineService;

    public GameController(GameEngineService gameEngineService) {
        this.gameEngineService = gameEngineService;
    }

    @PostMapping
    public ResponseEntity<CreateGameResponse> createGame() {
        GameEngineService.CreatedGame created = gameEngineService.createGame();
        return ResponseEntity.status(HttpStatus.CREATED).body(new CreateGameResponse(
                created.gameId(),
                created.roomCode(),
                created.hostToken(),
                created.state()
        ));
    }

    @GetMapping("/{roomCode}")
    public GameSnapshot getGame(@PathVariable String roomCode) {
        return gameEngineService.getGameSnapshot(roomCode);
    }

    @PostMapping("/{roomCode}/players")
    public ResponseEntity<JoinPlayerResponse> joinPlayer(
            @PathVariable String roomCode,
            @Valid @RequestBody JoinPlayerRequest request
    ) {
        GameEngineService.JoinedPlayer joined = gameEngineService.joinPlayer(
                roomCode,
                request.name(),
                request.team()
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(new JoinPlayerResponse(
                joined.playerId(),
                joined.playerToken(),
                joined.name(),
                joined.team(),
                joined.roomCode()
        ));
    }

    @PostMapping("/{roomCode}/players/{playerId}/reconnect")
    public JoinPlayerResponse reconnectPlayer(
            @PathVariable String roomCode,
            @PathVariable String playerId
    ) {
        GameEngineService.JoinedPlayer reconnected = gameEngineService.reconnectPlayer(roomCode, playerId);
        return new JoinPlayerResponse(
                reconnected.playerId(),
                reconnected.playerToken(),
                reconnected.name(),
                reconnected.team(),
                reconnected.roomCode()
        );
    }

    @DeleteMapping("/{roomCode}/players/{playerId}")
    public ResponseEntity<Void> kickPlayer(
            @PathVariable String roomCode,
            @PathVariable String playerId,
            @RequestHeader(value = HOST_TOKEN_HEADER, required = false) String hostToken
    ) {
        gameEngineService.kickPlayer(roomCode, hostToken, playerId);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{roomCode}/start")
    public GameSnapshot startGame(
            @PathVariable String roomCode,
            @RequestHeader(value = HOST_TOKEN_HEADER, required = false) String hostToken
    ) {
        return gameEngineService.startGame(roomCode, hostToken);
    }

    @PostMapping("/{roomCode}/next-turn")
    public GameSnapshot nextTurn(
            @PathVariable String roomCode,
            @RequestHeader(value = HOST_TOKEN_HEADER, required = false) String hostToken
    ) {
        return gameEngineService.nextTurn(roomCode, hostToken);
    }

    @PostMapping("/{roomCode}/skip-turn")
    public GameSnapshot skipTurn(
            @PathVariable String roomCode,
            @RequestHeader(value = HOST_TOKEN_HEADER, required = false) String hostToken
    ) {
        return gameEngineService.skipTurn(roomCode, hostToken);
    }

    @PostMapping("/{roomCode}/tiebreaker")
    public GameSnapshot tiebreaker(
            @PathVariable String roomCode,
            @RequestHeader(value = HOST_TOKEN_HEADER, required = false) String hostToken
    ) {
        return gameEngineService.startTiebreaker(roomCode, hostToken);
    }

    @PostMapping("/{roomCode}/rematch")
    public GameSnapshot rematch(
            @PathVariable String roomCode,
            @RequestHeader(value = HOST_TOKEN_HEADER, required = false) String hostToken
    ) {
        return gameEngineService.startRematch(roomCode, hostToken);
    }
}
