import { createRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { CanvasViewerHandle } from '../components/CanvasViewer';
import { HostGamePage } from '../pages/host/HostGamePage';
import type { GameSnapshot } from '../types/game';

const sampleSnapshot: GameSnapshot = {
  roomCode: 'K7PM',
  status: 'DRAWING',
  settings: {
    turnDurationSeconds: 60,
    maxRounds: 5,
    team1Name: 'Equipo Sol',
    team2Name: 'Equipo Ola',
    soundEnabled: true,
    customBaseUrl: null,
  },
  currentRound: 1,
  scores: { TEAM_1: 1, TEAM_2: 0 },
  teams: {
    TEAM_1: [{ id: 'p1', name: 'Ana', team: 'TEAM_1', connected: true, joinOrder: 1 }],
    TEAM_2: [{ id: 'p2', name: 'Sofía', team: 'TEAM_2', connected: true, joinOrder: 1 }],
  },
  activeTurn: {
    turnId: 't1',
    roundNumber: 1,
    turnNumber: 1,
    team: 'TEAM_1',
    drawerId: 'p1',
    drawerName: 'Ana',
    phase: 'DRAWING',
    durationSeconds: 60,
    remainingSeconds: 42,
    endsAtEpochMs: Date.now() + 42_000,
    outcome: null,
    revealedWord: null,
  },
  nextDrawer: {
    team: 'TEAM_2',
    playerId: 'p2',
    playerName: 'Sofía',
  },
};

describe('HostGamePage — QR en pantalla principal, Menú de inicio y avance automático', () => {
  it('muestra el código QR de reconexión en el tablero principal y permite ampliarlo', () => {
    render(
      <HostGamePage
        snapshot={sampleSnapshot}
        joinUrl="http://192.168.1.42:5173/join/K7PM"
        remainingSeconds={42}
        canvasRef={createRef<CanvasViewerHandle | null>()}
        busyAction={false}
        actionError={null}
        onStartDrawingBackup={vi.fn()}
        onSkipTurn={vi.fn()}
        onExitGame={vi.fn()}
      />
    );

    const qrDock = screen.getByTestId('board-qr-dock');
    expect(qrDock).toBeInTheDocument();
    expect(qrDock.querySelector('svg')).toBeTruthy();

    fireEvent.click(screen.getByTestId('board-qr-open-button'));
    expect(screen.getByRole('dialog', { name: /Código QR/i })).toBeInTheDocument();
    expect(screen.getByText('http://192.168.1.42:5173/join/K7PM')).toBeInTheDocument();
  });

  it('muestra el botón Menú de inicio y llama onExitGame tras confirmar', () => {
    const onExitGame = vi.fn();

    render(
      <HostGamePage
        snapshot={sampleSnapshot}
        joinUrl="http://192.168.1.42:5173/join/K7PM"
        remainingSeconds={42}
        canvasRef={createRef<CanvasViewerHandle | null>()}
        busyAction={false}
        actionError={null}
        onStartDrawingBackup={vi.fn()}
        onSkipTurn={vi.fn()}
        onExitGame={onExitGame}
      />
    );

    fireEvent.click(screen.getByTestId('board-home-button'));
    expect(
      screen.getByRole('dialog', { name: /Confirmar regreso al menú de inicio/i })
    ).toBeInTheDocument();
    expect(onExitGame).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('confirm-home-button'));
    expect(onExitGame).toHaveBeenCalledTimes(1);
  });

  it('en TURN_RESULT no muestra botón Siguiente Turno y muestra el indicador de avance automático', () => {
    const resultSnapshot: GameSnapshot = {
      ...sampleSnapshot,
      status: 'TURN_RESULT',
      activeTurn: {
        ...sampleSnapshot.activeTurn!,
        phase: 'TURN_RESULT',
        outcome: 'GUESSED',
        revealedWord: 'Pingüino',
        remainingSeconds: 18,
        endsAtEpochMs: Date.now() + 3500,
      },
    };

    render(
      <HostGamePage
        snapshot={resultSnapshot}
        joinUrl="http://192.168.1.42:5173/join/K7PM"
        remainingSeconds={0}
        canvasRef={createRef<CanvasViewerHandle | null>()}
        busyAction={false}
        actionError={null}
        onStartDrawingBackup={vi.fn()}
        onSkipTurn={vi.fn()}
        onExitGame={vi.fn()}
      />
    );

    expect(screen.getByTestId('revealed-word')).toHaveTextContent('Pingüino');
    expect(screen.getByTestId('auto-advance-indicator')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Siguiente Turno/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Ver Podio Final/i })).not.toBeInTheDocument();
  });
});
