import { createRef } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CanvasDrawerHandle } from '../components/CanvasDrawer';
import { DrawerView } from '../pages/mobile/DrawerView';

function renderDrawerView(overrides: Partial<Parameters<typeof DrawerView>[0]> = {}) {
  const onMarkGuessed = vi.fn();
  const ref = createRef<CanvasDrawerHandle>();
  const props: Parameters<typeof DrawerView>[0] = {
    secretWord: { turnId: 't1', word: 'Pingüino', category: 'Animales' },
    remainingSeconds: 22,
    endsAtEpochMs: Date.now() + 22_000,
    durationSeconds: 60,
    teamName: 'Equipo Sol',
    canvasRef: ref,
    onMarkGuessed,
    onStrokeStart: vi.fn(),
    onStrokePoints: vi.fn(),
    onStrokeEnd: vi.fn(),
    onUndo: vi.fn(),
    onClear: vi.fn(),
    ...overrides,
  };
  const result = render(<DrawerView {...props} />);
  return { ...result, onMarkGuessed, props };
}

describe('DrawerView — Regla estricta del botón "¡Adivinaron!" (CA-05 & CA-06)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('muestra la palabra secreta y habilita "¡Adivinaron! (+1 punto)" mientras remainingSeconds > 0', () => {
    const { onMarkGuessed } = renderDrawerView({ remainingSeconds: 22 });

    expect(screen.getByTestId('drawer-secret-word')).toHaveTextContent('Pingüino');
    expect(screen.getByText('Animales')).toBeInTheDocument();

    const guessBtn = screen.getByTestId('mark-guessed-button');
    expect(guessBtn).toBeEnabled();
    expect(guessBtn).toHaveTextContent('¡Adivinaron! (+1 punto)');

    fireEvent.click(guessBtn);
    expect(onMarkGuessed).toHaveBeenCalledTimes(1);
  });

  it('deshabilita inmediatamente el botón con "⏱ Tiempo terminado" cuando remainingSeconds es 0', () => {
    const { onMarkGuessed } = renderDrawerView({
      remainingSeconds: 0,
      endsAtEpochMs: Date.now() - 1000,
    });

    const guessBtn = screen.getByTestId('mark-guessed-button');
    expect(guessBtn).toBeDisabled();
    expect(guessBtn).toHaveTextContent('⏱ Tiempo terminado');

    fireEvent.click(guessBtn);
    expect(onMarkGuessed).not.toHaveBeenCalled();
  });

  it('bloquea automáticamente el botón al llegar la cuenta regresiva local a 0 sin esperar al servidor', () => {
    vi.useFakeTimers();
    const now = new Date('2026-01-01T12:00:00.000Z').getTime();
    vi.setSystemTime(now);

    const { onMarkGuessed } = renderDrawerView({
      remainingSeconds: 1,
      endsAtEpochMs: now + 900,
    });

    const guessBtn = screen.getByTestId('mark-guessed-button');
    expect(guessBtn).toBeEnabled();

    act(() => {
      vi.advanceTimersByTime(1100);
    });

    expect(guessBtn).toBeDisabled();
    expect(guessBtn).toHaveTextContent('⏱ Tiempo terminado');

    fireEvent.click(guessBtn);
    expect(onMarkGuessed).not.toHaveBeenCalled();
  });
});
