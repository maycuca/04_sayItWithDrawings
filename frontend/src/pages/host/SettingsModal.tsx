import { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Clock,
  Minus,
  Plus,
  Settings,
  Trophy,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from 'lucide-react';
import type { AppSettings, NetworkInfo } from '../../types/game';
import {
  DURATION_PRESETS,
  MAX_ROUNDS,
  MAX_TURN_DURATION,
  MIN_ROUNDS,
  MIN_TURN_DURATION,
  hasValidationErrors,
  validateSettings,
  type SettingsValidationErrors,
} from '../../utils/settingsValidation';

interface SettingsModalProps {
  isOpen: boolean;
  initialSettings: AppSettings;
  networkInfo: NetworkInfo | null;
  onClose: () => void;
  onSave: (settings: AppSettings) => Promise<void>;
}

export function SettingsModal({
  isOpen,
  initialSettings,
  networkInfo,
  onClose,
  onSave,
}: SettingsModalProps) {
  const [draft, setDraft] = useState<AppSettings>(initialSettings);
  const [errors, setErrors] = useState<SettingsValidationErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setDraft(initialSettings);
      setErrors({});
      setServerError(null);
    }
  }, [isOpen, initialSettings]);

  if (!isOpen) return null;

  const updateDraft = (patch: Partial<AppSettings>) => {
    const next = { ...draft, ...patch };
    setDraft(next);
    setErrors(validateSettings(next));
    setServerError(null);
  };

  const adjustDuration = (delta: number) => {
    const nextVal = Math.min(
      MAX_TURN_DURATION,
      Math.max(MIN_TURN_DURATION, draft.turnDurationSeconds + delta)
    );
    updateDraft({ turnDurationSeconds: nextVal });
  };

  const adjustRounds = (delta: number) => {
    const nextVal = Math.min(MAX_ROUNDS, Math.max(MIN_ROUNDS, draft.maxRounds + delta));
    updateDraft({ maxRounds: nextVal });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned: AppSettings = {
      ...draft,
      team1Name: draft.team1Name.trim(),
      team2Name: draft.team2Name.trim(),
      customBaseUrl:
        draft.customBaseUrl && draft.customBaseUrl.trim().length > 0
          ? draft.customBaseUrl.trim()
          : null,
    };

    const validationErrors = validateSettings(cleaned);
    setErrors(validationErrors);
    if (hasValidationErrors(validationErrors)) {
      return;
    }

    setSaving(true);
    setServerError(null);
    try {
      await onSave(cleaned);
      onClose();
    } catch (err) {
      setServerError(
        err instanceof Error ? err.message : 'No se pudo guardar la configuración.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E1B4B]/50 p-4 backdrop-blur-xs"
    >
      <div className="sticker-card animate-pop-in flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden bg-[#FFF9EC]">
        {/* Header */}
        <div className="flex items-center justify-between border-b-[3px] border-[#1E1B4B] bg-[#FACC15] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Settings className="h-6 w-6 text-[#1E1B4B]" />
            <h2
              id="settings-modal-title"
              className="font-display text-2xl font-bold text-[#1E1B4B]"
            >
              Configuración de Partida
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar configuración"
            className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#1E1B4B] bg-white text-[#1E1B4B] hover:bg-[#FFF0D6]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-1 flex-col overflow-y-auto p-6">
          <div className="flex flex-col gap-5">
            {/* Turn Duration */}
            <div className="rounded-2xl border-2 border-[#1E1B4B]/15 bg-white p-4">
              <div className="mb-3 flex items-center justify-between">
                <label
                  htmlFor="turn-duration-input"
                  className="flex items-center gap-2 font-display text-lg font-bold text-[#1E1B4B]"
                >
                  <Clock className="h-5 w-5 text-[#FF5A5F]" />
                  <span>Tiempo por turno</span>
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => adjustDuration(-5)}
                    aria-label="Restar 5 segundos"
                    className="flex h-8 w-8 items-center justify-center rounded-lg border-2 border-[#1E1B4B] bg-[#FFF9EC] hover:bg-[#FFF0D6]"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <input
                    id="turn-duration-input"
                    type="number"
                    min={MIN_TURN_DURATION}
                    max={MAX_TURN_DURATION}
                    value={draft.turnDurationSeconds}
                    onChange={(e) =>
                      updateDraft({
                        turnDurationSeconds: Number.parseInt(e.target.value, 10) || 0,
                      })
                    }
                    className="w-20 rounded-xl border-2 border-[#1E1B4B] bg-[#FFF9EC] px-2 py-1 text-center font-display text-lg font-bold text-[#1E1B4B]"
                  />
                  <span className="text-sm font-extrabold text-[#1E1B4B]/70">seg</span>
                  <button
                    type="button"
                    onClick={() => adjustDuration(5)}
                    aria-label="Sumar 5 segundos"
                    className="flex h-8 w-8 items-center justify-center rounded-lg border-2 border-[#1E1B4B] bg-[#FFF9EC] hover:bg-[#FFF0D6]"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {DURATION_PRESETS.map((sec) => {
                  const selected = draft.turnDurationSeconds === sec;
                  return (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => updateDraft({ turnDurationSeconds: sec })}
                      className={`rounded-xl border-2 px-3.5 py-1.5 font-display text-sm font-bold transition-colors ${
                        selected
                          ? 'border-[#1E1B4B] bg-[#FF5A5F] text-white shadow-[0_3px_0_#1E1B4B]'
                          : 'border-[#1E1B4B]/20 bg-[#FFF9EC] text-[#1E1B4B] hover:border-[#1E1B4B]'
                      }`}
                    >
                      {sec}s
                    </button>
                  );
                })}
              </div>

              {errors.turnDurationSeconds && (
                <p role="alert" className="mt-2 text-sm font-bold text-[#EF4444]">
                  {errors.turnDurationSeconds}
                </p>
              )}
            </div>

            {/* Max Rounds */}
            <div className="rounded-2xl border-2 border-[#1E1B4B]/15 bg-white p-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <label
                    htmlFor="max-rounds-input"
                    className="flex items-center gap-2 font-display text-lg font-bold text-[#1E1B4B]"
                  >
                    <Trophy className="h-5 w-5 text-[#FF8A00]" />
                    <span>Máximo de rondas</span>
                  </label>
                  <p className="mt-0.5 text-xs font-bold text-[#1E1B4B]/65">
                    1 ronda = 1 turno del Equipo 1 + 1 turno del Equipo 2
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => adjustRounds(-1)}
                    aria-label="Restar 1 ronda"
                    className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[#1E1B4B] bg-[#FFF9EC] hover:bg-[#FFF0D6]"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <input
                    id="max-rounds-input"
                    type="number"
                    min={MIN_ROUNDS}
                    max={MAX_ROUNDS}
                    value={draft.maxRounds}
                    onChange={(e) =>
                      updateDraft({ maxRounds: Number.parseInt(e.target.value, 10) || 0 })
                    }
                    className="w-16 rounded-xl border-2 border-[#1E1B4B] bg-[#FFF9EC] px-2 py-1 text-center font-display text-xl font-bold text-[#1E1B4B]"
                  />
                  <button
                    type="button"
                    onClick={() => adjustRounds(1)}
                    aria-label="Sumar 1 ronda"
                    className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[#1E1B4B] bg-[#FFF9EC] hover:bg-[#FFF0D6]"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {errors.maxRounds && (
                <p role="alert" className="mt-2 text-sm font-bold text-[#EF4444]">
                  {errors.maxRounds}
                </p>
              )}
            </div>

            {/* Team Names */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border-2 border-[#FF8A00] bg-[#FFF0D6] p-3.5">
                <label
                  htmlFor="team1-name-input"
                  className="mb-1.5 block font-display text-sm font-bold text-[#B85800]"
                >
                  ☀️ Nombre Equipo 1
                </label>
                <input
                  id="team1-name-input"
                  type="text"
                  maxLength={24}
                  value={draft.team1Name}
                  onChange={(e) => updateDraft({ team1Name: e.target.value })}
                  className="w-full rounded-xl border-2 border-[#1E1B4B] bg-white px-3 py-2 font-bold text-[#1E1B4B] focus:outline-none focus:ring-2 focus:ring-[#FF8A00]"
                />
                {errors.team1Name && (
                  <p role="alert" className="mt-1.5 text-xs font-bold text-[#EF4444]">
                    {errors.team1Name}
                  </p>
                )}
              </div>

              <div className="rounded-2xl border-2 border-[#00B4D8] bg-[#DFF8FF] p-3.5">
                <label
                  htmlFor="team2-name-input"
                  className="mb-1.5 block font-display text-sm font-bold text-[#006B84]"
                >
                  🌊 Nombre Equipo 2
                </label>
                <input
                  id="team2-name-input"
                  type="text"
                  maxLength={24}
                  value={draft.team2Name}
                  onChange={(e) => updateDraft({ team2Name: e.target.value })}
                  className="w-full rounded-xl border-2 border-[#1E1B4B] bg-white px-3 py-2 font-bold text-[#1E1B4B] focus:outline-none focus:ring-2 focus:ring-[#00B4D8]"
                />
                {errors.team2Name && (
                  <p role="alert" className="mt-1.5 text-xs font-bold text-[#EF4444]">
                    {errors.team2Name}
                  </p>
                )}
              </div>
            </div>

            {/* Sound Effects Toggle */}
            <div className="flex items-center justify-between rounded-2xl border-2 border-[#1E1B4B]/15 bg-white p-4">
              <div className="flex items-center gap-3">
                {draft.soundEnabled ? (
                  <Volume2 className="h-6 w-6 text-[#22C55E]" />
                ) : (
                  <VolumeX className="h-6 w-6 text-slate-400" />
                )}
                <div>
                  <span className="block font-display text-base font-bold text-[#1E1B4B]">
                    Efectos de sonido festivos
                  </span>
                  <span className="text-xs font-semibold text-[#1E1B4B]/60">
                    Sonidos en la pantalla principal al entrar, acertar y ganar
                  </span>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={draft.soundEnabled}
                aria-label="Efectos de sonido"
                onClick={() => updateDraft({ soundEnabled: !draft.soundEnabled })}
                className={`relative h-8 w-14 rounded-full border-2 border-[#1E1B4B] transition-colors ${
                  draft.soundEnabled ? 'bg-[#22C55E]' : 'bg-slate-200'
                }`}
              >
                <span
                  className={`absolute top-0.5 left-0.5 h-6 w-6 rounded-full border-2 border-[#1E1B4B] bg-white transition-transform ${
                    draft.soundEnabled ? 'translate-x-6' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Advanced Accordion: Network / QR Base URL */}
            <div className="rounded-2xl border-2 border-[#1E1B4B]/15 bg-white">
              <button
                type="button"
                onClick={() => setShowAdvanced((prev) => !prev)}
                className="flex w-full items-center justify-between px-4 py-3 text-left font-display text-sm font-bold text-[#1E1B4B]"
              >
                <span className="flex items-center gap-2">
                  <Wifi className="h-4 w-4 text-[#00B4D8]" />
                  <span>Avanzado: Red / URL del código QR</span>
                </span>
                {showAdvanced ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </button>

              {showAdvanced && (
                <div className="border-t-2 border-[#1E1B4B]/10 px-4 py-3 text-sm">
                  <p className="mb-2 font-semibold text-[#1E1B4B]/70">
                    IP local detectada:{' '}
                    <span className="font-mono font-bold text-[#1E1B4B]">
                      {networkInfo?.suggestedJoinBaseUrl ?? window.location.origin}
                    </span>
                  </p>
                  <label
                    htmlFor="custom-base-url-input"
                    className="mb-1 block text-xs font-bold text-[#1E1B4B]/80"
                  >
                    URL base personalizada (opcional — deja vacío para auto-detectar)
                  </label>
                  <input
                    id="custom-base-url-input"
                    type="text"
                    placeholder={networkInfo?.suggestedJoinBaseUrl ?? 'http://192.168.1.42:5173'}
                    value={draft.customBaseUrl ?? ''}
                    onChange={(e) =>
                      updateDraft({
                        customBaseUrl: e.target.value.length > 0 ? e.target.value : null,
                      })
                    }
                    className="w-full rounded-xl border-2 border-[#1E1B4B]/30 bg-[#FFF9EC] px-3 py-2 font-mono text-sm font-bold text-[#1E1B4B] focus:border-[#1E1B4B] focus:outline-none"
                  />
                  {errors.customBaseUrl && (
                    <p role="alert" className="mt-1.5 text-xs font-bold text-[#EF4444]">
                      {errors.customBaseUrl}
                    </p>
                  )}
                </div>
              )}
            </div>

            {serverError && (
              <div
                role="alert"
                className="rounded-xl border-2 border-[#EF4444] bg-red-50 px-4 py-2.5 text-sm font-bold text-[#EF4444]"
              >
                {serverError}
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="mt-6 flex items-center justify-end gap-3 border-t-2 border-[#1E1B4B]/10 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="sticker-btn rounded-2xl bg-white px-5 py-2.5 font-display text-base font-bold text-[#1E1B4B]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving || hasValidationErrors(errors)}
              className="sticker-btn rounded-2xl bg-[#22C55E] px-6 py-2.5 font-display text-base font-bold text-white disabled:bg-slate-300"
            >
              {saving ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
