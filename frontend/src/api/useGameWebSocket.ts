import { useCallback, useEffect, useRef, useState } from 'react';
import type { ClientRole, ClientWsEvent, ServerWsEvent } from '../types/game';

export type WsConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'disconnected';

interface UseGameWebSocketOptions {
  roomCode: string | undefined;
  role: ClientRole;
  token: string | null;
  enabled?: boolean;
  onEvent: (event: ServerWsEvent) => void;
}

const PING_INTERVAL_MS = 20_000;
const BASE_BACKOFF_MS = 600;
const MAX_BACKOFF_MS = 5_000;
const WS_CLOSE_POLICY_VIOLATION = 1008;

export function buildWebSocketUrl(roomCode: string, role: ClientRole, token: string): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const params = new URLSearchParams({
    roomCode: roomCode.toUpperCase(),
    role,
    token,
  });
  return `${protocol}//${window.location.host}/sayItWithDrawings/ws?${params.toString()}`;
}

export function useGameWebSocket({
  roomCode,
  role,
  token,
  enabled = true,
  onEvent,
}: UseGameWebSocketOptions) {
  const [status, setStatus] = useState<WsConnectionStatus>('disconnected');
  const wsRef = useRef<WebSocket | null>(null);
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  const sendEvent = useCallback((event: ClientWsEvent): boolean => {
    const socket = wsRef.current;
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      return false;
    }
    try {
      socket.send(JSON.stringify(event));
      return true;
    } catch {
      return false;
    }
  }, []);

  useEffect(() => {
    if (!enabled || !roomCode || !token) {
      setStatus('disconnected');
      return;
    }

    let isDisposed = false;
    let reconnectAttempt = 0;
    let reconnectTimer: number | null = null;
    let pingTimer: number | null = null;

    const clearTimers = () => {
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (pingTimer !== null) {
        window.clearInterval(pingTimer);
        pingTimer = null;
      }
    };

    const connect = () => {
      if (isDisposed) return;

      setStatus(reconnectAttempt === 0 ? 'connecting' : 'reconnecting');
      const url = buildWebSocketUrl(roomCode, role, token);
      const socket = new WebSocket(url);
      wsRef.current = socket;

      socket.onopen = () => {
        if (isDisposed) {
          socket.close();
          return;
        }
        reconnectAttempt = 0;
        setStatus('connected');

        if (pingTimer !== null) {
          window.clearInterval(pingTimer);
        }
        pingTimer = window.setInterval(() => {
          if (socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({ type: 'PING', payload: {} }));
          }
        }, PING_INTERVAL_MS);
      };

      socket.onmessage = (messageEvent) => {
        if (isDisposed) return;
        try {
          const parsed = JSON.parse(String(messageEvent.data)) as ServerWsEvent;
          if (parsed && typeof parsed.type === 'string') {
            onEventRef.current(parsed);
          }
        } catch {
          // Ignore malformed WS payloads
        }
      };

      socket.onerror = () => {
        // onclose will trigger reconnection
      };

      socket.onclose = (closeEvent) => {
        if (pingTimer !== null) {
          window.clearInterval(pingTimer);
          pingTimer = null;
        }
        if (wsRef.current === socket) {
          wsRef.current = null;
        }
        if (isDisposed) return;

        // Do not retry on POLICY_VIOLATION (1008: invalid/kicked token or closed room)
        if (closeEvent.code === WS_CLOSE_POLICY_VIOLATION) {
          setStatus('disconnected');
          return;
        }

        setStatus('reconnecting');
        const delay = Math.min(
          MAX_BACKOFF_MS,
          BASE_BACKOFF_MS * Math.pow(1.7, reconnectAttempt)
        );
        reconnectAttempt += 1;
        reconnectTimer = window.setTimeout(connect, delay);
      };
    };

    connect();

    return () => {
      isDisposed = true;
      clearTimers();
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [roomCode, role, token, enabled]);

  return {
    status,
    sendEvent,
  };
}
