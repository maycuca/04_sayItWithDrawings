import { useEffect, useState, type RefObject } from 'react';
import {
  Clock,
  Home,
  Maximize2,
  Palette,
  Play,
  QrCode,
  SkipForward,
  Smartphone,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { CanvasViewer, type CanvasViewerHandle } from '../../components/CanvasViewer';
import { ConfettiBurst } from '../../components/ConfettiBurst';
import { Scoreboard } from '../../components/Scoreboard';
import type { GameSnapshot, Team } from '../../types/game';

interface HostGamePageProps {
  snapshot: GameSnapshot;
  joinUrl: string;
  remainingSeconds: number;
  canvasRef: RefObject<CanvasViewerHandle | null>;
  busyAction: boolean;
  actionError: string | null;
  onStartDrawingBackup: () => void;
  onSkipTurn: () => void;
  onExitGame: () => void;
}

function getTeamName(snapshot: GameSnapshot, team: Team): string {
  return team === 'TEAM_1' ? snapshot.settings.team1Name : snapshot.settings.team2Name;
}

const DEFAULT_AUTO_ADVANCE_MS = 3500;

export function HostGamePage({
  snapshot,
  joinUrl,
  remainingSeconds,
  canvasRef,
  busyAction,
  actionError,
  onStartDrawingBackup,
  onSkipTurn,
  onExitGame,
}: HostGamePageProps) {
  const [qrZoomOpen, setQrZoomOpen] = useState(false);
  const [confirmHomeOpen, setConfirmHomeOpen] = useState(false);
  const [autoAdvanceProgress, setAutoAdvanceProgress] = useState(100);

  const turn = snapshot.activeTurn;
  const activeTeam = turn?.team ?? null;
  const phase = turn?.phase ?? (snapshot.status === 'DRAWING' ? 'DRAWING' : 'TURN_READY');
  const activeTeamName = activeTeam ? getTeamName(snapshot, activeTeam) : '';
  const isSol = activeTeam === 'TEAM_1';

  const isFinalTurn =
    turn !== null &&
    turn.team === 'TEAM_2' &&
    snapshot.currentRound >= snapshot.settings.maxRounds;

  // Smooth auto-advance countdown bar during TURN_RESULT
  useEffect(() => {
    if (phase !== 'TURN_RESULT' || !turn) {
      setAutoAdvanceProgress(100);
      return;
    }

    const now = Date.now();
    const targetEnd =
      turn.endsAtEpochMs && turn.endsAtEpochMs > now && turn.endsAtEpochMs - now < 15_000
        ? turn.endsAtEpochMs
        : now + DEFAULT_AUTO_ADVANCE_MS;
    const totalMs = Math.max(500, targetEnd - now);

    const updateProgress = () => {
      const left = Math.max(0, targetEnd - Date.now());
      setAutoAdvanceProgress(Math.round((left / totalMs) * 100));
    };

    updateProgress();
    const interval = window.setInterval(updateProgress, 60);
    return () => window.clearInterval(interval);
  }, [phase, turn?.turnId, turn?.endsAtEpochMs]);

  return (
    <div className="flex h-dvh max-h-dvh w-full flex-col overflow-hidden">
      {/* Top ~15%: Scoreboard */}
      <div className="shrink-0">
        <Scoreboard
          team1Name={snapshot.settings.team1Name}
          team2Name={snapshot.settings.team2Name}
          team1Score={snapshot.scores.TEAM_1}
          team2Score={snapshot.scores.TEAM_2}
          currentRound={snapshot.currentRound}
          maxRounds={snapshot.settings.maxRounds}
          activeTeam={activeTeam}
          remainingSeconds={
            phase === 'DRAWING'
              ? remainingSeconds
              : phase === 'TURN_READY'
                ? (turn?.durationSeconds ?? snapshot.settings.turnDurationSeconds)
                : (turn?.remainingSeconds ?? 0)
          }
          durationSeconds={turn?.durationSeconds ?? snapshot.settings.turnDurationSeconds}
          isTimerActive={phase === 'DRAWING'}
        />
      </div>

      {/* Center ~75%: 4:3 Studio Easel Canvas + Always-Visible Reconnect QR Dock */}
      <main className="relative flex min-h-0 flex-1 items-center justify-center gap-4 px-4 py-2 lg:px-8">
        <div className="flex min-h-0 flex-1 items-center justify-center">
          <div
            className="relative w-full"
            style={{ maxWidth: 'min(100%, calc((100dvh - 235px) * 4 / 3))' }}
          >
            <CanvasViewer ref={canvasRef} activeTeam={activeTeam} />

            {/* TURN_READY Overlay */}
            {phase === 'TURN_READY' && turn && (
              <div
                data-testid="host-turn-ready-overlay"
                className="absolute inset-0 z-20 flex items-center justify-center rounded-3xl bg-[#FAF4E8]/90 p-6 backdrop-blur-xs"
              >
                <div className="sticker-card animate-pop-in flex max-w-lg flex-col items-center gap-4 p-8 text-center">
                  <span
                    className={`rounded-full border-2 border-[#1E1B4B] px-5 py-1.5 font-display text-lg font-bold text-white shadow-[0_3px_0_#1E1B4B] ${
                      isSol ? 'bg-[#FF8A00]' : 'bg-[#00B4D8]'
                    }`}
                  >
                    {isSol ? '☀️' : '🌊'} ¡Turno de {activeTeamName}!
                  </span>

                  <h2 className="font-display text-4xl font-bold text-[#1E1B4B] lg:text-5xl">
                    ¡Al caballete, <span className="text-[#FF5A5F]">{turn.drawerName}</span>!
                  </h2>

                  <div className="inline-flex items-center gap-2 rounded-2xl border-2 border-[#1E1B4B]/20 bg-[#FAF4E8] px-5 py-3 text-lg font-extrabold text-[#1E1B4B]">
                    <Smartphone className="h-6 w-6 animate-wiggle text-[#FF5A5F]" />
                    <span>Mira tu celular para ver la palabra y pintar</span>
                  </div>

                  <button
                    type="button"
                    onClick={onStartDrawingBackup}
                    className="mt-2 inline-flex items-center gap-1.5 rounded-xl border-2 border-[#1E1B4B]/25 bg-white px-4 py-1.5 text-xs font-extrabold text-[#1E1B4B]/70 hover:border-[#1E1B4B] hover:text-[#1E1B4B]"
                  >
                    <Play className="h-3.5 w-3.5" />
                    <span>Iniciar reloj desde pantalla principal</span>
                  </button>
                </div>
              </div>
            )}

            {/* TURN_RESULT Overlay — Auto-advances cleanly without manual Next Turn button */}
            {phase === 'TURN_RESULT' && turn && (
              <div
                data-testid="host-turn-result-overlay"
                className="absolute inset-0 z-20 flex items-center justify-center rounded-3xl bg-[#1E1B4B]/55 p-6 backdrop-blur-xs"
              >
                {turn.outcome === 'GUESSED' && (
                  <ConfettiBurst trigger={turn.turnId} variant="turn" />
                )}

                <div className="sticker-card animate-pop-in flex w-full max-w-xl flex-col items-center gap-5 bg-[#FAF4E8] p-8 text-center">
                  {turn.outcome === 'GUESSED' ? (
                    <>
                      <div className="flex h-16 w-16 items-center justify-center rounded-2xl border-[3px] border-[#1E1B4B] bg-[#22C55E] text-white shadow-[0_4px_0_#1E1B4B]">
                        <Sparkles className="h-9 w-9" />
                      </div>
                      <h2 className="font-display text-4xl font-bold text-[#15803D] lg:text-5xl">
                        ¡PUNTO PARA {activeTeamName.toUpperCase()}!
                      </h2>
                      <span className="rounded-full border-2 border-[#1E1B4B] bg-[#22C55E] px-4 py-1 font-display text-lg font-bold text-white">
                        +1 punto
                      </span>
                    </>
                  ) : turn.outcome === 'TIMEOUT' ? (
                    <>
                      <div className="flex h-16 w-16 items-center justify-center rounded-2xl border-[3px] border-[#1E1B4B] bg-[#EF4444] text-white shadow-[0_4px_0_#1E1B4B]">
                        <Clock className="h-9 w-9" />
                      </div>
                      <h2 className="font-display text-4xl font-bold text-[#EF4444] lg:text-5xl">
                        ¡SE ACABÓ EL TIEMPO!
                      </h2>
                      <span className="rounded-full border-2 border-[#1E1B4B] bg-slate-200 px-4 py-1 font-display text-base font-bold text-[#1E1B4B]">
                        0 puntos
                      </span>
                    </>
                  ) : (
                    <>
                      <div className="flex h-16 w-16 items-center justify-center rounded-2xl border-[3px] border-[#1E1B4B] bg-amber-400 text-[#1E1B4B] shadow-[0_4px_0_#1E1B4B]">
                        <SkipForward className="h-9 w-9" />
                      </div>
                      <h2 className="font-display text-4xl font-bold text-[#1E1B4B]">
                        TURNO SALTADO
                      </h2>
                      <span className="rounded-full border-2 border-[#1E1B4B] bg-slate-200 px-4 py-1 font-display text-base font-bold text-[#1E1B4B]">
                        0 puntos
                      </span>
                    </>
                  )}

                  {/* Revealed Secret Word */}
                  {turn.revealedWord && (
                    <div className="w-full rounded-2xl border-[3px] border-[#1E1B4B] bg-white px-6 py-4 shadow-[0_4px_0_#1E1B4B]">
                      <p className="text-xs font-extrabold uppercase tracking-widest text-[#8B4F20]">
                        La obra secreta era
                      </p>
                      <p
                        data-testid="revealed-word"
                        className="mt-1 font-display text-4xl font-bold text-[#1E1B4B]"
                      >
                        {turn.revealedWord}
                      </p>
                    </div>
                  )}

                  {/* Automatic Transition Progress Bar (No Manual Next Turn Button) */}
                  <div
                    data-testid="auto-advance-indicator"
                    className="flex w-full flex-col items-center gap-2 pt-1"
                  >
                    <p className="inline-flex items-center gap-2 font-display text-lg font-bold text-[#1E1B4B]">
                      {isFinalTurn ? (
                        <>
                          <Trophy className="h-5 w-5 text-[#FF8A00]" />
                          <span>Preparando el podio final...</span>
                        </>
                      ) : (
                        <>
                          <Palette className="h-5 w-5 text-[#FF5A5F]" />
                          <span>
                            Activando siguiente turno
                            {snapshot.nextDrawer
                              ? ` (${snapshot.nextDrawer.playerName})`
                              : ''}
                            ...
                          </span>
                        </>
                      )}
                    </p>
                    <div className="h-3 w-full max-w-xs overflow-hidden rounded-full border-2 border-[#1E1B4B] bg-white">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#FF8A00] via-[#FF5A5F] to-[#00B4D8] transition-all duration-75"
                        style={{ width: `${autoAdvanceProgress}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Always-Visible Compact QR Dock on Main Board (Desktop / TV) */}
        <aside
          data-testid="board-qr-dock"
          className="hidden w-40 shrink-0 flex-col items-center gap-2 lg:flex"
        >
          <button
            type="button"
            onClick={() => setQrZoomOpen(true)}
            title="Haz clic para ampliar el código QR"
            className="sticker-card-sm group flex w-full flex-col items-center gap-2 bg-white p-3 text-center transition-transform hover:-translate-y-0.5"
          >
            <div className="flex w-full items-center justify-between text-[11px] font-extrabold text-[#1E1B4B]/70">
              <span className="inline-flex items-center gap-1">
                <QrCode className="h-3.5 w-3.5 text-[#FF5A5F]" />
                <span>Unirse</span>
              </span>
              <Maximize2 className="h-3.5 w-3.5 text-[#1E1B4B]/50 group-hover:text-[#FF5A5F]" />
            </div>

            <div className="rounded-xl border-2 border-[#1E1B4B] bg-white p-1.5">
              <QRCodeSVG
                value={joinUrl}
                size={112}
                bgColor="#FFFFFF"
                fgColor="#1E1B4B"
                level="M"
              />
            </div>

            <span className="rounded-full border-2 border-[#1E1B4B] bg-[#FACC15] px-2.5 py-0.5 font-display text-xs font-bold tracking-wider text-[#1E1B4B]">
              {snapshot.roomCode}
            </span>
            <p className="text-[11px] font-bold leading-tight text-[#1E1B4B]/65">
              ¿Te saliste? Escanea para volver
            </p>
          </button>
        </aside>
      </main>

      {/* Bottom ~10%: Turn info + Mobile QR trigger + Host controls */}
      <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-t-2 border-[#1E1B4B]/10 bg-white/85 px-4 py-2 backdrop-blur-xs lg:px-8">
        <div className="flex flex-wrap items-center gap-3 text-sm font-extrabold text-[#1E1B4B] lg:text-base">
          {turn && (
            <span className="inline-flex items-center gap-2">
              <Palette
                className={`h-5 w-5 ${isSol ? 'text-[#FF8A00]' : 'text-[#00B4D8]'}`}
              />
              <span>
                Pinta:{' '}
                <strong className="font-display text-lg text-[#1E1B4B]">
                  {turn.drawerName}
                </strong>{' '}
                <span className={isSol ? 'text-[#B85800]' : 'text-[#006B84]'}>
                  ({activeTeamName})
                </span>
              </span>
            </span>
          )}

          {snapshot.nextDrawer && (
            <>
              <span className="text-[#1E1B4B]/30">·</span>
              <span className="text-[#1E1B4B]/75">
                Siguiente:{' '}
                <strong className="text-[#1E1B4B]">{snapshot.nextDrawer.playerName}</strong> (
                {getTeamName(snapshot, snapshot.nextDrawer.team)})
              </span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {actionError && (
            <span role="alert" className="mr-1 text-xs font-extrabold text-[#EF4444]">
              {actionError}
            </span>
          )}

          {/* Compact QR Trigger for smaller screens (< lg) */}
          <button
            type="button"
            data-testid="board-qr-open-button"
            onClick={() => setQrZoomOpen(true)}
            className="brush-outline-sm inline-flex items-center gap-1.5 border-2 bg-[#FAF4E8] px-3 py-1.5 text-xs font-extrabold text-[#1E1B4B] hover:bg-[#FFF0D6] lg:hidden"
          >
            <QrCode className="h-4 w-4 text-[#FF5A5F]" />
            <span>QR ({snapshot.roomCode})</span>
          </button>

          {(phase === 'TURN_READY' || phase === 'DRAWING') && (
            <button
              type="button"
              disabled={busyAction}
              onClick={onSkipTurn}
              className="brush-outline-sm inline-flex items-center gap-1.5 border-2 bg-white px-3.5 py-1.5 text-xs font-extrabold text-[#1E1B4B] hover:bg-[#FFF0D6] disabled:opacity-50"
            >
              <SkipForward className="h-4 w-4 text-[#FF8A00]" />
              <span>Saltar turno</span>
            </button>
          )}

          <button
            type="button"
            data-testid="board-home-button"
            onClick={() => setConfirmHomeOpen(true)}
            className="brush-outline-sm inline-flex items-center gap-1.5 border-2 bg-[#FAF4E8] px-3.5 py-1.5 text-xs font-extrabold text-[#1E1B4B] shadow-[0_2px_0_#1E1B4B] transition-transform hover:-translate-y-0.5 hover:bg-[#FFF0D6]"
          >
            <Home className="h-4 w-4 text-[#FF5A5F]" />
            <span>Menú de inicio</span>
          </button>
        </div>
      </footer>

      {/* Enlarged QR Modal */}
      {qrZoomOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Código QR para unirse o reconectar"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E1B4B]/60 p-4 backdrop-blur-xs"
          onClick={() => setQrZoomOpen(false)}
        >
          <div
            className="sticker-card animate-pop-in relative flex w-full max-w-sm flex-col items-center gap-4 bg-[#FAF4E8] p-6 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              aria-label="Cerrar código QR"
              onClick={() => setQrZoomOpen(false)}
              className="absolute top-3 right-3 rounded-xl border-2 border-[#1E1B4B] bg-white p-1.5 text-[#1E1B4B] hover:bg-red-50"
            >
              <X className="h-4 w-4" />
            </button>

            <h2 className="font-display text-2xl font-bold text-[#1E1B4B]">
              ¡Escanea para entrar o reconectar!
            </h2>

            <div className="rounded-3xl border-[3px] border-[#1E1B4B] bg-white p-4 shadow-[0_4px_0_#1E1B4B]">
              <QRCodeSVG
                value={joinUrl}
                size={220}
                bgColor="#FFFFFF"
                fgColor="#1E1B4B"
                level="M"
              />
            </div>

            <div className="rounded-2xl border-2 border-[#1E1B4B] bg-[#FACC15] px-5 py-1.5 font-display text-2xl font-bold tracking-widest text-[#1E1B4B]">
              {snapshot.roomCode}
            </div>

            <p className="break-all text-xs font-bold text-[#1E1B4B]/70">{joinUrl}</p>
            <p className="text-xs font-bold text-[#1E1B4B]/65">
              Si te saliste por error, al volver a escanear podrás retomar tu sesión activa.
            </p>
          </div>
        </div>
      )}

      {/* Return to Main Menu Confirmation Modal */}
      {confirmHomeOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirmar regreso al menú de inicio"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E1B4B]/60 p-4 backdrop-blur-xs"
          onClick={() => setConfirmHomeOpen(false)}
        >
          <div
            className="sticker-card animate-pop-in flex w-full max-w-md flex-col items-center gap-4 bg-[#FAF4E8] p-6 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl border-[3px] border-[#1E1B4B] bg-[#FF5A5F] text-white shadow-[0_4px_0_#1E1B4B]">
              <Home className="h-7 w-7" />
            </div>

            <h2 className="font-display text-2xl font-bold text-[#1E1B4B]">
              ¿Regresar al menú de inicio?
            </h2>
            <p className="text-sm font-bold text-[#1E1B4B]/75">
              Saldrás de la partida actual en esta pantalla principal para volver al inicio y configuración.
            </p>

            <div className="mt-1 flex w-full gap-3">
              <button
                type="button"
                onClick={() => setConfirmHomeOpen(false)}
                className="sticker-btn flex-1 rounded-2xl bg-white px-4 py-3 font-display text-base font-bold text-[#1E1B4B]"
              >
                Seguir jugando
              </button>
              <button
                type="button"
                data-testid="confirm-home-button"
                onClick={() => {
                  setConfirmHomeOpen(false);
                  onExitGame();
                }}
                className="sticker-btn flex-1 rounded-2xl bg-[#FF5A5F] px-4 py-3 font-display text-base font-bold text-white"
              >
                Sí, volver al inicio
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
