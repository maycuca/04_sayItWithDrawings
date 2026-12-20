import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LobbyPage } from '../pages/host/LobbyPage';
import type { GameSnapshot } from '../types/game';

function makeLobbySnapshot(overrides: Partial<GameSnapshot> = {}): GameSnapshot {
  return {
    roomCode: 'K7PM',
    status: 'LOBBY',
    settings: {
      turnDurationSeconds: 60,
      maxRounds: 5,
      team1Name: 'Equipo Sol',
      team2Name: 'Equipo Ola',
      soundEnabled: true,
    },
    currentRound: 1,
    scores: { TEAM_1: 0, TEAM_2: 0 },
    teams: {
      TEAM_1: [
        { id: 'p1', name: 'Ana', team: 'TEAM_1', connected: true, joinOrder: 1 },
      ],
      TEAM_2: [],
    },
    activeTurn: null,
    nextDrawer: null,
    ...overrides,
  };
}

describe('LobbyPage — QR único y registro de jugadores por equipo (CA-02)', () => {
  it('muestra un único código QR, el código de sala y deshabilita Iniciar Partida si falta un equipo', () => {
    const snapshot = makeLobbySnapshot();

    render(
      <LobbyPage
        snapshot={snapshot}
        joinUrl="http://192.168.1.42:5173/join/K7PM"
        wsStatus="connected"
        starting={false}
        actionError={null}
        onStartGame={vi.fn()}
        onKickPlayer={vi.fn()}
        onBackHome={vi.fn()}
      />
    );

    // Single QR code container
    expect(screen.getAllByTestId('lobby-qr-code')).toHaveLength(1);
    expect(screen.getByTestId('room-code')).toHaveTextContent('K7PM');
    expect(screen.getByTestId('join-url')).toHaveTextContent(
      'http://192.168.1.42:5173/join/K7PM'
    );

    // Team 1 has Ana, Team 2 is empty
    expect(screen.getByTestId('team-roster-TEAM_1')).toHaveTextContent('Ana');
    expect(screen.getByTestId('team-count-TEAM_1')).toHaveTextContent('1');
    expect(screen.getByTestId('team-count-TEAM_2')).toHaveTextContent('0');

    // Start button disabled until both teams have >= 1 player
    expect(screen.getByTestId('start-game-button')).toBeDisabled();
    expect(screen.getByTestId('min-players-hint')).toBeInTheDocument();
  });

  it('habilita Iniciar Partida cuando ambos equipos tienen al menos 1 jugador y permite expulsar jugadores', () => {
    const onStartGame = vi.fn();
    const onKickPlayer = vi.fn();

    const snapshot = makeLobbySnapshot({
      teams: {
        TEAM_1: [
          { id: 'p1', name: 'Ana', team: 'TEAM_1', connected: true, joinOrder: 1 },
        ],
        TEAM_2: [
          { id: 'p2', name: 'Sofía', team: 'TEAM_2', connected: true, joinOrder: 1 },
        ],
      },
    });

    render(
      <LobbyPage
        snapshot={snapshot}
        joinUrl="http://192.168.1.42:5173/join/K7PM"
        wsStatus="connected"
        starting={false}
        actionError={null}
        onStartGame={onStartGame}
        onKickPlayer={onKickPlayer}
        onBackHome={vi.fn()}
      />
    );

    expect(screen.getByTestId('team-roster-TEAM_2')).toHaveTextContent('Sofía');

    const startButton = screen.getByTestId('start-game-button');
    expect(startButton).toBeEnabled();
    fireEvent.click(startButton);
    expect(onStartGame).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Expulsar a Ana' }));
    expect(onKickPlayer).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'p1', name: 'Ana' })
    );
  });
});
