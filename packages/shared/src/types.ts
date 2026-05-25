import type { Difficulty, PlayerRole, RoomState } from "./enums";
import type { GamePublicState } from "./game";

export interface RoomSettings {
  rounds: number;
  maxPlayers: number;
  roundDuration: number;
  difficulty: Difficulty;
  privateRoom: boolean;
  hintsEnabled: boolean;
  wordChoices: number;
}

export interface RoomPlayer {
  id: string;
  username: string;
  avatar: string | null;
  role: PlayerRole;
  score: number;
  isHost: boolean;
  isReady: boolean;
  isConnected: boolean;
  disconnectedAt?: string | null;
}

import type { CanvasCommand } from "./canvas";

export interface CanvasState {
  strokes: CanvasCommand[];
  revision: number;
}

export interface RoomSnapshot {
  id: string;
  code: string;
  hostId: string;
  players: RoomPlayer[];
  drawerId: string | null;
  settings: RoomSettings;
  state: RoomState;
  scoreboard: Record<string, number>;
  canvasState: CanvasState;
  round: number;
  version: number;
  createdAt: string;
  game: GamePublicState;
}

export interface PublicRoomListing {
  id: string;
  code: string;
  name: string;
  hostUsername: string;
  playerCount: number;
  maxPlayers: number;
  state: RoomState;
  difficulty: Difficulty;
  isPrivate: boolean;
}

export type PlayerLifecycleAction =
  | "joined"
  | "left"
  | "disconnected"
  | "reconnected"
  | "kicked"
  | "host_changed"
  | "role_changed";

export interface PlayerLifecycleEvent {
  action: PlayerLifecycleAction;
  roomId: string;
  playerId: string;
  username: string;
  timestamp: string;
  meta?: {
    newHostId?: string;
    newHostUsername?: string;
    reason?: string;
    role?: PlayerRole;
  };
}
