import { create } from "zustand";
import { SocketEvents } from "@drawverse/socket-types";
import type { PlayerLifecyclePayload } from "@drawverse/socket-types";
import type {
  RoomSettings,
  RoomSnapshot,
  PublicRoomListing,
} from "@drawverse/shared";
import { useSocketStore } from "./socket-store";
import { useCanvasStore } from "./canvas-store";
import { useGameStore } from "./game-store";

const MAX_ACTIVITY = 50;

interface RoomState {
  room: RoomSnapshot | null;
  publicRooms: PublicRoomListing[];
  lifecycleLog: PlayerLifecyclePayload[];
  isLoading: boolean;
  error: string | null;
  roomClosedReason: string | null;
  applyRoomUpdate: (room: RoomSnapshot) => void;
  setPublicRooms: (rooms: PublicRoomListing[]) => void;
  setError: (error: string | null) => void;
  addLifecycleEvent: (event: PlayerLifecyclePayload) => void;
  handleRoomClosed: (payload: { roomId: string; reason: string }) => void;
  clearRoom: () => void;
  createRoom: (
    settings?: Partial<RoomSettings>,
    roomName?: string,
  ) => Promise<RoomSnapshot>;
  joinRoom: (opts: {
    roomId?: string;
    roomCode?: string;
    asSpectator?: boolean;
  }) => Promise<RoomSnapshot>;
  syncRoom: (roomId: string) => Promise<RoomSnapshot>;
  leaveRoom: () => Promise<void>;
  setReady: (ready: boolean) => Promise<void>;
  kickPlayer: (playerId: string, reason?: string) => Promise<void>;
  fetchPublicRooms: () => Promise<void>;
  listRoomsSocket: () => Promise<PublicRoomListing[]>;
}

function emitWithAck<T>(event: string, payload?: unknown): Promise<T> {
  const socket = useSocketStore.getState().socket;
  if (!socket?.connected) {
    return Promise.reject(new Error("Not connected to server"));
  }
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Request timed out")), 15000);
    socket.emit(event, payload, (response: T & { message?: string }) => {
      clearTimeout(timeout);
      if (
        response &&
        typeof response === "object" &&
        "message" in response &&
        !("room" in response) &&
        !("rooms" in response) &&
        !("ok" in response)
      ) {
        reject(new Error((response as { message: string }).message));
      } else {
        resolve(response);
      }
    });
  });
}

export const useRoomStore = create<RoomState>((set, get) => ({
  room: null,
  publicRooms: [],
  lifecycleLog: [],
  isLoading: false,
  error: null,
  roomClosedReason: null,

  applyRoomUpdate(room) {
    const current = get().room;
    if (
      current &&
      current.id === room.id &&
      room.version < current.version
    ) {
      return;
    }
    set({ room, error: null, roomClosedReason: null });
    useCanvasStore.setState({
      revision: room.canvasState.revision,
      strokes: room.canvasState.strokes,
    });
  },

  setPublicRooms(rooms) {
    set({ publicRooms: rooms });
  },

  setError(error) {
    set({ error });
  },

  addLifecycleEvent(event) {
    set((state) => ({
      lifecycleLog: [event, ...state.lifecycleLog].slice(0, MAX_ACTIVITY),
    }));
  },

  handleRoomClosed(payload) {
    const room = get().room;
    if (room?.id === payload.roomId) {
      set({
        room: null,
        roomClosedReason: payload.reason,
      });
    }
  },

  clearRoom() {
    set({ room: null, lifecycleLog: [], roomClosedReason: null });
  },

  async createRoom(settings, roomName) {
    set({ isLoading: true, error: null, lifecycleLog: [] });
    try {
      const res = await emitWithAck<{ room: RoomSnapshot }>(
        SocketEvents.CREATE_ROOM,
        { settings, roomName },
      );
      set({ room: res.room });
      return res.room;
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Failed to create room";
      set({ error: msg });
      throw e;
    } finally {
      set({ isLoading: false });
    }
  },

  async joinRoom(opts) {
    set({ isLoading: true, error: null });
    try {
      const res = await emitWithAck<{ room: RoomSnapshot }>(
        SocketEvents.JOIN_ROOM,
        opts,
      );
      set({ room: res.room, roomClosedReason: null });
      return res.room;
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Failed to join room";
      set({ error: msg });
      throw e;
    } finally {
      set({ isLoading: false });
    }
  },

  async syncRoom(roomId) {
    const res = await emitWithAck<{ room: RoomSnapshot }>(
      SocketEvents.SYNC_ROOM,
      { roomId },
    );
    get().applyRoomUpdate(res.room);
    return res.room;
  },

  async leaveRoom() {
    const room = get().room;
    if (!room) return;
    try {
      await emitWithAck(SocketEvents.LEAVE_ROOM, { roomId: room.id });
      set({ room: null, lifecycleLog: [] });
      useCanvasStore.getState().reset();
      useGameStore.getState().reset();
    } catch (e) {
      set({
        error: e instanceof Error ? e.message : "Failed to leave room",
      });
    }
  },

  async setReady(ready) {
    const room = get().room;
    if (!room) return;
    const res = await emitWithAck<{ room: RoomSnapshot }>(
      SocketEvents.SET_READY,
      { roomId: room.id, ready },
    );
    get().applyRoomUpdate(res.room);
  },

  async kickPlayer(playerId, reason) {
    const room = get().room;
    if (!room) return;
    await emitWithAck(SocketEvents.KICK_PLAYER, {
      roomId: room.id,
      playerId,
      reason,
    });
  },

  async fetchPublicRooms() {
    const { api } = await import("@/lib/api");
    const data = await api.getPublicRooms();
    set({ publicRooms: data.rooms as PublicRoomListing[] });
  },

  async listRoomsSocket() {
    const res = await emitWithAck<{ rooms: PublicRoomListing[] }>(
      SocketEvents.LIST_ROOMS,
    );
    set({ publicRooms: res.rooms });
    return res.rooms;
  },
}));
