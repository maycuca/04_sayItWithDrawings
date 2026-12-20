import { Sun, Waves } from 'lucide-react';
import type { Team } from '../types/game';
import { TimerBadge } from './TimerBadge';

interface ScoreboardProps {
  team1Name: string;
  team2Name: string;
  team1Score: number;
  team2Score: number;
  currentRound: number;
  maxRounds: number;
  activeTeam: Team | null;
  remainingSeconds: number;
  durationSeconds: number;
  isTimerActive: boolean;
}

export function Scoreboard({
  team1Name,
  team2Name,
  team1Score,
  team2Score,
  currentRound,
  maxRounds,
  activeTeam,
  remainingSeconds,
  durationSeconds,
  isTimerActive,
}: ScoreboardProps) {
  const isTeam1Active = activeTeam === 'TEAM_1';
  const isTeam2Active = activeTeam === 'TEAM_2';

  return (
    <header
      data-testid="scoreboard"
      className="grid w-full grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 py-3 lg:gap-6 lg:px-8"
    >
      {/* Team 1 — Equipo Sol */}
      <div
        data-testid="scoreboard-team-1"
        style={{
          ['--brush-color' as string]: isTeam1Active ? '#FF8A00' : 'rgba(30,27,75,0.45)',
        }}
        className={`brush-outline relative flex items-center justify-between border-[3px] px-4 py-2.5 transition-all lg:px-6 lg:py-3 ${
          isTeam1Active
            ? 'scale-[1.02] bg-[#FFF0D6] shadow-[0_6px_0_#FF8A00]'
            : 'bg-white/90 shadow-[0_4px_0_rgba(30,27,75,0.2)]'
        }`}
      >
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-[#1E1B4B] bg-[#FF8A00] text-white shadow-[0_3px_0_#1E1B4B]">
            <Sun className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate font-display text-xl font-bold text-[#B85800] lg:text-2xl">
                {team1Name}
              </h2>
              {isTeam1Active && (
                <span className="shrink-0 rounded-full border-2 border-[#1E1B4B] bg-[#FF8A00] px-2.5 py-0.5 text-xs font-extrabold tracking-wide text-white">
                  DIBUJANDO
                </span>
              )}
            </div>
            <span className="text-xs font-bold text-[#B85800]/80">Equipo 1</span>
          </div>
        </div>
        <div
          data-testid="score-team-1"
          className="brush-outline-sm ml-3 flex h-12 min-w-12 items-center justify-center border-2 bg-white px-3 font-display text-3xl font-bold text-[#1E1B4B] tabular-nums shadow-[0_3px_0_#1E1B4B] lg:h-14 lg:min-w-14 lg:text-4xl"
        >
          {team1Score}
        </div>
      </div>

      {/* Center — Round + Timer */}
      <div className="flex flex-col items-center gap-1.5">
        <span
          data-testid="round-indicator"
          className="brush-outline-round rounded-full border-2 bg-[#FACC15] px-4 py-0.5 font-display text-sm font-bold text-[#1E1B4B] shadow-[0_3px_0_#1E1B4B] lg:text-base"
        >
          Ronda {currentRound} / {maxRounds}
        </span>
        <TimerBadge
          remainingSeconds={remainingSeconds}
          totalSeconds={durationSeconds}
          isActive={isTimerActive}
          size="lg"
        />
      </div>

      {/* Team 2 — Equipo Ola */}
      <div
        data-testid="scoreboard-team-2"
        style={{
          ['--brush-color' as string]: isTeam2Active ? '#00B4D8' : 'rgba(30,27,75,0.45)',
        }}
        className={`brush-outline relative flex items-center justify-between border-[3px] px-4 py-2.5 transition-all lg:px-6 lg:py-3 ${
          isTeam2Active
            ? 'scale-[1.02] bg-[#DFF8FF] shadow-[0_6px_0_#00B4D8]'
            : 'bg-white/90 shadow-[0_4px_0_rgba(30,27,75,0.2)]'
        }`}
      >
        <div
          data-testid="score-team-2"
          className="brush-outline-sm mr-3 flex h-12 min-w-12 items-center justify-center border-2 bg-white px-3 font-display text-3xl font-bold text-[#1E1B4B] tabular-nums shadow-[0_3px_0_#1E1B4B] lg:h-14 lg:min-w-14 lg:text-4xl"
        >
          {team2Score}
        </div>
        <div className="flex min-w-0 items-center justify-end gap-3 text-right">
          <div className="min-w-0">
            <div className="flex items-center justify-end gap-2">
              {isTeam2Active && (
                <span className="shrink-0 rounded-full border-2 border-[#1E1B4B] bg-[#00B4D8] px-2.5 py-0.5 text-xs font-extrabold tracking-wide text-white">
                  DIBUJANDO
                </span>
              )}
              <h2 className="truncate font-display text-xl font-bold text-[#006B84] lg:text-2xl">
                {team2Name}
              </h2>
            </div>
            <span className="text-xs font-bold text-[#006B84]/80">Equipo 2</span>
          </div>
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-[#1E1B4B] bg-[#00B4D8] text-white shadow-[0_3px_0_#1E1B4B]">
            <Waves className="h-6 w-6" />
          </div>
        </div>
      </div>
    </header>
  );
}
