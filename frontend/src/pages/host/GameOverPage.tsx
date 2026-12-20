import { Home, RotateCcw, Sun, Trophy, Waves, Zap } from 'lucide-react';
import { ConfettiBurst } from '../../components/ConfettiBurst';
import type { GameSnapshot, Team } from '../../types/game';

interface GameOverPageProps {
  snapshot: GameSnapshot;
  busyAction: boolean;
  actionError: string | null;
  onTiebreaker: () => void;
  onRematch: () => void;
  onBackHome: () => void;
}

export function GameOverPage({
  snapshot,
  busyAction,
  actionError,
  onTiebreaker,
  onRematch,
  onBackHome,
}: GameOverPageProps) {
  const s1 = snapshot.scores.TEAM_1;
  const s2 = snapshot.scores.TEAM_2;
  const isTie = s1 === s2;
  const winnerTeam: Team | null = isTie ? null : s1 > s2 ? 'TEAM_1' : 'TEAM_2';
  const winnerName =
    winnerTeam === 'TEAM_1'
      ? snapshot.settings.team1Name
      : winnerTeam === 'TEAM_2'
        ? snapshot.settings.team2Name
        : null;

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center gap-7 px-6 py-10 text-center">
      {!isTie && <ConfettiBurst trigger={`winner-${s1}-${s2}`} variant="winner" />}

      {/* Trophy / Tie Header */}
      <div className="animate-pop-in flex flex-col items-center gap-3">
        <div
          className={`flex h-24 w-24 items-center justify-center rounded-[2rem] border-4 border-[#1E1B4B] shadow-[0_7px_0_#1E1B4B] ${
            isTie
              ? 'bg-[#FACC15] text-[#1E1B4B]'
              : winnerTeam === 'TEAM_1'
                ? 'bg-[#FF8A00] text-white'
                : 'bg-[#00B4D8] text-white'
          }`}
        >
          {isTie ? <Zap className="h-12 w-12" /> : <Trophy className="h-12 w-12" />}
        </div>

        {isTie ? (
          <>
            <h1 className="font-display text-5xl font-bold text-[#1E1B4B] sm:text-6xl">
              ¡EMPATE!
            </h1>
            <p className="text-xl font-bold text-[#1E1B4B]/75">
              Ambos equipos terminaron con <strong>{s1}</strong>{' '}
              {s1 === 1 ? 'punto' : 'puntos'}. ¡Definámoslo en desempate!
            </p>
          </>
        ) : (
          <>
            <span className="rounded-full border-2 border-[#1E1B4B] bg-[#FACC15] px-4 py-1 font-display text-sm font-bold uppercase tracking-wider text-[#1E1B4B]">
              ¡Tenemos ganador!
            </span>
            <h1 className="font-display text-5xl font-bold text-[#1E1B4B] sm:text-6xl">
              ¡Gana{' '}
              <span
                className={winnerTeam === 'TEAM_1' ? 'text-[#FF8A00]' : 'text-[#00B4D8]'}
              >
                {winnerName}
              </span>
              !
            </h1>
          </>
        )}
      </div>

      {/* Podium Score Cards */}
      <div className="grid w-full max-w-3xl grid-cols-1 gap-5 sm:grid-cols-2">
        {/* Team 1 Card */}
        <div
          className={`sticker-card flex flex-col items-center gap-3 p-6 ${
            winnerTeam === 'TEAM_1'
              ? 'scale-105 bg-[#FFF0D6] ring-4 ring-[#FF8A00]'
              : 'bg-white'
          }`}
        >
          <div className="flex items-center gap-2">
            <Sun className="h-6 w-6 text-[#FF8A00]" />
            <h2 className="font-display text-2xl font-bold text-[#B85800]">
              {snapshot.settings.team1Name}
            </h2>
          </div>
          <div className="font-display text-6xl font-bold text-[#1E1B4B] tabular-nums">
            {s1}
          </div>
          <span className="text-xs font-extrabold uppercase tracking-wider text-[#1E1B4B]/60">
            {s1 === 1 ? 'punto' : 'puntos'}
          </span>
          <div className="mt-1 flex flex-wrap justify-center gap-1.5">
            {snapshot.teams.TEAM_1.map((p) => (
              <span
                key={p.id}
                className="rounded-full border border-[#FF8A00] bg-white px-3 py-0.5 text-xs font-extrabold text-[#B85800]"
              >
                {p.name}
              </span>
            ))}
          </div>
        </div>

        {/* Team 2 Card */}
        <div
          className={`sticker-card flex flex-col items-center gap-3 p-6 ${
            winnerTeam === 'TEAM_2'
              ? 'scale-105 bg-[#DFF8FF] ring-4 ring-[#00B4D8]'
              : 'bg-white'
          }`}
        >
          <div className="flex items-center gap-2">
            <Waves className="h-6 w-6 text-[#00B4D8]" />
            <h2 className="font-display text-2xl font-bold text-[#006B84]">
              {snapshot.settings.team2Name}
            </h2>
          </div>
          <div className="font-display text-6xl font-bold text-[#1E1B4B] tabular-nums">
            {s2}
          </div>
          <span className="text-xs font-extrabold uppercase tracking-wider text-[#1E1B4B]/60">
            {s2 === 1 ? 'punto' : 'puntos'}
          </span>
          <div className="mt-1 flex flex-wrap justify-center gap-1.5">
            {snapshot.teams.TEAM_2.map((p) => (
              <span
                key={p.id}
                className="rounded-full border border-[#00B4D8] bg-white px-3 py-0.5 text-xs font-extrabold text-[#006B84]"
              >
                {p.name}
              </span>
            ))}
          </div>
        </div>
      </div>

      {actionError && (
        <p
          role="alert"
          className="rounded-xl border-2 border-[#EF4444] bg-red-50 px-4 py-2 text-sm font-bold text-[#EF4444]"
        >
          {actionError}
        </p>
      )}

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center justify-center gap-4">
        {isTie ? (
          <>
            <button
              type="button"
              disabled={busyAction}
              onClick={onTiebreaker}
              className="sticker-btn inline-flex items-center gap-2.5 rounded-3xl bg-gradient-to-r from-[#FF8A00] to-[#FF5A5F] px-8 py-4 font-display text-2xl font-bold text-white disabled:opacity-60"
            >
              <Zap className="h-6 w-6 fill-white" />
              <span>{busyAction ? 'Preparando...' : '¡Ronda de Desempate!'}</span>
            </button>

            <button
              type="button"
              onClick={onBackHome}
              className="sticker-btn inline-flex items-center gap-2 rounded-3xl bg-white px-7 py-4 font-display text-xl font-bold text-[#1E1B4B] hover:bg-[#FFF0D6]"
            >
              <Home className="h-5 w-5" />
              <span>Volver al Inicio</span>
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              disabled={busyAction}
              onClick={onRematch}
              className="sticker-btn inline-flex items-center gap-2.5 rounded-3xl bg-gradient-to-r from-[#22C55E] to-[#16A34A] px-8 py-4 font-display text-2xl font-bold text-white disabled:opacity-60"
            >
              <RotateCcw className="h-6 w-6" />
              <span>
                {busyAction ? 'Reiniciando...' : 'Jugar de Nuevo (mismos jugadores)'}
              </span>
            </button>

            <button
              type="button"
              onClick={onBackHome}
              className="sticker-btn inline-flex items-center gap-2 rounded-3xl bg-white px-7 py-4 font-display text-xl font-bold text-[#1E1B4B] hover:bg-[#FFF0D6]"
            >
              <Home className="h-5 w-5" />
              <span>Nueva Partida (Lobby)</span>
            </button>
          </>
        )}
      </div>
    </main>
  );
}
