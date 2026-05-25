import type {
  PlayerLifecycleEvent,
  PublicRoomListing,
  RoomSettings,
  RoomSnapshot,
} from "@drawverse/shared";

export interface CreateRoomPayload {
  settings?: Partial<RoomSettings>;
  roomName?: string;
}

export interface JoinRoomPayload {
  roomId?: string;
  roomCode?: string;
  asSpectator?: boolean;
}

export interface LeaveRoomPayload {
  roomId: string;
}

export interface SyncRoomPayload {
  roomId: string;
  /** Client's last known canvas revision for diff sync */
  sinceRevision?: number;
}

export interface GetRoomPayload {
  roomId?: string;
  roomCode?: string;
}

export interface AuthenticatePayload {
  token: string;
}

export interface RoomUpdatePayload {
  room: RoomSnapshot;
}

export interface ListRoomsPayload {
  rooms: PublicRoomListing[];
}

export interface LobbyUpdatePayload {
  rooms: PublicRoomListing[];
}

export interface RoomClosedPayload {
  roomId: string;
  reason: "empty" | "host_left" | "finished" | "kicked";
}

export interface SetReadyPayload {
  roomId: string;
  ready: boolean;
}

export interface UpdateSettingsPayload {
  roomId: string;
  settings?: Partial<RoomSettings>;
}

export interface StartGamePayload {
  roomId: string;
}

export interface KickPlayerPayload {
  roomId: string;
  playerId: string;
  reason?: string;
}

export interface MutePlayerPayload {
  roomId: string;
  playerId: string;
  durationMs?: number;
}

export interface PlayerLifecyclePayload extends PlayerLifecycleEvent {}

export interface SessionRestoredPayload {
  roomId: string | null;
  room: RoomSnapshot | null;
}

export interface SocketErrorPayload {
  message: string;
  code?: string;
}

export interface AuthResponsePayload {
  user: {
    id: string;
    username: string;
    email: string | null;
    avatar: string | null;
    xp: number;
    level: number;
    isGuest: boolean;
  };
  accessToken: string;
  refreshToken: string;
}
