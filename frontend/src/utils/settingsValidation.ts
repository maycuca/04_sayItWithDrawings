import type { AppSettings } from '../types/game';

export const DEFAULT_SETTINGS: AppSettings = {
  turnDurationSeconds: 60,
  maxRounds: 5,
  team1Name: 'Equipo Sol',
  team2Name: 'Equipo Ola',
  soundEnabled: true,
  customBaseUrl: null,
};

export const DURATION_PRESETS = [30, 45, 60, 90, 120] as const;
export const MIN_TURN_DURATION = 15;
export const MAX_TURN_DURATION = 180;
export const MIN_ROUNDS = 1;
export const MAX_ROUNDS = 20;
export const MIN_TEAM_NAME_LEN = 2;
export const MAX_TEAM_NAME_LEN = 24;

export interface SettingsValidationErrors {
  turnDurationSeconds?: string;
  maxRounds?: string;
  team1Name?: string;
  team2Name?: string;
  customBaseUrl?: string;
}

export function validateSettings(settings: AppSettings): SettingsValidationErrors {
  const errors: SettingsValidationErrors = {};

  if (
    !Number.isInteger(settings.turnDurationSeconds) ||
    settings.turnDurationSeconds < MIN_TURN_DURATION ||
    settings.turnDurationSeconds > MAX_TURN_DURATION
  ) {
    errors.turnDurationSeconds = `El tiempo debe estar entre ${MIN_TURN_DURATION} y ${MAX_TURN_DURATION} segundos.`;
  }

  if (
    !Number.isInteger(settings.maxRounds) ||
    settings.maxRounds < MIN_ROUNDS ||
    settings.maxRounds > MAX_ROUNDS
  ) {
    errors.maxRounds = `Las rondas deben estar entre ${MIN_ROUNDS} y ${MAX_ROUNDS}.`;
  }

  const t1 = settings.team1Name.trim();
  if (t1.length < MIN_TEAM_NAME_LEN || t1.length > MAX_TEAM_NAME_LEN) {
    errors.team1Name = `El nombre debe tener entre ${MIN_TEAM_NAME_LEN} y ${MAX_TEAM_NAME_LEN} caracteres.`;
  }

  const t2 = settings.team2Name.trim();
  if (t2.length < MIN_TEAM_NAME_LEN || t2.length > MAX_TEAM_NAME_LEN) {
    errors.team2Name = `El nombre debe tener entre ${MIN_TEAM_NAME_LEN} y ${MAX_TEAM_NAME_LEN} caracteres.`;
  }

  if (settings.customBaseUrl && settings.customBaseUrl.trim().length > 0) {
    const trimmed = settings.customBaseUrl.trim();
    if (!/^https?:\/\/.+/i.test(trimmed)) {
      errors.customBaseUrl = 'La URL debe empezar con http:// o https://';
    }
  }

  return errors;
}

export function hasValidationErrors(errors: SettingsValidationErrors): boolean {
  return Object.keys(errors).length > 0;
}
