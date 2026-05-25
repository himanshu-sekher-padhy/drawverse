import {
  DEFAULT_ROUNDS,
  DEFAULT_ROUND_DURATION,
  DEFAULT_WORD_CHOICES,
  Difficulty,
  MAX_PLAYERS,
  MIN_PLAYERS,
  PlayerRole,
  ROOM_CODE_LENGTH,
  RoomState,
  RoundPhase,
  buildHintDisplay,
} from "@drawverse/shared";
import type {
  CanvasState,
  GamePublicState,
  PlayerLifecycleEvent,
  RoomSettings,
  RoomSnapshot,
} from "@drawverse/shared";
import { v4 as uuidv4 } from "uuid";

export function generateRoomCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export function defaultSettings(
  partial?: Partial<RoomSettings>,
): RoomSettings {
  return {
    rounds: partial?.rounds ?? DEFAULT_ROUNDS,
    maxPlayers: Math.min(
      partial?.maxPlayers ?? MAX_PLAYERS,
      MAX_PLAYERS,
    ),
    roundDuration: partial?.roundDuration ?? DEFAULT_ROUND_DURATION,
    difficulty: partial?.difficulty ?? Difficulty.MEDIUM,
    privateRoom: partial?.privateRoom ?? false,
    hintsEnabled: partial?.hintsEnabled ?? true,
    wordChoices: partial?.wordChoices ?? DEFAULT_WORD_CHOICES,
  };
}

export interface InternalPlayer {
  id: string;
  username: string;
  avatar: string | null;
  role: PlayerRole;
  score: number;
  isHost: boolean;
  isReady: boolean;
  isConnected: boolean;
  socketIds: Set<string>;
  disconnectedAt: Date | null;
}

export interface InternalGameState {
  phase: RoundPhase | null;
  currentWord: string | null;
  wordOptions: string[];
  hintLettersRevealed: number;
  timerEndsAt: number | null;
  correctGuesserIds: Set<string>;
  correctOrder: string[];
  drawerOrder: string[];
  drawerTurnIndex: number;
  roundScores: Record<string, number>;
  chatMessages: import("@drawverse/shared").ChatMessage[];
}

export function emptyGameState(): InternalGameState {
  return {
    phase: null,
    currentWord: null,
    wordOptions: [],
    hintLettersRevealed: 0,
    timerEndsAt: null,
    correctGuesserIds: new Set(),
    correctOrder: [],
    drawerOrder: [],
    drawerTurnIndex: 0,
    roundScores: {},
    chatMessages: [],
  };
}

export interface InternalRoom {
  id: string;
  code: string;
  name: string;
  hostId: string;
  hostUsername: string;
  players: Map<string, InternalPlayer>;
  drawerId: string | null;
  settings: RoomSettings;
  state: RoomState;
  scoreboard: Record<string, number>;
  canvasState: CanvasState;
  game: InternalGameState;
  round: number;
  version: number;
  createdAt: Date;
}

export function toGamePublicState(room: InternalRoom): GamePublicState {
  const g = room.game;
  return {
    phase: g.phase,
    round: room.round,
    totalRounds: room.settings.rounds,
    timerEndsAt: g.timerEndsAt ? new Date(g.timerEndsAt).toISOString() : null,
    hint:
      g.currentWord && g.phase && g.phase !== RoundPhase.WORD_CHOICE
        ? buildHintDisplay(g.currentWord, g.hintLettersRevealed)
        : g.phase === RoundPhase.WORD_CHOICE
          ? null
          : null,
    wordLength: g.currentWord?.replace(/\s/g, "").length ?? 0,
    revealedWord:
      g.phase === RoundPhase.REVEAL || g.phase === RoundPhase.LEADERBOARD
        ? g.currentWord
        : null,
    drawerId: room.drawerId,
    correctPlayerIds: [...g.correctGuesserIds],
    roundScores: { ...g.roundScores },
  };
}

export interface RoomMutationResult {
  snapshot: RoomSnapshot;
  lifecycles?: PlayerLifecycleEvent[];
  lobbyChanged?: boolean;
  roomClosed?: { roomId: string; reason: "empty" | "host_left" | "finished" | "kicked" };
}

export function bumpVersion(room: InternalRoom): void {
  room.version += 1;
}

export function emptyCanvasState(): CanvasState {
  return { strokes: [], revision: 0 };
}

export function toSnapshot(room: InternalRoom): RoomSnapshot {
  return {
    id: room.id,
    code: room.code,
    hostId: room.hostId,
    players: Array.from(room.players.values()).map((p) => ({
      id: p.id,
      username: p.username,
      avatar: p.avatar,
      role: p.role,
      score: p.score,
      isHost: p.isHost,
      isReady: p.isReady,
      isConnected: p.isConnected,
      disconnectedAt: p.disconnectedAt?.toISOString() ?? null,
    })),
    drawerId: room.drawerId,
    settings: room.settings,
    state: room.state,
    scoreboard: { ...room.scoreboard },
    canvasState: { ...room.canvasState, strokes: [...room.canvasState.strokes] },
    round: room.round,
    version: room.version,
    createdAt: room.createdAt.toISOString(),
    game: toGamePublicState(room),
  };
}

export function createLifecycle(
  action: PlayerLifecycleEvent["action"],
  room: InternalRoom,
  player: InternalPlayer,
  meta?: PlayerLifecycleEvent["meta"],
): PlayerLifecycleEvent {
  return {
    action,
    roomId: room.id,
    playerId: player.id,
    username: player.username,
    timestamp: new Date().toISOString(),
    meta,
  };
}

export function createInternalRoom(
  hostId: string,
  hostUsername: string,
  hostAvatar: string | null,
  settings?: Partial<RoomSettings>,
  roomName?: string,
): InternalRoom {
  const id = uuidv4();
  const code = generateRoomCode();
  const roomSettings = defaultSettings(settings);
  const room: InternalRoom = {
    id,
    code,
    name: roomName?.trim() || `${hostUsername}'s Room`,
    hostId,
    hostUsername,
    players: new Map(),
    drawerId: null,
    settings: roomSettings,
    state: RoomState.CREATED,
    scoreboard: {},
    canvasState: emptyCanvasState(),
    game: emptyGameState(),
    round: 0,
    version: 1,
    createdAt: new Date(),
  };
  room.players.set(hostId, {
    id: hostId,
    username: hostUsername,
    avatar: hostAvatar,
    role: PlayerRole.GUESSER,
    score: 0,
    isHost: true,
    isReady: false,
    isConnected: true,
    socketIds: new Set(),
    disconnectedAt: null,
  });
  room.state = RoomState.WAITING;
  return room;
}

export function canStartGame(room: InternalRoom): boolean {
  const connected = Array.from(room.players.values()).filter(
    (p) => p.isConnected && p.role !== PlayerRole.SPECTATOR,
  );
  return (
    room.state === RoomState.WAITING &&
    connected.length >= MIN_PLAYERS &&
    connected.every((p) => p.isReady || p.isHost)
  );
}

export function attachSocket(player: InternalPlayer, socketId: string): void {
  player.socketIds.add(socketId);
  player.isConnected = true;
  player.disconnectedAt = null;
}

export function detachSocket(player: InternalPlayer, socketId: string): boolean {
  player.socketIds.delete(socketId);
  return player.socketIds.size === 0;
}
