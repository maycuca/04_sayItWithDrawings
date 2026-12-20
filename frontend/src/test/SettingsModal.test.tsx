import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SettingsModal } from '../pages/host/SettingsModal';
import { DEFAULT_SETTINGS } from '../utils/settingsValidation';

describe('SettingsModal — Configuración persistente y validación (CA-01)', () => {
  it('permite cambiar tiempo a 45s y rondas a 3 y guarda los valores actualizados', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();

    render(
      <SettingsModal
        isOpen={true}
        initialSettings={DEFAULT_SETTINGS}
        networkInfo={{
          detectedIp: '192.168.1.42',
          suggestedJoinBaseUrl: 'http://192.168.1.42:5173',
        }}
        onClose={onClose}
        onSave={onSave}
      />
    );

    // Click preset 45s
    fireEvent.click(screen.getByRole('button', { name: '45s' }));

    // Set rounds to 3
    const roundsInput = screen.getByLabelText(/Máximo de rondas/i);
    fireEvent.change(roundsInput, { target: { value: '3' } });

    // Submit form
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledTimes(1);
    });

    expect(onSave).toHaveBeenCalledWith({
      ...DEFAULT_SETTINGS,
      turnDurationSeconds: 45,
      maxRounds: 3,
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('muestra errores de validación y bloquea Guardar cuando el tiempo o nombre de equipo son inválidos', () => {
    const onSave = vi.fn().mockResolvedValue(undefined);

    render(
      <SettingsModal
        isOpen={true}
        initialSettings={DEFAULT_SETTINGS}
        networkInfo={null}
        onClose={vi.fn()}
        onSave={onSave}
      />
    );

    const durationInput = screen.getByLabelText(/Tiempo por turno/i);
    fireEvent.change(durationInput, { target: { value: '10' } });

    const team1Input = screen.getByLabelText(/Nombre Equipo 1/i);
    fireEvent.change(team1Input, { target: { value: 'A' } });

    expect(screen.getByText(/entre 15 y 180 segundos/i)).toBeInTheDocument();
    expect(screen.getByText(/entre 2 y 24 caracteres/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Guardar' })).toBeDisabled();
    expect(onSave).not.toHaveBeenCalled();
  });
});
