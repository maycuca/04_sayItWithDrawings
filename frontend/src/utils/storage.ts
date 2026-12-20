import type { Team } from '../types/game';

const HOST_KEY_PREFIX = 'dcd:host:';
const PLAYER_KEY_PREFIX = 'dcd:player:';
const LAST_HOST_ROOM_KEY = 'dcd:lastHostRoom';

export interface StoredHostSession {
  roomCode: string;
  hostToken: string;
}

export interface StoredPlayerSession {
  roomCode: string;
  playerId: string;
  playerToken: string;
  name: string;
  team: Team;
}

function normalizeCode(roomCode: string): string {
  return roomCode.trim().toUpperCase();
}

export function saveHostSession(session: StoredHostSession): void {
  try {
    const code = normalizeCode(session.roomCode);
    localStorage.setItem(
      `${HOST_KEY_PREFIX}${code}`,
      JSON.stringify({ ...session, roomCode: code })
    );
    localStorage.setItem(LAST_HOST_ROOM_KEY, code);
  } catch {
    // Ignore storage quota or private mode errors gracefully
  }
}

export function getHostSession(roomCode: string): StoredHostSession | null {
  try {
    const raw = localStorage.getItem(`${HOST_KEY_PREFIX}${normalizeCode(roomCode)}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredHostSession>;
    if (typeof parsed.hostToken === 'string' && typeof parsed.roomCode === 'string') {
      return { roomCode: parsed.roomCode, hostToken: parsed.hostToken };
    }
    return null;
  } catch {
    return null;
  }
}

export function clearHostSession(roomCode: string): void {
  try {
    const code = normalizeCode(roomCode);
    localStorage.removeItem(`${HOST_KEY_PREFIX}${code}`);
    if (localStorage.getItem(LAST_HOST_ROOM_KEY) === code) {
      localStorage.removeItem(LAST_HOST_ROOM_KEY);
    }
  } catch {
    // Ignore
  }
}

export function savePlayerSession(session: StoredPlayerSession): void {
  try {
    const code = normalizeCode(session.roomCode);
    localStorage.setItem(
      `${PLAYER_KEY_PREFIX}${code}`,
      JSON.stringify({ ...session, roomCode: code })
    );
  } catch {
    // Ignore
  }
}

export function getPlayerSession(roomCode: string): StoredPlayerSession | null {
  try {
    const raw = localStorage.getItem(`${PLAYER_KEY_PREFIX}${normalizeCode(roomCode)}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredPlayerSession>;
    if (
      typeof parsed.playerToken === 'string' &&
      typeof parsed.playerId === 'string' &&
      typeof parsed.name === 'string' &&
      (parsed.team === 'TEAM_1' || parsed.team === 'TEAM_2')
    ) {
      return {
        roomCode: normalizeCode(parsed.roomCode ?? roomCode),
        playerId: parsed.playerId,
        playerToken: parsed.playerToken,
        name: parsed.name,
        team: parsed.team,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function clearPlayerSession(roomCode: string): void {
  try {
    localStorage.removeItem(`${PLAYER_KEY_PREFIX}${normalizeCode(roomCode)}`);
  } catch {
    // Ignore
  }
}
