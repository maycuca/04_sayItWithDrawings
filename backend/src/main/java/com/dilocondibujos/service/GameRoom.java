package com.dilocondibujos.service;

import com.dilocondibujos.domain.ActiveTurnSnapshot;
import com.dilocondibujos.domain.GameSettingsSnapshot;
import com.dilocondibujos.domain.GameSnapshot;
import com.dilocondibujos.domain.GameStatus;
import com.dilocondibujos.domain.NextDrawerSnapshot;
import com.dilocondibujos.domain.PlayerRecord;
import com.dilocondibujos.domain.PlayerSummary;
import com.dilocondibujos.domain.Team;
import com.dilocondibujos.domain.TurnOutcome;
import com.dilocondibujos.domain.Word;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.locks.ReentrantLock;

final class GameRoom {

    final String gameId;
    final String roomCode;
    final String hostToken;
    final int turnDurationSeconds;
    final int initialMaxRounds;
    final String team1Name;
    final String team2Name;
    final boolean soundEnabled;
    final ReentrantLock lock = new ReentrantLock();

    GameStatus status = GameStatus.LOBBY;
    int maxRounds;
    int currentRound = 1;
    Team currentTeam = Team.TEAM_1;
    int team1Score = 0;
    int team2Score = 0;

    final List<PlayerRecord> team1Players = new ArrayList<>();
    final List<PlayerRecord> team2Players = new ArrayList<>();
    int team1JoinOrderSeq = 0;
    int team2JoinOrderSeq = 0;
    int team1Cursor = 0;
    int team2Cursor = 0;
    int turnNumberSeq = 0;

    final Set<Long> usedWordIds = new HashSet<>();
    Long lastWordId = null;

    ActiveTurnState activeTurn = null;
    ScheduledFuture<?> timeoutFuture = null;
    ScheduledFuture<?> tickFuture = null;
    ScheduledFuture<?> autoAdvanceFuture = null;

    GameRoom(
            String gameId,
            String roomCode,
            String hostToken,
            int turnDurationSeconds,
            int maxRounds,
            String team1Name,
            String team2Name,
            boolean soundEnabled
    ) {
        this.gameId = gameId;
        this.roomCode = roomCode;
        this.hostToken = hostToken;
        this.turnDurationSeconds = turnDurationSeconds;
        this.initialMaxRounds = maxRounds;
        this.maxRounds = maxRounds;
        this.team1Name = team1Name;
        this.team2Name = team2Name;
        this.soundEnabled = soundEnabled;
    }

    List<PlayerRecord> playersForTeam(Team team) {
        return team == Team.TEAM_1 ? team1Players : team2Players;
    }

    int nextJoinOrderForTeam(Team team) {
        if (team == Team.TEAM_1) {
            team1JoinOrderSeq++;
            return team1JoinOrderSeq;
        }
        team2JoinOrderSeq++;
        return team2JoinOrderSeq;
    }

    boolean hasPlayerNameIgnoreCase(String candidateName) {
        for (PlayerRecord p : team1Players) {
            if (p.name().equalsIgnoreCase(candidateName)) {
                return true;
            }
        }
        for (PlayerRecord p : team2Players) {
            if (p.name().equalsIgnoreCase(candidateName)) {
                return true;
            }
        }
        return false;
    }

    Optional<PlayerRecord> findPlayerByToken(String token) {
        if (token == null || token.isBlank()) {
            return Optional.empty();
        }
        for (PlayerRecord p : team1Players) {
            if (p.token().equals(token)) {
                return Optional.of(p);
            }
        }
        for (PlayerRecord p : team2Players) {
            if (p.token().equals(token)) {
                return Optional.of(p);
            }
        }
        return Optional.empty();
    }

    Optional<PlayerRecord> findPlayerById(String playerId) {
        for (PlayerRecord p : team1Players) {
            if (p.id().equals(playerId)) {
                return Optional.of(p);
            }
        }
        for (PlayerRecord p : team2Players) {
            if (p.id().equals(playerId)) {
                return Optional.of(p);
            }
        }
        return Optional.empty();
    }

    boolean updatePlayerConnected(String playerId, boolean connected) {
        for (int i = 0; i < team1Players.size(); i++) {
            PlayerRecord p = team1Players.get(i);
            if (p.id().equals(playerId)) {
                if (p.connected() == connected) {
                    return false;
                }
                team1Players.set(i, p.withConnected(connected));
                return true;
            }
        }
        for (int i = 0; i < team2Players.size(); i++) {
            PlayerRecord p = team2Players.get(i);
            if (p.id().equals(playerId)) {
                if (p.connected() == connected) {
                    return false;
                }
                team2Players.set(i, p.withConnected(connected));
                return true;
            }
        }
        return false;
    }

    boolean removePlayerById(String playerId) {
        return team1Players.removeIf(p -> p.id().equals(playerId))
                || team2Players.removeIf(p -> p.id().equals(playerId));
    }

