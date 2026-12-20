import { useEffect, useState, type RefObject } from 'react';
import { CheckCircle2, Clock } from 'lucide-react';
import { CanvasDrawer, type CanvasDrawerHandle } from '../../components/CanvasDrawer';
import { TimerBadge } from '../../components/TimerBadge';
import type {
  DrawerSecretWordPayload,
  StrokeEndPayload,
  StrokePointsPayload,
  StrokeStartPayload,
} from '../../types/game';

interface DrawerViewProps {
  secretWord: DrawerSecretWordPayload | null;
  remainingSeconds: number;
  endsAtEpochMs: number | null;
  durationSeconds: number;
  teamName: string;
  canvasRef: RefObject<CanvasDrawerHandle | null>;
  submittingGuess?: boolean;
  errorMessage?: string | null;
  onMarkGuessed: () => void;
  onStrokeStart: (payload: StrokeStartPayload) => void;
  onStrokePoints: (payload: StrokePointsPayload) => void;
  onStrokeEnd: (payload: StrokeEndPayload) => void;
  onUndo: () => void;
  onClear: () => void;
}

export function DrawerView({
  secretWord,
  remainingSeconds,
  endsAtEpochMs,
  durationSeconds,
  teamName,
  canvasRef,
  submittingGuess = false,
  errorMessage = null,
  onMarkGuessed,
  onStrokeStart,
  onStrokePoints,
  onStrokeEnd,
  onUndo,
  onClear,
}: DrawerViewProps) {
  const [effectiveRemaining, setEffectiveRemaining] = useState<number>(
    Math.max(0, remainingSeconds)
  );

  // Sync local smooth countdown with authoritative server remainingSeconds / endsAtEpochMs
  useEffect(() => {
    if (remainingSeconds <= 0) {
      setEffectiveRemaining(0);
      return;
    }

    const now = Date.now();
    const estimatedDeadline = now + remainingSeconds * 1000;
    const deadlineMs =
      endsAtEpochMs !== null && Math.abs(endsAtEpochMs - estimatedDeadline) < 5000
        ? endsAtEpochMs
        : estimatedDeadline;

    const computeRemaining = () => {
      const msLeft = deadlineMs - Date.now();
      return msLeft <= 0 ? 0 : Math.ceil(msLeft / 1000);
    };

    setEffectiveRemaining(computeRemaining());

    const interval = window.setInterval(() => {
      const next = computeRemaining();
      setEffectiveRemaining(next);
      if (next <= 0) {
        window.clearInterval(interval);
      }
    }, 100);

    return () => window.clearInterval(interval);
  }, [remainingSeconds, endsAtEpochMs]);

  // STRICT BUSINESS RULE (RN-03 / CA-05 / CA-06):
  // The "¡Adivinaron!" button MUST ONLY be enabled while remaining time > 0.
  const hasTimeLeft = remainingSeconds > 0 && effectiveRemaining > 0;
  const isGuessButtonDisabled = !hasTimeLeft || submittingGuess;

  return (
    <div
      data-testid="drawer-viewport"
      className="mx-auto flex h-full max-h-dvh w-full max-w-lg flex-1 flex-col justify-between gap-1.5 overflow-hidden px-2.5 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
    >
      {/* Compact Painter Reference Note Header: Secret Word + Synced Countdown Timer */}
      <header className="sticker-card-sm flex shrink-0 items-center justify-between gap-2 bg-[#FFFDF7] px-3 py-1.5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-[10px] font-extrabold uppercase tracking-wider text-[#8B4F20]">
              🎨 Pinta ({teamName})
            </span>
            {secretWord?.category && (
              <span className="shrink-0 rounded-full border border-[#FF8A00]/40 bg-[#FFF0D6] px-2 py-0.5 text-[10px] font-extrabold text-[#B85800]">
                {secretWord.category}
              </span>
            )}
          </div>
          <p
            data-testid="drawer-secret-word"
            className="truncate font-display text-xl font-bold leading-tight text-[#1E1B4B] sm:text-2xl"
          >
            {secretWord?.word ?? 'Cargando palabra...'}
          </p>
        </div>

        <TimerBadge
          remainingSeconds={effectiveRemaining}
          totalSeconds={durationSeconds}
          isActive={true}
          size="sm"
        />
      </header>

      {/* Auto-Fitted Touch-First 4:3 Drawing Canvas + Compact Tools (fits remaining height without scroll) */}
      <div className="flex min-h-0 flex-1 flex-col">
        <CanvasDrawer
          ref={canvasRef}
          disabled={!hasTimeLeft}
          onStrokeStart={onStrokeStart}
          onStrokePoints={onStrokePoints}
          onStrokeEnd={onStrokeEnd}
          onUndo={onUndo}
          onClear={onClear}
        />
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="shrink-0 rounded-xl border-2 border-[#EF4444] bg-red-50 px-2.5 py-1 text-center text-[11px] font-bold text-[#EF4444]"
        >
          {errorMessage}
        </div>
      )}

      {/* Primary Action Button: Always Visible Above The Fold & Strictly Timer-Gated */}
      <div className="mt-3 shrink-0 pt-1">
        <button
          type="button"
          data-testid="mark-guessed-button"
          disabled={isGuessButtonDisabled}
          onClick={() => {
            if (!hasTimeLeft || submittingGuess) return;
            onMarkGuessed();
          }}
          className={`sticker-btn flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 font-display text-lg font-bold transition-all sm:py-3.5 sm:text-xl ${
            hasTimeLeft
              ? 'bg-[#22C55E] text-white shadow-[0_4px_0_#1E1B4B] hover:bg-[#16A34A]'
              : 'pointer-events-none cursor-not-allowed border-[#94A3B8] bg-[#CBD5E1] text-slate-600 shadow-[0_2px_0_#94A3B8]'
          }`}
        >
          {hasTimeLeft ? (
            <>
              <CheckCircle2 className="h-5 w-5 shrink-0 sm:h-6 sm:w-6" />
              <span>
                {submittingGuess ? 'Registrando punto...' : '🎉 ¡Adivinaron! (+1 punto)'}
              </span>
            </>
          ) : (
            <>
              <Clock className="h-5 w-5 shrink-0 sm:h-6 sm:w-6" />
              <span>⏱ Tiempo terminado</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
