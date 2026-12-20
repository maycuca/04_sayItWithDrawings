import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Scoreboard } from '../components/Scoreboard';
import {
  CANVAS_LOGICAL_HEIGHT,
  CANVAS_LOGICAL_WIDTH,
  computeStrokePixelWidth,
  denormalizePoint,
  normalizePointerPosition,
} from '../utils/canvasRenderer';

describe('Scoreboard', () => {
  it('renderiza nombres de equipos, puntajes, ronda actual y resalta al equipo activo', () => {
    render(
      <Scoreboard
        team1Name="Equipo Sol"
        team2Name="Equipo Ola"
        team1Score={3}
        team2Score={2}
        currentRound={2}
        maxRounds={5}
        activeTeam="TEAM_1"
        remainingSeconds={8}
        durationSeconds={60}
        isTimerActive={true}
      />
    );

    expect(screen.getByTestId('score-team-1')).toHaveTextContent('3');
    expect(screen.getByTestId('score-team-2')).toHaveTextContent('2');
    expect(screen.getByTestId('round-indicator')).toHaveTextContent('Ronda 2 / 5');
    expect(screen.getByTestId('scoreboard-team-1')).toHaveTextContent('DIBUJANDO');
    expect(screen.getByTestId('scoreboard-team-2')).not.toHaveTextContent('DIBUJANDO');

    // Last 10s urgency animation active on timer
    expect(screen.getByTestId('timer-badge')).toHaveClass('animate-urgent-pulse');
  });
});

describe('canvasRenderer — Coordenadas normalizadas 4:3', () => {
  it('normaliza posiciones de puntero al rango [0..1] con clamping seguro', () => {
    const rect = { left: 100, top: 50, width: 400, height: 300 };

    expect(normalizePointerPosition(300, 200, rect)).toEqual({ x: 0.5, y: 0.5 });
    expect(normalizePointerPosition(100, 50, rect)).toEqual({ x: 0, y: 0 });
    expect(normalizePointerPosition(500, 350, rect)).toEqual({ x: 1, y: 1 });

    // Out-of-bounds clamping
    expect(normalizePointerPosition(20, -10, rect)).toEqual({ x: 0, y: 0 });
    expect(normalizePointerPosition(999, 999, rect)).toEqual({ x: 1, y: 1 });
  });

  it('denormaliza puntos al lienzo lógico 4:3 (1200x900) y escala grosores', () => {
    expect(
      denormalizePoint({ x: 0.25, y: 0.5 }, CANVAS_LOGICAL_WIDTH, CANVAS_LOGICAL_HEIGHT)
    ).toEqual({
      x: 300,
      y: 450,
    });

    expect(computeStrokePixelWidth(0.011, CANVAS_LOGICAL_WIDTH)).toBeCloseTo(13.2, 5);
  });
});
