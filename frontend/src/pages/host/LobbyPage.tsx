import { ArrowLeft, Play, Sparkles, Wifi, WifiOff } from 'lucide-react';
import type { WsConnectionStatus } from '../../api/useGameWebSocket';
import { BrandLogo } from '../../components/BrandLogo';
import { QrCard } from '../../components/QrCard';
import { TeamRosterCard } from '../../components/TeamRosterCard';
import type { GameSnapshot, PlayerInfo } from '../../types/game';

interface LobbyPageProps {
  snapshot: GameSnapshot;
  joinUrl: string;
  wsStatus: WsConnectionStatus;
  starting: boolean;
  actionError: string | null;
  onStartGame: () => void;
  onKickPlayer: (player: PlayerInfo) => void;
  onBackHome: () => void;
}

export function LobbyPage({
  snapshot,
  joinUrl,
  wsStatus,
  starting,
  actionError,
  onStartGame,
  onKickPlayer,
  onBackHome,
}: LobbyPageProps) {
  const team1Players = snapshot.teams.TEAM_1;
  const team2Players = snapshot.teams.TEAM_2;
  const canStart = team1Players.length >= 1 && team2Players.length >= 1;
  const isIdealCount = team1Players.length >= 2 && team2Players.length >= 2;

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-5 px-4 py-5 lg:px-8">
      {/* Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackHome}
            className="sticker-btn inline-flex items-center gap-1.5 rounded-2xl bg-white px-4 py-2 font-display text-sm font-bold text-[#1E1B4B] hover:bg-[#FFF0D6]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Inicio / Configuración</span>
          </button>
          <BrandLogo size="md" />
        </div>

        <div className="flex items-center gap-3">
          <div className="rounded-full border-2 border-[#1E1B4B] bg-white px-4 py-1.5 text-sm font-extrabold text-[#1E1B4B]">
            ⏱ {snapshot.settings.turnDurationSeconds}s · 🏆 {snapshot.settings.maxRounds}{' '}
            {snapshot.settings.maxRounds === 1 ? 'ronda' : 'rondas'}
          </div>

          <div
            className={`inline-flex items-center gap-1.5 rounded-full border-2 border-[#1E1B4B] px-3 py-1.5 text-xs font-extrabold ${
              wsStatus === 'connected'
                ? 'bg-[#22C55E]/15 text-[#15803D]'
                : 'bg-amber-100 text-amber-800'
            }`}
          >
            {wsStatus === 'connected' ? (
              <Wifi className="h-3.5 w-3.5" />
            ) : (
              <WifiOff className="h-3.5 w-3.5" />
            )}
            <span>{wsStatus === 'connected' ? 'En vivo' : 'Reconectando...'}</span>
          </div>
        </div>
      </header>

      {/* 3-Column Lobby Layout */}
      <main className="grid flex-1 grid-cols-1 items-stretch gap-6 lg:grid-cols-[1fr_360px_1fr]">
        {/* Left: Equipo 1 */}
        <TeamRosterCard
          team="TEAM_1"
          teamName={snapshot.settings.team1Name}
          players={team1Players}
          onKickPlayer={onKickPlayer}
        />

        {/* Center: Single QR + Start Button */}
        <div className="flex flex-col justify-between gap-4">
          <QrCard roomCode={snapshot.roomCode} joinUrl={joinUrl} />

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              data-testid="start-game-button"
              disabled={!canStart || starting}
              onClick={onStartGame}
              className={`sticker-btn flex w-full items-center justify-center gap-2.5 rounded-3xl px-6 py-4 font-display text-2xl font-bold text-white ${
                canStart
                  ? 'bg-gradient-to-r from-[#22C55E] to-[#16A34A]'
                  : 'cursor-not-allowed bg-slate-300 text-slate-500'
              }`}
            >
              <Play className="h-7 w-7 fill-current" />
              <span>{starting ? 'Iniciando...' : '¡Iniciar Partida!'}</span>
            </button>

            {!canStart ? (
              <p
                data-testid="min-players-hint"
                className="rounded-2xl border-2 border-dashed border-[#FF8A00] bg-[#FFF0D6] px-4 py-2.5 text-center text-sm font-bold text-[#B85800]"
              >
                Se necesita al menos <strong>1 jugador en cada equipo</strong> para comenzar.
              </p>
            ) : !isIdealCount ? (
              <p className="inline-flex items-center justify-center gap-1.5 rounded-2xl border-2 border-[#00B4D8]/40 bg-[#DFF8FF]/70 px-3 py-2 text-center text-xs font-bold text-[#006B84]">
                <Sparkles className="h-4 w-4 shrink-0" />
                <span>¡Listos! Tip: lo más divertido es tener 2+ por equipo.</span>
              </p>
            ) : (
              <p className="inline-flex items-center justify-center gap-1.5 rounded-2xl border-2 border-[#22C55E]/40 bg-emerald-50 px-3 py-2 text-center text-xs font-bold text-emerald-800">
                <Sparkles className="h-4 w-4 shrink-0" />
                <span>¡Equipos listos! Presiona Iniciar Partida cuando todos estén dentro.</span>
              </p>
            )}

            {actionError && (
              <p
                role="alert"
                className="rounded-xl border-2 border-[#EF4444] bg-red-50 px-3 py-2 text-center text-sm font-bold text-[#EF4444]"
              >
                {actionError}
              </p>
            )}
          </div>
        </div>

        {/* Right: Equipo 2 */}
        <TeamRosterCard
          team="TEAM_2"
          teamName={snapshot.settings.team2Name}
          players={team2Players}
          onKickPlayer={onKickPlayer}
        />
      </main>
    </div>
  );
}
