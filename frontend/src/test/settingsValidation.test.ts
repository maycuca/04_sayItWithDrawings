import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  hasValidationErrors,
  validateSettings,
} from '../utils/settingsValidation';

describe('settingsValidation', () => {
  it('acepta la configuración por defecto sin errores', () => {
    const errors = validateSettings(DEFAULT_SETTINGS);
    expect(hasValidationErrors(errors)).toBe(false);
  });

  it('rechaza valores fuera de rango para duración, rondas, nombres y URL personalizada', () => {
    const errors = validateSettings({
      turnDurationSeconds: 200,
      maxRounds: 25,
      team1Name: ' ',
      team2Name: 'NombreDemasiadoLargoParaUnEquipoDeFiesta',
      soundEnabled: false,
      customBaseUrl: 'ftp://invalid.local',
    });

    expect(errors.turnDurationSeconds).toBeDefined();
    expect(errors.maxRounds).toBeDefined();
    expect(errors.team1Name).toBeDefined();
    expect(errors.team2Name).toBeDefined();
    expect(errors.customBaseUrl).toBeDefined();
    expect(hasValidationErrors(errors)).toBe(true);
  });
});
