import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { restClient } from '../../api/restClient';
import { useGameWebSocket } from '../../api/useGameWebSocket';
import type { CanvasViewerHandle } from '../../components/CanvasViewer';
import { FestiveBackground } from '../../components/FestiveBackground';
import type {
  GameSnapshot,
  NetworkInfo,
  PlayerInfo,
  ServerWsEvent,
  Stroke,
} from '../../types/game';
import {
  playGuessedSound,
  playPlayerJoinSound,
  playTimeoutSound,
  playTurnStartSound,
  playUrgentTickSound,
  playWinnerFanfareSound,
} from '../../utils/soundEffects';
import { clearHostSession, getHostSession } from '../../utils/storage';
import { GameOverPage } from './GameOverPage';
import { HostGamePage } from './HostGamePage';
import { LobbyPage } from './LobbyPage';

export function HostRoomPage() {
  const { roomCode: rawRoomCode } = useParams<{ roomCode: string }>();
  const navigate = useNavigate();
  const roomCode = rawRoomCode?.toUpperCase() ?? '';

  const hostSession = useMemo(() => (roomCode ? getHostSession(roomCode) : null), [roomCode]);
  const hostToken = hostSession?.hostToken ?? null;

  const [snapshot, setSnapshot] = useState<GameSnapshot | null>(null);
  const [networkInfo, setNetworkInfo] = useState<NetworkInfo | null>(null);
  const [customBaseUrl, setCustomBaseUrl] = useState<string | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(60);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  const canvasRef = useRef<CanvasViewerHandle | null>(null);
  const pendingStrokesRef = useRef<Stroke[] | null>(null);
  const prevStatusRef = useRef<string | null>(null);
  const prevTurnIdRef = useRef<string | null>(null);
  const prevPlayerCountRef = useRef<number | null>(null);
  const lastUrgentTickSecondRef = useRef<number | null>(null);
  const soundEnabledRef = useRef<boolean>(true);
  const localDeadlineMsRef = useRef<number | null>(null);

  const applySnapshot = useCallback((next: GameSnapshot) => {
    const soundEnabled = next.settings.soundEnabled;
    soundEnabledRef.current = soundEnabled;

    // Sound on new player joining Lobby
    const totalPlayers = next.teams.TEAM_1.length + next.teams.TEAM_2.length;
    if (
      next.status === 'LOBBY' &&
      prevPlayerCountRef.current !== null &&
      totalPlayers > prevPlayerCountRef.current
    ) {
      playPlayerJoinSound(soundEnabled);
    }
    prevPlayerCountRef.current = totalPlayers;

    // Clear canvas when transitioning to a new turn's TURN_READY
    const nextTurnId = next.activeTurn?.turnId ?? null;
    if (
      next.status === 'TURN_READY' &&
      nextTurnId !== null &&
      nextTurnId !== prevTurnIdRef.current
    ) {
      pendingStrokesRef.current = [];
      canvasRef.current?.clearCanvas();
    }

    // Sound on phase transitions
    if (prevStatusRef.current !== next.status) {
      if (next.status === 'DRAWING') {
        playTurnStartSound(soundEnabled);
        lastUrgentTickSecondRef.current = null;
      } else if (next.status === 'GAME_OVER') {
        playWinnerFanfareSound(soundEnabled);
      }
    }

    prevStatusRef.current = next.status;
    prevTurnIdRef.current = nextTurnId;

    if (next.activeTurn) {
      const rem = next.activeTurn.remainingSeconds;
      setRemainingSeconds(rem);
      if (next.activeTurn.phase === 'DRAWING' && rem > 0) {
        const estimatedDeadline = Date.now() + rem * 1000;
        const endsAt = next.activeTurn.endsAtEpochMs;
        if (endsAt && Math.abs(endsAt - estimatedDeadline) < 5000) {
          localDeadlineMsRef.current = endsAt;
        } else {
          localDeadlineMsRef.current = estimatedDeadline;
        }
      } else {
        localDeadlineMsRef.current = null;
      }
    } else {
      localDeadlineMsRef.current = null;
    }

    setSnapshot(next);
  }, []);

  // Load initial game snapshot, network info, and settings
  useEffect(() => {
    if (!roomCode) {
      navigate('/', { replace: true });
      return;
    }

    let active = true;

    void restClient
      .getGame(roomCode)
      .then((data) => {
        if (active) applySnapshot(data);
      })
      .catch((err) => {
        if (active) {
          setLoadError(
            err instanceof Error ? err.message : 'No se encontró la partida solicitada.'
          );
        }
      });

    void restClient
      .getNetworkInfo()
      .then((info) => {
        if (active) setNetworkInfo(info);
      })
      .catch(() => {});

    void restClient
      .getSettings()
      .then((s) => {
        if (active) setCustomBaseUrl(s.customBaseUrl);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [roomCode, navigate, applySnapshot]);

  // Flush any buffered CANVAS_SYNC strokes once CanvasViewer mounts
  useEffect(() => {
    if (snapshot && snapshot.status !== 'LOBBY' && snapshot.status !== 'GAME_OVER') {
      if (pendingStrokesRef.current && canvasRef.current) {
        canvasRef.current.syncStrokes(pendingStrokesRef.current);
        pendingStrokesRef.current = null;
      }
    }
  }, [snapshot]);

  // Smooth local countdown ticker during DRAWING
  useEffect(() => {
    if (snapshot?.status !== 'DRAWING') return;

    const timer = window.setInterval(() => {
      if (localDeadlineMsRef.current === null) return;
      const msLeft = localDeadlineMsRef.current - Date.now();
      const secLeft = Math.max(0, Math.ceil(msLeft / 1000));
      setRemainingSeconds(secLeft);
    }, 200);

    return () => window.clearInterval(timer);
  }, [snapshot?.status]);

  const handleWsEvent = useCallback(
    (event: ServerWsEvent) => {
      switch (event.type) {
        case 'GAME_STATE_UPDATED':
          applySnapshot(event.payload);
          setActionError(null);
          break;

        case 'TIMER_TICK': {
          const rem = Math.max(0, event.payload.remainingSeconds);
          setRemainingSeconds(rem);
          if (rem <= 0) {
            localDeadlineMsRef.current = Date.now();
          } else {
            const estimated = Date.now() + rem * 1000;
            const endsAt = event.payload.endsAtEpochMs;
            localDeadlineMsRef.current =
              endsAt && Math.abs(endsAt - estimated) < 5000 ? endsAt : estimated;
          }

          if (rem > 0 && rem <= 5 && lastUrgentTickSecondRef.current !== rem) {
            lastUrgentTickSecondRef.current = rem;
            playUrgentTickSound(soundEnabledRef.current, rem);
          }
          break;
        }

        case 'STROKE_START':
          canvasRef.current?.handleStrokeStart(event.payload);
          break;

        case 'STROKE_POINTS':
          canvasRef.current?.handleStrokePoints(event.payload);
          break;

        case 'STROKE_END':
          canvasRef.current?.handleStrokeEnd(event.payload);
          break;

        case 'CANVAS_CLEAR':
          pendingStrokesRef.current = [];
          canvasRef.current?.clearCanvas();
          break;

        case 'CANVAS_SYNC':
          if (canvasRef.current) {
            canvasRef.current.syncStrokes(event.payload.strokes);
          } else {
            pendingStrokesRef.current = event.payload.strokes;
          }
          break;

        case 'TURN_FINISHED':
          localDeadlineMsRef.current = null;
          if (event.payload.outcome === 'GUESSED') {
            playGuessedSound(soundEnabledRef.current);
          } else if (event.payload.outcome === 'TIMEOUT') {
            playTimeoutSound(soundEnabledRef.current);
          }
          break;

        case 'ERROR':
          setActionError(event.payload.message);
          break;

        case 'PONG':
        case 'DRAWER_SECRET_WORD':
          break;
      }
    },
    [applySnapshot]
  );

  const { status: wsStatus, sendEvent } = useGameWebSocket({
    roomCode,
    role: 'HOST',
    token: hostToken,
    enabled: Boolean(roomCode && hostToken),
    onEvent: handleWsEvent,
  });

  const joinUrl = useMemo(() => {
    const host = window.location.hostname;
    const isLocalBrowser = host === 'localhost' || host === '127.0.0.1' || host === '::1';
    const preferred =
      (customBaseUrl && customBaseUrl.trim()) ||
      (snapshot?.settings.customBaseUrl && snapshot.settings.customBaseUrl.trim()) ||
      (isLocalBrowser ? networkInfo?.suggestedJoinBaseUrl : window.location.origin) ||
      window.location.origin;
    const normalizedBase = preferred.replace(/\/+$/, '');
    const baseWithContext = normalizedBase.endsWith('/sayItWithDrawings')
      ? normalizedBase
      : `${normalizedBase}/sayItWithDrawings`;
    return `${baseWithContext}/join/${roomCode}`;
  }, [customBaseUrl, snapshot?.settings.customBaseUrl, networkInfo, roomCode]);

  const runHostRestAction = async (fn: (token: string) => Promise<GameSnapshot | void>) => {
    if (!hostToken) {
      setActionError('No se encontró el token de anfitrión en este navegador.');
      return;
    }
    setBusyAction(true);
    setActionError(null);
    try {
      const updated = await fn(hostToken);
      if (updated) {
        applySnapshot(updated);
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Ocurrió un error al ejecutar la acción.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleKickPlayer = (player: PlayerInfo) => {
    void runHostRestAction((token) => restClient.kickPlayer(roomCode, player.id, token));
  };

  const handleStartGame = () => {
    void runHostRestAction((token) => restClient.startGame(roomCode, token));
  };

  const handleSkipTurn = () => {
    void runHostRestAction((token) => restClient.skipTurn(roomCode, token));
  };

  const handleTiebreaker = () => {
    void runHostRestAction((token) => restClient.tiebreaker(roomCode, token));
  };

  const handleRematch = () => {
    void runHostRestAction((token) => restClient.rematch(roomCode, token));
  };

  const handleExitToHome = () => {
    if (roomCode) {
      clearHostSession(roomCode);
    }
    navigate('/');
  };

  if (loadError) {
    return (
      <FestiveBackground>
        <main className="mx-auto flex max-w-lg flex-1 flex-col items-center justify-center gap-5 p-6 text-center">
          <div className="sticker-card p-8">
            <h1 className="font-display text-3xl font-bold text-[#EF4444]">
              Sala no encontrada
            </h1>
            <p className="mt-2 font-bold text-[#1E1B4B]/75">{loadError}</p>
            <button
              type="button"
              onClick={handleExitToHome}
              className="sticker-btn mt-6 rounded-2xl bg-[#FF5A5F] px-6 py-3 font-display text-lg font-bold text-white"
            >
              Volver al Inicio
            </button>
          </div>
        </main>
      </FestiveBackground>
    );
  }

  if (!snapshot) {
    return (
      <FestiveBackground>
        <main className="flex flex-1 items-center justify-center p-6">
          <div className="sticker-card px-8 py-6 font-display text-2xl font-bold text-[#1E1B4B]">
            Cargando sala {roomCode}...
          </div>
        </main>
      </FestiveBackground>
    );
  }

  return (
    <FestiveBackground>
      {snapshot.status === 'LOBBY' && (
        <LobbyPage
          snapshot={snapshot}
          joinUrl={joinUrl}
          wsStatus={wsStatus}
          starting={busyAction}
          actionError={actionError}
          onStartGame={handleStartGame}
          onKickPlayer={handleKickPlayer}
          onBackHome={handleExitToHome}
        />
      )}

      {(snapshot.status === 'TURN_READY' ||
        snapshot.status === 'DRAWING' ||
        snapshot.status === 'TURN_RESULT') && (
        <HostGamePage
          snapshot={snapshot}
          joinUrl={joinUrl}
          remainingSeconds={remainingSeconds}
          canvasRef={canvasRef}
          busyAction={busyAction}
          actionError={actionError}
          onStartDrawingBackup={() => sendEvent({ type: 'START_DRAWING', payload: {} })}
          onSkipTurn={handleSkipTurn}
          onExitGame={handleExitToHome}
        />
      )}

      {snapshot.status === 'GAME_OVER' && (
        <GameOverPage
          snapshot={snapshot}
          busyAction={busyAction}
          actionError={actionError}
          onTiebreaker={handleTiebreaker}
          onRematch={handleRematch}
          onBackHome={handleExitToHome}
        />
      )}
    </FestiveBackground>
  );
}
