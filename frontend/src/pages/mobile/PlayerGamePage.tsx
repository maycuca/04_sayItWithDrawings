import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Clock,
  Eye,
  Megaphone,
  Palette,
  Sparkles,
  Sun,
  Trophy,
  Waves,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { restClient } from '../../api/restClient';
import { useGameWebSocket } from '../../api/useGameWebSocket';
import type { CanvasDrawerHandle } from '../../components/CanvasDrawer';
import { FestiveBackground } from '../../components/FestiveBackground';
import { TimerBadge } from '../../components/TimerBadge';
import type {
  DrawerSecretWordPayload,
  GameSnapshot,
  ServerWsEvent,
  Stroke,
  Team,
} from '../../types/game';
import { clearPlayerSession, getPlayerSession } from '../../utils/storage';
import { DrawerView } from './DrawerView';

function getTeamName(snapshot: GameSnapshot, team: Team): string {
  return team === 'TEAM_1' ? snapshot.settings.team1Name : snapshot.settings.team2Name;
}

export function PlayerGamePage() {
  const { roomCode: rawRoomCode } = useParams<{ roomCode: string }>();
  const navigate = useNavigate();
  const roomCode = rawRoomCode?.toUpperCase() ?? '';

  const session = useMemo(() => (roomCode ? getPlayerSession(roomCode) : null), [roomCode]);

  const [snapshot, setSnapshot] = useState<GameSnapshot | null>(null);
  const [secretWord, setSecretWord] = useState<DrawerSecretWordPayload | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(60);
  const [endsAtEpochMs, setEndsAtEpochMs] = useState<number | null>(null);
  const [submittingGuess, setSubmittingGuess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const canvasDrawerRef = useRef<CanvasDrawerHandle | null>(null);
  const pendingStrokesRef = useRef<Stroke[] | null>(null);
  const lastTurnIdRef = useRef<string | null>(null);

  // Redirect to join if no player session stored
  useEffect(() => {
    if (!roomCode) {
      navigate('/', { replace: true });
      return;
    }
    if (!session) {
      navigate(`/join/${roomCode}`, { replace: true });
    }
  }, [roomCode, session, navigate]);

  const applySnapshot = useCallback(
    (next: GameSnapshot) => {
      // Check if player was kicked from the room
      if (session) {
        const allPlayers = [...next.teams.TEAM_1, ...next.teams.TEAM_2];
        const stillMember = allPlayers.some((p) => p.id === session.playerId);
        if (!stillMember) {
          clearPlayerSession(roomCode);
          navigate(`/join/${roomCode}`, { replace: true });
          return;
        }
      }

      const nextTurnId = next.activeTurn?.turnId ?? null;
      if (nextTurnId !== lastTurnIdRef.current) {
        lastTurnIdRef.current = nextTurnId;
        setSecretWord(null);
        setSubmittingGuess(false);
        setErrorMessage(null);
        pendingStrokesRef.current = [];
        canvasDrawerRef.current?.clearLocalCanvas();
      }

      if (next.status !== 'DRAWING') {
        setSubmittingGuess(false);
      }

      if (next.activeTurn) {
        setRemainingSeconds(next.activeTurn.remainingSeconds);
        setEndsAtEpochMs(next.activeTurn.endsAtEpochMs);
      } else {
        setEndsAtEpochMs(null);
      }

      setSnapshot(next);
    },
    [session, roomCode, navigate]
  );

  // Initial snapshot fetch
  useEffect(() => {
    if (!roomCode || !session) return;
    let active = true;

    void restClient
      .getGame(roomCode)
      .then((data) => {
        if (active) applySnapshot(data);
      })
      .catch(() => {
        if (active) {
          setErrorMessage('No se pudo cargar el estado de la sala.');
        }
      });

    return () => {
      active = false;
    };
  }, [roomCode, session, applySnapshot]);

  // Flush buffered strokes if DrawerView mounted after CANVAS_SYNC
  useEffect(() => {
    if (pendingStrokesRef.current && canvasDrawerRef.current) {
      canvasDrawerRef.current.syncStrokes(pendingStrokesRef.current);
      pendingStrokesRef.current = null;
    }
  }, [snapshot, secretWord]);

  const handleWsEvent = useCallback(
    (event: ServerWsEvent) => {
      switch (event.type) {
        case 'GAME_STATE_UPDATED':
          applySnapshot(event.payload);
          break;

        case 'TIMER_TICK':
          setRemainingSeconds(Math.max(0, event.payload.remainingSeconds));
          setEndsAtEpochMs(event.payload.endsAtEpochMs);
          break;

        case 'DRAWER_SECRET_WORD':
          setSecretWord(event.payload);
          setErrorMessage(null);
          break;

        case 'CANVAS_SYNC':
          if (canvasDrawerRef.current) {
            canvasDrawerRef.current.syncStrokes(event.payload.strokes);
          } else {
            pendingStrokesRef.current = event.payload.strokes;
          }
          break;

        case 'CANVAS_CLEAR':
          pendingStrokesRef.current = [];
          canvasDrawerRef.current?.clearLocalCanvas();
          break;

        case 'TURN_FINISHED':
          setRemainingSeconds(0);
          setSubmittingGuess(false);
          break;

        case 'ERROR':
          setSubmittingGuess(false);
          setErrorMessage(event.payload.message);
          break;

        case 'PONG':
        case 'STROKE_START':
        case 'STROKE_POINTS':
        case 'STROKE_END':
          break;
      }
    },
    [applySnapshot]
  );

  const { status: wsStatus, sendEvent } = useGameWebSocket({
    roomCode,
    role: 'PLAYER',
    token: session?.playerToken ?? null,
    enabled: Boolean(roomCode && session?.playerToken),
    onEvent: handleWsEvent,
  });

  if (!session || !snapshot) {
    return (
      <FestiveBackground>
        <main className="flex flex-1 items-center justify-center p-6">
          <div className="sticker-card px-6 py-5 text-center font-display text-xl font-bold text-[#1E1B4B]">
            Conectando a la sala {roomCode}...
          </div>
        </main>
      </FestiveBackground>
    );
  }

  const myTeam = session.team;
  const myTeamName = getTeamName(snapshot, myTeam);
  const isMyTeamSol = myTeam === 'TEAM_1';
  const activeTurn = snapshot.activeTurn;
  const isActiveDrawer = activeTurn !== null && activeTurn.drawerId === session.playerId;

  // Special full-focus no-scroll layout for active drawer in DRAWING phase
  if (snapshot.status === 'DRAWING' && isActiveDrawer && activeTurn) {
    return (
      <FestiveBackground lockViewport={true}>
        <DrawerView
          secretWord={secretWord}
          remainingSeconds={remainingSeconds}
          endsAtEpochMs={endsAtEpochMs}
          durationSeconds={activeTurn.durationSeconds}
          teamName={myTeamName}
          canvasRef={canvasDrawerRef}
          submittingGuess={submittingGuess}
          errorMessage={errorMessage}
          onMarkGuessed={() => {
            setSubmittingGuess(true);
            setErrorMessage(null);
            sendEvent({ type: 'MARK_GUESSED', payload: {} });
          }}
          onStrokeStart={(payload) => sendEvent({ type: 'STROKE_START', payload })}
          onStrokePoints={(payload) => sendEvent({ type: 'STROKE_POINTS', payload })}
          onStrokeEnd={(payload) => sendEvent({ type: 'STROKE_END', payload })}
          onUndo={() => sendEvent({ type: 'CANVAS_UNDO', payload: {} })}
          onClear={() => sendEvent({ type: 'CANVAS_CLEAR', payload: {} })}
        />
      </FestiveBackground>
    );
  }

  // Standard mobile frame for Lobby, TURN_READY, Spectator DRAWING, TURN_RESULT, GAME_OVER
  const activeTeamName = activeTurn ? getTeamName(snapshot, activeTurn.team) : '';
  const isMyTeamPlaying = activeTurn !== null && activeTurn.team === myTeam;

  // Compute approximate turns until my turn
  const myTeamPlayers = snapshot.teams[myTeam];
  const myIndexInTeam = myTeamPlayers.findIndex((p) => p.id === session.playerId);

  return (
    <FestiveBackground>
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col gap-3 px-3.5 py-3">
        {/* Compact Top Status Bar */}
        <header className="flex items-center justify-between gap-2">
          <div
            className={`inline-flex items-center gap-2 rounded-full border-2 border-[#1E1B4B] px-3.5 py-1 text-sm font-extrabold shadow-[0_2px_0_#1E1B4B] ${
              isMyTeamSol
                ? 'bg-[#FFF0D6] text-[#B85800]'
                : 'bg-[#DFF8FF] text-[#006B84]'
            }`}
          >
            {isMyTeamSol ? <Sun className="h-4 w-4" /> : <Waves className="h-4 w-4" />}
            <span className="truncate max-w-[140px]">{session.name}</span>
          </div>

          <div
            className={`inline-flex items-center gap-1 rounded-full border-2 border-[#1E1B4B] px-2.5 py-1 text-xs font-extrabold ${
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
            <span>{wsStatus === 'connected' ? `Sala ${roomCode}` : 'Reconectando...'}</span>
          </div>
        </header>

        {/* Compact Scoreboard (when game is active) */}
        {snapshot.status !== 'LOBBY' && (
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-2xl border-2 border-[#1E1B4B] bg-white px-3 py-2 shadow-[0_3px_0_#1E1B4B]">
            <div className="flex items-center justify-between gap-1 text-[#B85800]">
              <span className="truncate text-xs font-extrabold">
                ☀️ {snapshot.settings.team1Name}
              </span>
              <span className="font-display text-xl font-bold text-[#1E1B4B]">
                {snapshot.scores.TEAM_1}
              </span>
            </div>

            <span className="rounded-full bg-[#FACC15] px-2.5 py-0.5 font-display text-xs font-bold text-[#1E1B4B]">
              R{snapshot.currentRound}/{snapshot.settings.maxRounds}
            </span>

            <div className="flex items-center justify-between gap-1 text-[#006B84]">
              <span className="font-display text-xl font-bold text-[#1E1B4B]">
                {snapshot.scores.TEAM_2}
              </span>
              <span className="truncate text-right text-xs font-extrabold">
                {snapshot.settings.team2Name} 🌊
              </span>
            </div>
          </div>
        )}

        {/* Main Phase Card */}
        <main className="flex flex-1 flex-col items-center justify-center gap-4">
          {/* 1. LOBBY Waiting View */}
          {snapshot.status === 'LOBBY' && (
            <div className="sticker-card animate-pop-in flex w-full flex-col items-center gap-4 p-6 text-center">
              <div
                className={`flex h-20 w-20 items-center justify-center rounded-3xl border-[3px] border-[#1E1B4B] text-white shadow-[0_5px_0_#1E1B4B] ${
                  isMyTeamSol ? 'bg-[#FF8A00]' : 'bg-[#00B4D8]'
                }`}
              >
                {isMyTeamSol ? <Sun className="h-10 w-10" /> : <Waves className="h-10 w-10" />}
              </div>

              <h1 className="font-display text-3xl font-bold text-[#1E1B4B]">
                ¡Ya estás dentro, {session.name}!
              </h1>

              <p className="rounded-2xl border-2 border-[#1E1B4B]/15 bg-[#FFF9EC] px-4 py-3 text-base font-bold text-[#1E1B4B]/80">
                Estás en{' '}
                <strong className={isMyTeamSol ? 'text-[#B85800]' : 'text-[#006B84]'}>
                  {myTeamName}
                </strong>
                . Espera a que comience la partida en la pantalla principal.
              </p>

              <div className="flex w-full justify-around rounded-2xl bg-[#FFF9EC] p-3 text-sm font-extrabold">
                <span className="text-[#B85800]">
                  ☀️ {snapshot.teams.TEAM_1.length} en {snapshot.settings.team1Name}
                </span>
                <span className="text-[#006B84]">
                  🌊 {snapshot.teams.TEAM_2.length} en {snapshot.settings.team2Name}
                </span>
              </div>
            </div>
          )}

          {/* 2. TURN_READY — Active Drawer */}
          {snapshot.status === 'TURN_READY' && isActiveDrawer && activeTurn && (
            <div
              data-testid="mobile-turn-ready-drawer"
              className="sticker-card animate-pop-in flex w-full flex-col items-center gap-5 bg-gradient-to-b from-[#FFF0D6] to-white p-6 text-center"
            >
              <div className="animate-wiggle flex h-20 w-20 items-center justify-center rounded-3xl border-[3px] border-[#1E1B4B] bg-[#FF5A5F] text-white shadow-[0_5px_0_#1E1B4B]">
                <Palette className="h-10 w-10" />
              </div>

              <span
                className={`rounded-full border-2 border-[#1E1B4B] px-4 py-1 font-display text-sm font-bold text-white ${
                  isMyTeamSol ? 'bg-[#FF8A00]' : 'bg-[#00B4D8]'
                }`}
              >
                {myTeamName} · Ronda {activeTurn.roundNumber}
              </span>

              <h1 className="font-display text-4xl font-bold leading-tight text-[#1E1B4B]">
                ¡ES TU TURNO DE DIBUJAR!
              </h1>

              <p className="text-sm font-bold text-[#1E1B4B]/75">
                Cuando presiones el botón verás la palabra secreta y comenzará el reloj de{' '}
                <strong>{activeTurn.durationSeconds} segundos</strong>.
              </p>

              <button
                type="button"
                data-testid="start-drawing-button"
                onClick={() => sendEvent({ type: 'START_DRAWING', payload: {} })}
                className="sticker-btn flex w-full items-center justify-center gap-2 rounded-3xl bg-gradient-to-r from-[#22C55E] to-[#16A34A] px-6 py-4 font-display text-2xl font-bold text-white"
              >
                <Sparkles className="h-6 w-6" />
                <span>¡Ver palabra y empezar!</span>
              </button>
            </div>
          )}

          {/* 3. TURN_READY or DRAWING — Non-Drawer (Teammate vs Opponent) */}
          {(snapshot.status === 'TURN_READY' || snapshot.status === 'DRAWING') &&
            !isActiveDrawer &&
            activeTurn && (
              <div
                data-testid={
                  isMyTeamPlaying ? 'mobile-teammate-view' : 'mobile-opponent-view'
                }
                className={`sticker-card animate-pop-in flex w-full flex-col items-center gap-4 p-6 text-center ${
                  isMyTeamPlaying ? 'bg-[#FFF0D6]/60' : 'bg-white'
                }`}
              >
                {snapshot.status === 'DRAWING' && (
                  <TimerBadge
                    remainingSeconds={remainingSeconds}
                    totalSeconds={activeTurn.durationSeconds}
                    isActive={true}
                    size="lg"
                  />
                )}

                <div
                  className={`flex h-16 w-16 items-center justify-center rounded-2xl border-[3px] border-[#1E1B4B] text-white shadow-[0_4px_0_#1E1B4B] ${
                    isMyTeamPlaying ? 'bg-[#22C55E]' : 'bg-[#00B4D8]'
                  }`}
                >
                  {isMyTeamPlaying ? (
                    <Megaphone className="h-8 w-8 animate-wiggle" />
                  ) : (
                    <Eye className="h-8 w-8" />
                  )}
                </div>

                <span
                  className={`rounded-full border-2 border-[#1E1B4B] px-3.5 py-0.5 font-display text-sm font-bold text-white ${
                    activeTurn.team === 'TEAM_1' ? 'bg-[#FF8A00]' : 'bg-[#00B4D8]'
                  }`}
                >
                  Dibuja: {activeTurn.drawerName} ({activeTeamName})
                </span>

                {isMyTeamPlaying ? (
                  <>
                    <h2 className="font-display text-3xl font-bold text-[#1E1B4B]">
                      ¡Tu equipo está dibujando!
                    </h2>
                    <p className="text-base font-bold text-[#1E1B4B]/80">
                      ¡Grita tus respuestas mirando la pantalla principal!
                    </p>
                  </>
                ) : (
                  <>
                    <h2 className="font-display text-2xl font-bold text-[#1E1B4B]">
                      Turno del otro equipo
                    </h2>
                    <p className="text-sm font-bold text-[#1E1B4B]/75">
                      Disfruta el dibujo en la pantalla principal mientras llega tu turno.
                    </p>
                  </>
                )}

                {snapshot.nextDrawer && (
                  <p className="mt-1 rounded-xl border-2 border-[#1E1B4B]/15 bg-white px-4 py-2 text-xs font-extrabold text-[#1E1B4B]/70">
                    Siguiente en dibujar:{' '}
                    <span className="text-[#1E1B4B]">
                      {snapshot.nextDrawer.playerId === session.playerId
                        ? '¡TÚ! Prepárate 🎨'
                        : `${snapshot.nextDrawer.playerName} (${getTeamName(snapshot, snapshot.nextDrawer.team)})`}
                    </span>
                  </p>
                )}

                {myIndexInTeam >= 0 && (
                  <p className="text-xs font-bold text-[#1E1B4B]/50">
                    Posición en tu equipo: #{myIndexInTeam + 1} de {myTeamPlayers.length}
                  </p>
                )}
              </div>
            )}

          {/* 4. TURN_RESULT */}
          {snapshot.status === 'TURN_RESULT' && activeTurn && (
            <div className="sticker-card animate-pop-in flex w-full flex-col items-center gap-4 p-6 text-center">
              <div
                className={`flex h-16 w-16 items-center justify-center rounded-2xl border-[3px] border-[#1E1B4B] text-white shadow-[0_4px_0_#1E1B4B] ${
                  activeTurn.outcome === 'GUESSED' ? 'bg-[#22C55E]' : 'bg-[#EF4444]'
                }`}
              >
                {activeTurn.outcome === 'GUESSED' ? (
                  <Sparkles className="h-8 w-8" />
                ) : (
                  <Clock className="h-8 w-8" />
                )}
              </div>

              <h2 className="font-display text-3xl font-bold text-[#1E1B4B]">
                {activeTurn.outcome === 'GUESSED'
                  ? `¡Punto para ${activeTeamName}!`
                  : activeTurn.outcome === 'TIMEOUT'
                    ? '¡Se acabó el tiempo!'
                    : 'Turno saltado'}
              </h2>

              {activeTurn.revealedWord && (
                <div className="w-full rounded-2xl border-2 border-[#1E1B4B] bg-[#FFF9EC] px-4 py-3">
                  <span className="block text-xs font-extrabold uppercase tracking-wider text-[#1E1B4B]/55">
                    La palabra era
                  </span>
                  <span className="font-display text-3xl font-bold text-[#1E1B4B]">
                    {activeTurn.revealedWord}
                  </span>
                </div>
              )}

              <p className="text-sm font-bold text-[#1E1B4B]/65">
                🎨 El siguiente turno comenzará automáticamente en un momento...
              </p>
            </div>
          )}

          {/* 5. GAME_OVER */}
          {snapshot.status === 'GAME_OVER' && (
            <div className="sticker-card animate-pop-in flex w-full flex-col items-center gap-4 p-6 text-center">
              <div className="flex h-20 w-20 items-center justify-center rounded-3xl border-[3px] border-[#1E1B4B] bg-[#FACC15] text-[#1E1B4B] shadow-[0_5px_0_#1E1B4B]">
                <Trophy className="h-10 w-10" />
              </div>

              {snapshot.scores.TEAM_1 === snapshot.scores.TEAM_2 ? (
                <>
                  <h1 className="font-display text-4xl font-bold text-[#1E1B4B]">¡EMPATE!</h1>
                  <p className="text-sm font-bold text-[#1E1B4B]/75">
                    Mira la pantalla principal para ver si vamos a ronda de desempate.
                  </p>
                </>
              ) : (
                <>
                  <h1 className="font-display text-3xl font-bold text-[#1E1B4B]">
                    ¡Gana{' '}
                    {snapshot.scores.TEAM_1 > snapshot.scores.TEAM_2
                      ? snapshot.settings.team1Name
                      : snapshot.settings.team2Name}
                    !
                  </h1>
                  <p className="text-base font-bold text-[#1E1B4B]/80">
                    Marcador final: {snapshot.scores.TEAM_1} - {snapshot.scores.TEAM_2}
                  </p>
                </>
              )}

              <p className="text-xs font-bold text-[#1E1B4B]/55">
                Mantén esta pantalla abierta por si el anfitrión inicia otra partida.
              </p>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="w-full rounded-2xl border-2 border-[#EF4444] bg-red-50 px-4 py-2 text-center text-xs font-bold text-[#EF4444]"
            >
              {errorMessage}
            </div>
          )}
        </main>
      </div>
    </FestiveBackground>
  );
}