    PlayerRecord selectNextDrawerForCurrentTeam() {
        if (currentTeam == Team.TEAM_1) {
            PlayerRecord drawer = team1Players.get(team1Cursor % team1Players.size());
            team1Cursor++;
            return drawer;
        }
        PlayerRecord drawer = team2Players.get(team2Cursor % team2Players.size());
        team2Cursor++;
        return drawer;
    }

    void awardPointTo(Team team) {
        if (team == Team.TEAM_1) {
            team1Score++;
        } else {
            team2Score++;
        }
    }

    Map<Team, Integer> scoresMap() {
        Map<Team, Integer> scores = new LinkedHashMap<>();
        scores.put(Team.TEAM_1, team1Score);
        scores.put(Team.TEAM_2, team2Score);
        return scores;
    }

    void cancelTimers() {
        if (timeoutFuture != null) {
            timeoutFuture.cancel(false);
            timeoutFuture = null;
        }
        if (tickFuture != null) {
            tickFuture.cancel(false);
            tickFuture = null;
        }
        if (autoAdvanceFuture != null) {
            autoAdvanceFuture.cancel(false);
            autoAdvanceFuture = null;
        }
    }

    int computeRemainingSeconds(Instant now, Instant endsAt) {
        if (endsAt == null) {
            return turnDurationSeconds;
        }
        long remainingMs = Duration.between(now, endsAt).toMillis();
        if (remainingMs <= 0) {
            return 0;
        }
        long ceilSeconds = (remainingMs + 999L) / 1000L;
        return (int) Math.min(turnDurationSeconds, ceilSeconds);
    }

    GameSnapshot toSnapshot(Instant now) {
        GameSettingsSnapshot settingsSnapshot = new GameSettingsSnapshot(
                turnDurationSeconds,
                maxRounds,
                team1Name,
                team2Name,
                soundEnabled
        );

        Map<Team, List<PlayerSummary>> teams = new LinkedHashMap<>();
        teams.put(Team.TEAM_1, team1Players.stream().map(PlayerRecord::toSummary).toList());
        teams.put(Team.TEAM_2, team2Players.stream().map(PlayerRecord::toSummary).toList());

        ActiveTurnSnapshot activeTurnSnapshot = null;
        if (activeTurn != null) {
            int remaining;
            if (status == GameStatus.TURN_READY) {
                remaining = turnDurationSeconds;
            } else if (status == GameStatus.DRAWING) {
                remaining = computeRemainingSeconds(now, activeTurn.endsAt);
            } else {
                remaining = activeTurn.finalRemainingSeconds;
            }

            // Security invariant: NEVER expose revealedWord during TURN_READY or DRAWING
            String revealedWord = (status == GameStatus.TURN_RESULT && activeTurn.word != null)
                    ? activeTurn.word.text()
                    : null;

            Instant effectiveEndsAt = (status == GameStatus.TURN_RESULT && activeTurn.resultEndsAt != null)
                    ? activeTurn.resultEndsAt
                    : activeTurn.endsAt;

            activeTurnSnapshot = new ActiveTurnSnapshot(
                    activeTurn.turnId,
                    activeTurn.roundNumber,
                    activeTurn.turnNumber,
                    activeTurn.team,
                    activeTurn.drawerId,
                    activeTurn.drawerName,
                    status,
                    turnDurationSeconds,
                    remaining,
                    effectiveEndsAt != null ? effectiveEndsAt.toEpochMilli() : null,
                    activeTurn.outcome,
                    revealedWord
            );
        }

        NextDrawerSnapshot nextDrawerSnapshot = computeNextDrawer();

        return new GameSnapshot(
                roomCode,
                status,
                settingsSnapshot,
                currentRound,
                scoresMap(),
                teams,
                activeTurnSnapshot,
                nextDrawerSnapshot
        );
    }

    private NextDrawerSnapshot computeNextDrawer() {
        if (status == GameStatus.LOBBY || status == GameStatus.GAME_OVER) {
            return null;
        }
        if (currentTeam == Team.TEAM_1) {
            if (team2Players.isEmpty()) {
                return null;
            }
            PlayerRecord next = team2Players.get(team2Cursor % team2Players.size());
            return new NextDrawerSnapshot(Team.TEAM_2, next.id(), next.name());
        } else {
            if (currentRound >= maxRounds || team1Players.isEmpty()) {
                return null;
            }
            PlayerRecord next = team1Players.get(team1Cursor % team1Players.size());
            return new NextDrawerSnapshot(Team.TEAM_1, next.id(), next.name());
        }
    }

    static final class ActiveTurnState {
        final String turnId;
        final int roundNumber;
        final int turnNumber;
        final Team team;
        final String drawerId;
        final String drawerName;
        Word word;
        Instant startedAt;
        Instant endsAt;
        Instant resultEndsAt;
        TurnOutcome outcome;
        int finalRemainingSeconds;

        ActiveTurnState(
                String turnId,
                int roundNumber,
                int turnNumber,
                Team team,
                String drawerId,
                String drawerName
        ) {
            this.turnId = turnId;
            this.roundNumber = roundNumber;
            this.turnNumber = turnNumber;
            this.team = team;
            this.drawerId = drawerId;
            this.drawerName = drawerName;
        }
    }
}
