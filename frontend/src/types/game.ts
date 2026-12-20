export type Team = 'TEAM_1' | 'TEAM_2';

export type GameStatus =
  | 'LOBBY'
  | 'TURN_READY'
  | 'DRAWING'
  | 'TURN_RESULT'
  | 'GAME_OVER';

export type TurnPhase = 'TURN_READY' | 'DRAWING' | 'TURN_RESULT';

export type TurnOutcome = 'GUESSED' | 'TIMEOUT' | 'SKIPPED';

export type ClientRole = 'HOST' | 'PLAYER';

export interface ApiErrorBody {
  code: string;
  message: string;
}

export interface NetworkInfo {
  detectedIp: string;
  suggestedJoinBaseUrl: string;
}

export interface AppSettings {
  turnDurationSeconds: number;
  maxRounds: number;
  team1Name: string;
  team2Name: string;
  soundEnabled: boolean;
  customBaseUrl: string | null;
}

export interface GameSettingsSnapshot {
  turnDurationSeconds: number;
  maxRounds: number;
  team1Name: string;
  team2Name: string;
  soundEnabled: boolean;
  customBaseUrl?: string | null;
}

export interface PlayerInfo {
  id: string;
  name: string;
  team: Team;
  connected: boolean;
  joinOrder: number;
}

export interface ActiveTurn {
  turnId: string;
  roundNumber: number;
  turnNumber: number;
  team: Team;
  drawerId: string;
  drawerName: string;
  phase: TurnPhase;
  durationSeconds: number;
  remainingSeconds: number;
  endsAtEpochMs: number | null;
  outcome: TurnOutcome | null;
  revealedWord: string | null;
}

export interface NextDrawerInfo {
  team: Team;
  playerId: string;
  playerName: string;
}

export interface GameSnapshot {
  roomCode: string;
  status: GameStatus;
  settings: GameSettingsSnapshot;
  currentRound: number;
  scores: Record<Team, number>;
  teams: Record<Team, PlayerInfo[]>;
  activeTurn: ActiveTurn | null;
  nextDrawer: NextDrawerInfo | null;
}

export interface CreateGameResponse {
  gameId: string;
  roomCode: string;
  hostToken: string;
  state: GameSnapshot;
}

export interface JoinPlayerRequest {
  name: string;
  team: Team;
}

export interface JoinPlayerResponse {
  playerId: string;
  playerToken: string;
  name: string;
  team: Team;
  roomCode: string;
}

// Canvas & Drawing Types (4:3 normalized [0..1])
export interface NormalizedPoint {
  x: number;
  y: number;
}

export interface Stroke {
  strokeId: string;
  color: string;
  size: number;
  isEraser: boolean;
  points: NormalizedPoint[];
}

export interface StrokeStartPayload {
  strokeId: string;
  color: string;
  size: number;
  isEraser: boolean;
  point: NormalizedPoint;
}

export interface StrokePointsPayload {
  strokeId: string;
  points: NormalizedPoint[];
}

export interface StrokeEndPayload {
  strokeId: string;
}

export interface CanvasSyncPayload {
  strokes: Stroke[];
}

export interface TimerTickPayload {
  remainingSeconds: number;
  endsAtEpochMs: number;
}

export interface DrawerSecretWordPayload {
  turnId: string;
  word: string;
  category: string;
}

export interface TurnFinishedPayload {
  outcome: TurnOutcome;
  revealedWord: string;
  awardedTeam: Team | null;
  scores: Record<Team, number>;
}

export interface WsEnvelope<T = unknown> {
  type: string;
  payload: T;
}

export type ServerWsEvent =
  | { type: 'GAME_STATE_UPDATED'; payload: GameSnapshot }
  | { type: 'TIMER_TICK'; payload: TimerTickPayload }
  | { type: 'DRAWER_SECRET_WORD'; payload: DrawerSecretWordPayload }
  | { type: 'STROKE_START'; payload: StrokeStartPayload }
  | { type: 'STROKE_POINTS'; payload: StrokePointsPayload }
  | { type: 'STROKE_END'; payload: StrokeEndPayload }
  | { type: 'CANVAS_CLEAR'; payload: Record<string, never> }
  | { type: 'CANVAS_SYNC'; payload: CanvasSyncPayload }
  | { type: 'TURN_FINISHED'; payload: TurnFinishedPayload }
  | { type: 'ERROR'; payload: ApiErrorBody }
  | { type: 'PONG'; payload: Record<string, never> };

export type ClientWsEvent =
  | { type: 'START_DRAWING'; payload: Record<string, never> }
  | { type: 'MARK_GUESSED'; payload: Record<string, never> }
  | { type: 'STROKE_START'; payload: StrokeStartPayload }
  | { type: 'STROKE_POINTS'; payload: StrokePointsPayload }
  | { type: 'STROKE_END'; payload: StrokeEndPayload }
  | { type: 'CANVAS_UNDO'; payload: Record<string, never> }
  | { type: 'CANVAS_CLEAR'; payload: Record<string, never> }
  | { type: 'PING'; payload: Record<string, never> };
