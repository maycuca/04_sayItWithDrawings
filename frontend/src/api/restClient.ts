import type {
  ApiErrorBody,
  AppSettings,
  CreateGameResponse,
  GameSnapshot,
  JoinPlayerRequest,
  JoinPlayerResponse,
  NetworkInfo,
} from '../types/game';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  if (response.status === 204) {
    return undefined as unknown as T;
  }

  let body: unknown = null;
  const text = await response.text();
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = null;
    }
  }

  if (!response.ok) {
    const errBody = body as Partial<ApiErrorBody> | null;
    throw new ApiError(
      response.status,
      errBody?.code ?? 'HTTP_ERROR',
      errBody?.message ?? `Error de servidor (${response.status})`
    );
  }

  return body as T;
}

function hostHeaders(hostToken: string): HeadersInit {
  return {
    'X-Host-Token': hostToken,
  };
}

const API_PREFIX = '/sayItWithDrawings/api';

export const restClient = {
  getNetworkInfo(): Promise<NetworkInfo> {
    return requestJson<NetworkInfo>(`${API_PREFIX}/system/network`);
  },

  getSettings(): Promise<AppSettings> {
    return requestJson<AppSettings>(`${API_PREFIX}/settings`);
  },

  updateSettings(settings: AppSettings): Promise<AppSettings> {
    return requestJson<AppSettings>(`${API_PREFIX}/settings`, {
      method: 'PUT',
      body: JSON.stringify(settings),
    });
  },

  createGame(): Promise<CreateGameResponse> {
    return requestJson<CreateGameResponse>(`${API_PREFIX}/games`, {
      method: 'POST',
    });
  },

  getGame(roomCode: string): Promise<GameSnapshot> {
    return requestJson<GameSnapshot>(`${API_PREFIX}/games/${encodeURIComponent(roomCode.toUpperCase())}`);
  },

  joinGame(roomCode: string, payload: JoinPlayerRequest): Promise<JoinPlayerResponse> {
    return requestJson<JoinPlayerResponse>(
      `${API_PREFIX}/games/${encodeURIComponent(roomCode.toUpperCase())}/players`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  reconnectPlayer(roomCode: string, playerId: string): Promise<JoinPlayerResponse> {
    return requestJson<JoinPlayerResponse>(
      `${API_PREFIX}/games/${encodeURIComponent(roomCode.toUpperCase())}/players/${encodeURIComponent(playerId)}/reconnect`,
      {
        method: 'POST',
      }
    );
  },

  kickPlayer(roomCode: string, playerId: string, hostToken: string): Promise<void> {
    return requestJson<void>(
      `${API_PREFIX}/games/${encodeURIComponent(roomCode.toUpperCase())}/players/${encodeURIComponent(playerId)}`,
      {
        method: 'DELETE',
        headers: hostHeaders(hostToken),
      }
    );
  },

  startGame(roomCode: string, hostToken: string): Promise<GameSnapshot> {
    return requestJson<GameSnapshot>(
      `${API_PREFIX}/games/${encodeURIComponent(roomCode.toUpperCase())}/start`,
      {
        method: 'POST',
        headers: hostHeaders(hostToken),
      }
    );
  },

  nextTurn(roomCode: string, hostToken: string): Promise<GameSnapshot> {
    return requestJson<GameSnapshot>(
      `${API_PREFIX}/games/${encodeURIComponent(roomCode.toUpperCase())}/next-turn`,
      {
        method: 'POST',
        headers: hostHeaders(hostToken),
      }
    );
  },

  skipTurn(roomCode: string, hostToken: string): Promise<GameSnapshot> {
    return requestJson<GameSnapshot>(
      `${API_PREFIX}/games/${encodeURIComponent(roomCode.toUpperCase())}/skip-turn`,
      {
        method: 'POST',
        headers: hostHeaders(hostToken),
      }
    );
  },

  tiebreaker(roomCode: string, hostToken: string): Promise<GameSnapshot> {
    return requestJson<GameSnapshot>(
      `${API_PREFIX}/games/${encodeURIComponent(roomCode.toUpperCase())}/tiebreaker`,
      {
        method: 'POST',
        headers: hostHeaders(hostToken),
      }
    );
  },

  rematch(roomCode: string, hostToken: string): Promise<GameSnapshot> {
    return requestJson<GameSnapshot>(
      `${API_PREFIX}/games/${encodeURIComponent(roomCode.toUpperCase())}/rematch`,
      {
        method: 'POST',
        headers: hostHeaders(hostToken),
      }
    );
  },
};
