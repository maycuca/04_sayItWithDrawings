import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useGameWebSocket } from '../api/useGameWebSocket';

class MockWebSocket {
  static instances: MockWebSocket[] = [];
  static readonly OPEN = 1;
  static readonly CLOSED = 3;

  readonly url: string;
  readyState = 0;
  onopen: ((ev: Event) => void) | null = null;
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;
  onclose: ((ev: CloseEvent) => void) | null = null;

  constructor(url: string) {
    this.url = url;
    MockWebSocket.instances.push(this);
  }

  send = vi.fn();

  close = vi.fn(() => {
    this.readyState = MockWebSocket.CLOSED;
  });

  emitOpen() {
    this.readyState = MockWebSocket.OPEN;
    this.onopen?.(new Event('open'));
  }

  emitClose(code: number) {
    this.readyState = MockWebSocket.CLOSED;
    this.onclose?.({ code } as CloseEvent);
  }
}

describe('useGameWebSocket', () => {
  const originalWebSocket = globalThis.WebSocket;

  beforeEach(() => {
    MockWebSocket.instances = [];
    vi.useFakeTimers();
    globalThis.WebSocket = MockWebSocket as unknown as typeof WebSocket;
  });

  afterEach(() => {
    vi.useRealTimers();
    globalThis.WebSocket = originalWebSocket;
  });

  it('detiene la reconexión automática al recibir código de cierre 1008 (POLICY_VIOLATION)', () => {
    const { result } = renderHook(() =>
      useGameWebSocket({
        roomCode: 'K7PM',
        role: 'PLAYER',
        token: 'invalid-token',
        onEvent: vi.fn(),
      })
    );

    expect(MockWebSocket.instances).toHaveLength(1);
    const socket = MockWebSocket.instances[0];

    act(() => {
      socket.emitClose(1008);
    });

    expect(result.current.status).toBe('disconnected');

    act(() => {
      vi.advanceTimersByTime(10_000);
    });

    // No reconnection attempt should have been made
    expect(MockWebSocket.instances).toHaveLength(1);
    expect(result.current.status).toBe('disconnected');
  });

  it('reintenta la conexión con backoff en cierres transitorios (ej. 1006)', () => {
    const { result } = renderHook(() =>
      useGameWebSocket({
        roomCode: 'K7PM',
        role: 'HOST',
        token: 'valid-host-token',
        onEvent: vi.fn(),
      })
    );

    expect(MockWebSocket.instances).toHaveLength(1);

    act(() => {
      MockWebSocket.instances[0].emitOpen();
    });
    expect(result.current.status).toBe('connected');

    act(() => {
      MockWebSocket.instances[0].emitClose(1006);
    });
    expect(result.current.status).toBe('reconnecting');

    act(() => {
      vi.advanceTimersByTime(700);
    });
    expect(MockWebSocket.instances).toHaveLength(2);
  });
});
