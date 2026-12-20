import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, RotateCcw, Sun, Users, Waves } from 'lucide-react';
import { restClient } from '../../api/restClient';
import { BrandLogo } from '../../components/BrandLogo';
import { FestiveBackground } from '../../components/FestiveBackground';
import type { GameSnapshot, PlayerInfo, Team } from '../../types/game';
import {
  clearPlayerSession,
  getPlayerSession,
  savePlayerSession,
} from '../../utils/storage';

export function JoinPage() {
  const { roomCode: rawRoomCode } = useParams<{ roomCode: string }>();
  const navigate = useNavigate();
  const roomCode = rawRoomCode?.toUpperCase() ?? '';

  const [snapshot, setSnapshot] = useState<GameSnapshot | null>(null);
  const [name, setName] = useState('');
  const [selectedTeam, setSelectedTeam] = useState<Team | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [reconnectingId, setReconnectingId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [roomError, setRoomError] = useState<string | null>(null);

  // Fetch room snapshot, check existing localStorage session for instant auto-reconnection, and refresh counts
  useEffect(() => {
    if (!roomCode) {
      setRoomError('Código de sala inválido.');
      return;
    }

    let active = true;

    const loadRoom = async (checkExistingSession: boolean) => {
      try {
        const game = await restClient.getGame(roomCode);
        if (!active) return;
        setSnapshot(game);
        setRoomError(null);

        if (checkExistingSession) {
          const existing = getPlayerSession(roomCode);
          if (existing) {
            const allPlayers = [...game.teams.TEAM_1, ...game.teams.TEAM_2];
            const stillInRoom = allPlayers.some((p) => p.id === existing.playerId);
            if (stillInRoom) {
              navigate(`/play/${roomCode}`, { replace: true });
              return;
            }
            clearPlayerSession(roomCode);
          }
        }
      } catch (err) {
        if (!active) return;
        setRoomError(
          err instanceof Error ? err.message : `No se encontró la sala ${roomCode}.`
        );
      }
    };

    void loadRoom(true);
    const interval = window.setInterval(() => {
      void loadRoom(false);
    }, 3000);

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [roomCode, navigate]);

  const existingPlayers = useMemo(() => {
    if (!snapshot) return [];
    const all = [...snapshot.teams.TEAM_1, ...snapshot.teams.TEAM_2];
    // Show disconnected players first so anyone who accidentally exited spots themselves immediately
    return all.sort((a, b) => Number(a.connected) - Number(b.connected));
  }, [snapshot]);

  const trimmedName = name.trim();
  const isNameValid = trimmedName.length >= 2 && trimmedName.length <= 20;
  const canSubmit = isNameValid && selectedTeam !== null && !submitting && !roomError;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTeam) {
      setErrorMessage('Por favor elige un equipo para continuar.');
      return;
    }
    if (!isNameValid) {
      setErrorMessage('Tu nombre debe tener entre 2 y 20 caracteres.');
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    try {
      const joined = await restClient.joinGame(roomCode, {
        name: trimmedName,
        team: selectedTeam,
      });
      savePlayerSession({
        roomCode: joined.roomCode,
        playerId: joined.playerId,
        playerToken: joined.playerToken,
        name: joined.name,
        team: joined.team,
      });
      navigate(`/play/${joined.roomCode}`, { replace: true });
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'No pudimos unirte a la sala. Intenta de nuevo.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleReconnect = async (player: PlayerInfo) => {
    setReconnectingId(player.id);
    setErrorMessage(null);
    try {
      const resumed = await restClient.reconnectPlayer(roomCode, player.id);
      savePlayerSession({
        roomCode: resumed.roomCode,
        playerId: resumed.playerId,
        playerToken: resumed.playerToken,
        name: resumed.name,
        team: resumed.team,
      });
      navigate(`/play/${resumed.roomCode}`, { replace: true });
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'No pudimos reconectar tu sesión. Intenta de nuevo.'
      );
    } finally {
      setReconnectingId(null);
    }
  };

  const team1Name = snapshot?.settings.team1Name ?? 'Equipo Sol';
  const team2Name = snapshot?.settings.team2Name ?? 'Equipo Ola';
  const team1Count = snapshot?.teams.TEAM_1.length ?? 0;
  const team2Count = snapshot?.teams.TEAM_2.length ?? 0;

  return (
    <FestiveBackground>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-between gap-3 px-4 py-3.5">
        {/* Top Compact Header */}
        <header className="flex items-center justify-between">
          <BrandLogo size="sm" />
          <span className="rounded-full border-2 border-[#1E1B4B] bg-[#FACC15] px-3 py-1 font-display text-sm font-bold tracking-wider text-[#1E1B4B] shadow-[0_2px_0_#1E1B4B]">
            SALA {roomCode}
          </span>
        </header>

        {roomError ? (
          <div className="sticker-card my-auto p-6 text-center">
            <h1 className="font-display text-2xl font-bold text-[#EF4444]">
              ¡Ups! No encontramos la sala
            </h1>
            <p className="mt-2 text-sm font-bold text-[#1E1B4B]/70">{roomError}</p>
            <p className="mt-3 text-xs font-bold text-[#1E1B4B]/60">
              Vuelve a escanear el código QR en la pantalla principal.
            </p>
          </div>
        ) : (
          <div className="flex flex-1 flex-col justify-center gap-3.5">
            {/* Quick Session Recovery Card (if player exited by mistake or switched browser) */}
            {existingPlayers.length > 0 && (
              <section
                data-testid="reconnect-players-section"
                className="sticker-card-sm bg-[#FFF9EC] p-3.5"
              >
                <div className="mb-2 flex items-center gap-1.5 font-display text-sm font-bold text-[#1E1B4B]">
                  <RotateCcw className="h-4 w-4 text-[#FF5A5F]" />
                  <span>¿Te saliste por error? Retoma tu sesión:</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {existingPlayers.map((player) => {
                    const isSol = player.team === 'TEAM_1';
                    const isBusy = reconnectingId === player.id;
                    return (
                      <button
                        key={player.id}
                        type="button"
                        disabled={reconnectingId !== null}
                        data-testid={`reconnect-player-${player.id}`}
                        onClick={() => void handleReconnect(player)}
                        className={`inline-flex items-center gap-1.5 rounded-full border-2 border-[#1E1B4B] px-3 py-1 text-xs font-extrabold shadow-[0_2px_0_#1E1B4B] transition-transform hover:-translate-y-0.5 disabled:opacity-60 ${
                          isSol
                            ? 'bg-[#FFF0D6] text-[#B85800]'
                            : 'bg-[#DFF8FF] text-[#006B84]'
                        }`}
                      >
                        <span>{isSol ? '☀️' : '🌊'}</span>
                        <span>{isBusy ? 'Conectando...' : player.name}</span>
                        {!player.connected && (
                          <span className="rounded-full bg-[#FF5A5F] px-1.5 py-0.5 text-[10px] text-white">
                            Volver
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            <form
              onSubmit={(e) => void handleSubmit(e)}
              className="flex flex-col gap-3.5"
            >
              {/* Name Input */}
              <div className="sticker-card p-4">
                <label
                  htmlFor="player-name-input"
                  className="mb-1.5 block font-display text-lg font-bold text-[#1E1B4B]"
                >
                  ¿Cómo te llamas?
                </label>
                <input
                  id="player-name-input"
                  type="text"
                  autoComplete="given-name"
                  maxLength={20}
                  placeholder="Ej. Ana, Luis, Sofía..."
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setErrorMessage(null);
                  }}
                  className="w-full rounded-2xl border-[3px] border-[#1E1B4B] bg-[#FFF9EC] px-3.5 py-2.5 font-display text-lg font-bold text-[#1E1B4B] placeholder:text-[#1E1B4B]/35 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FF5A5F]"
                />
                <p className="mt-1 text-xs font-bold text-[#1E1B4B]/55">
                  Entre 2 y 20 caracteres
                </p>
              </div>

              {/* Team Selector Cards */}
              <div className="flex flex-col gap-2">
                <p className="font-display text-base font-bold text-[#1E1B4B]">
                  Elige tu equipo:
                </p>

                <div className="grid grid-cols-2 gap-3">
                  {/* Team 1 — Equipo Sol */}
                  <button
                    type="button"
                    data-testid="select-team-1"
                    style={{
                      ['--brush-color' as string]: selectedTeam === 'TEAM_1' ? '#1E1B4B' : '#FF8A00',
                    }}
                    onClick={() => {
                      setSelectedTeam('TEAM_1');
                      setErrorMessage(null);
                    }}
                    className={`brush-outline flex flex-col items-center gap-1.5 border-[3px] p-3.5 text-center transition-all ${
                      selectedTeam === 'TEAM_1'
                        ? 'scale-[1.03] bg-[#FF8A00] text-white shadow-[0_5px_0_#1E1B4B]'
                        : 'bg-[#FFF0D6] text-[#B85800] shadow-[0_3px_0_rgba(184,88,0,0.25)]'
                    }`}
                  >
                    <div
                      className={`flex h-10 w-10 items-center justify-center rounded-2xl border-2 border-[#1E1B4B] ${
                        selectedTeam === 'TEAM_1'
                          ? 'bg-white text-[#FF8A00]'
                          : 'bg-[#FF8A00] text-white'
                      }`}
                    >
                      <Sun className="h-6 w-6" />
                    </div>
                    <span className="font-display text-base font-bold leading-tight">
                      {team1Name}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                        selectedTeam === 'TEAM_1'
                          ? 'bg-white/25 text-white'
                          : 'bg-white/80 text-[#B85800]'
                      }`}
                    >
                      <Users className="h-3 w-3" />
                      {team1Count} {team1Count === 1 ? 'jugador' : 'jugadores'}
                    </span>
                  </button>

                  {/* Team 2 — Equipo Ola */}
                  <button
                    type="button"
                    data-testid="select-team-2"
                    style={{
                      ['--brush-color' as string]: selectedTeam === 'TEAM_2' ? '#1E1B4B' : '#00B4D8',
                    }}
                    onClick={() => {
                      setSelectedTeam('TEAM_2');
                      setErrorMessage(null);
                    }}
                    className={`brush-outline flex flex-col items-center gap-1.5 border-[3px] p-3.5 text-center transition-all ${
                      selectedTeam === 'TEAM_2'
                        ? 'scale-[1.03] bg-[#00B4D8] text-white shadow-[0_5px_0_#1E1B4B]'
                        : 'bg-[#DFF8FF] text-[#006B84] shadow-[0_3px_0_rgba(0,107,132,0.25)]'
                    }`}
                  >
                    <div
                      className={`flex h-10 w-10 items-center justify-center rounded-2xl border-2 border-[#1E1B4B] ${
                        selectedTeam === 'TEAM_2'
                          ? 'bg-white text-[#00B4D8]'
                          : 'bg-[#00B4D8] text-white'
                      }`}
                    >
                      <Waves className="h-6 w-6" />
                    </div>
                    <span className="font-display text-base font-bold leading-tight">
                      {team2Name}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                        selectedTeam === 'TEAM_2'
                          ? 'bg-white/25 text-white'
                          : 'bg-white/80 text-[#006B84]'
                      }`}
                    >
                      <Users className="h-3 w-3" />
                      {team2Count} {team2Count === 1 ? 'jugador' : 'jugadores'}
                    </span>
                  </button>
                </div>
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-2xl border-2 border-[#EF4444] bg-red-50 px-4 py-2 text-center text-xs font-bold text-[#EF4444]"
                >
                  {errorMessage}
                </div>
              )}

              {/* Submit Button */}
              <button
                type="submit"
                disabled={!canSubmit}
                className="sticker-btn flex w-full items-center justify-center gap-2 rounded-3xl bg-gradient-to-r from-[#FF5A5F] to-[#FF3D7F] px-6 py-3.5 font-display text-xl font-bold text-white disabled:bg-slate-300 disabled:from-slate-300 disabled:to-slate-300 disabled:text-slate-500"
              >
                <span>{submitting ? 'Entrando...' : '¡Entrar a jugar!'}</span>
                <ArrowRight className="h-5 w-5" />
              </button>
            </form>
          </div>
        )}

        <footer className="text-center text-xs font-bold text-[#1E1B4B]/45">
          Dilo con Dibujos · Fiesta en vivo
        </footer>
      </main>
    </FestiveBackground>
  );
}
