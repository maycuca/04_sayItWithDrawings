import { Sun, Waves, X, Users } from 'lucide-react';
import type { PlayerInfo, Team } from '../types/game';

interface TeamRosterCardProps {
  team: Team;
  teamName: string;
  players: PlayerInfo[];
  onKickPlayer?: (player: PlayerInfo) => void;
}

export function TeamRosterCard({
  team,
  teamName,
  players,
  onKickPlayer,
}: TeamRosterCardProps) {
  const isSol = team === 'TEAM_1';

  const cardBg = isSol ? 'bg-[#FFF0D6]' : 'bg-[#DFF8FF]';
  const accentBg = isSol ? 'bg-[#FF8A00]' : 'bg-[#00B4D8]';
  const titleColor = isSol ? 'text-[#B85800]' : 'text-[#006B84]';
  const brushHex = isSol ? '#FF8A00' : '#00B4D8';

  return (
    <section
      data-testid={`team-roster-${team}`}
      style={{ ['--brush-color' as string]: brushHex }}
      className={`sticker-card flex h-full min-h-[320px] flex-col ${cardBg}`}
    >
      {/* Header */}
      <div className={`flex items-center justify-between rounded-t-[20px] border-b-[3px] border-[#1E1B4B] ${accentBg} px-5 py-4 text-white`}>
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-[#1E1B4B] bg-white/20">
            {isSol ? <Sun className="h-6 w-6" /> : <Waves className="h-6 w-6" />}
          </div>
          <div className="min-w-0">
            <h2 className="truncate font-display text-2xl font-bold drop-shadow-[0_1px_0_rgba(30,27,75,0.35)]">
              {teamName}
            </h2>
            <p className="text-xs font-extrabold text-white/90">
              {isSol ? 'Equipo 1 ☀️' : 'Equipo 2 🌊'}
            </p>
          </div>
        </div>

        <div
          data-testid={`team-count-${team}`}
          className="flex items-center gap-1.5 rounded-full border-2 border-[#1E1B4B] bg-white px-3 py-1 font-display text-lg font-bold text-[#1E1B4B] shadow-[0_3px_0_#1E1B4B]"
        >
          <Users className="h-4 w-4" />
          <span>{players.length}</span>
        </div>
      </div>

      {/* Player List */}
      <div className="flex flex-1 flex-col gap-2.5 p-4">
        {players.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#1E1B4B]/25 bg-white/50 p-6 text-center">
            <p className={`font-display text-lg font-bold ${titleColor}`}>
              Esperando jugadores...
            </p>
            <p className="mt-1 text-sm font-semibold text-[#1E1B4B]/60">
              Escanea el QR y elige {teamName}
            </p>
          </div>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {players.map((player, index) => (
              <li
                key={player.id}
                data-testid={`player-chip-${player.id}`}
                style={{ ['--brush-color' as string]: brushHex }}
                className="brush-outline-sm animate-pop-in flex items-center justify-between border-2 bg-white px-4 py-2.5 shadow-[0_3px_0_rgba(30,27,75,0.18)]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-[#1E1B4B] ${accentBg} font-display text-sm font-bold text-white`}
                  >
                    {index + 1}
                  </span>
                  <span className="truncate font-display text-lg font-bold text-[#1E1B4B]">
                    {player.name}
                  </span>
                  <span
                    title={player.connected ? 'Conectado' : 'Desconectado'}
                    className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                      player.connected ? 'bg-[#22C55E]' : 'bg-amber-400'
                    }`}
                  />
                </div>

                {onKickPlayer && (
                  <button
                    type="button"
                    onClick={() => onKickPlayer(player)}
                    aria-label={`Expulsar a ${player.name}`}
                    title={`Expulsar a ${player.name}`}
                    className="ml-2 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-transparent text-[#1E1B4B]/50 transition-colors hover:border-[#EF4444] hover:bg-red-50 hover:text-[#EF4444]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
