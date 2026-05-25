import { create } from "zustand";
import { io, Socket } from "socket.io-client";
import { SocketEvents } from "@drawverse/socket-types";
import type {
  CanvasClearPayload,
  CanvasDiffPayload,
  CanvasStrokesPayload,
  ChatMessagePayload,
  GameEndPayload,
  GameTimerPayload,
  HintUpdatePayload,
  LobbyUpdatePayload,
  PlayerLifecyclePayload,
  RoomClosedPayload,
  RoundEndPayload,
  SessionRestoredPayload,
  WordOptionsPayload,
} from "@drawverse/socket-types";
import type { RoomSnapshot } from "@drawverse/shared";
import { useCanvasStore } from "./canvas-store";
import { useGameStore } from "./game-store";
import { useRoomStore } from "./room-store";

const WS_URL = process.env.NEXT_PUBLIC_WS_URL ?? "http://localhost:4000";

interface SocketState {
  socket: Socket | null;
  isConnected: boolean;
  connect: (token: string) => void;
  disconnect: () => void;
  authenticate: (token: string) => void;
}

export const useSocketStore = create<SocketState>((set, get) => ({
  socket: null,
  isConnected: false,

  connect(token) {
    const existing = get().socket;
    if (existing?.connected) {
      existing.emit(SocketEvents.AUTHENTICATE, { token });
      return;
    }
    if (existing) {
      existing.removeAllListeners();
      existing.disconnect();
    }

    const socket = io(WS_URL, {
      auth: { token },
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
    });

    socket.on("connect", () => {
      set({ isConnected: true });
      socket.emit(SocketEvents.AUTHENTICATE, { token });
    });

    socket.on("disconnect", () => {
      set({ isConnected: false });
    });

    socket.io.on("reconnect", () => {
      socket.emit(SocketEvents.AUTHENTICATE, { token });
      const room = useRoomStore.getState().room;
      if (room) {
        useRoomStore.getState().syncRoom(room.id);
      }
    });

    socket.on(SocketEvents.ROOM_UPDATE, (payload: { room: RoomSnapshot }) => {
      useRoomStore.getState().applyRoomUpdate(payload.room);
      const cs = payload.room.canvasState;
      useCanvasStore.setState({
        revision: cs.revision,
        strokes: cs.strokes,
      });
    });

    socket.on(SocketEvents.CANVAS_STROKES, (payload: CanvasStrokesPayload) => {
      useCanvasStore.getState().applyStrokes(
        payload.strokes,
        payload.revision,
      );
    });

    socket.on(SocketEvents.CANVAS_DIFF, (payload: CanvasDiffPayload) => {
      useCanvasStore.getState().applyDiff(payload.diff);
    });

    socket.on(SocketEvents.CLEAR_CANVAS, (payload: CanvasClearPayload) => {
      useCanvasStore.getState().clear(payload.revision);
    });

    socket.on(
      SocketEvents.UNDO,
      (payload: { roomId: string; revision: number; strokeIds: string[] }) => {
        useCanvasStore.getState().removeStrokeIds(
          payload.strokeIds,
          payload.revision,
        );
      },
    );

    socket.on(
      SocketEvents.REDO,
      (payload: CanvasStrokesPayload) => {
        useCanvasStore.getState().applyStrokes(
          payload.strokes,
          payload.revision,
        );
      },
    );

    socket.on(SocketEvents.PLAYER_LIFECYCLE, (event: PlayerLifecyclePayload) => {
      useRoomStore.getState().addLifecycleEvent(event);
    });

    socket.on(SocketEvents.LOBBY_UPDATE, (payload: LobbyUpdatePayload) => {
      useRoomStore.getState().setPublicRooms(payload.rooms);
    });

    socket.on(SocketEvents.ROOM_CLOSED, (payload: RoomClosedPayload) => {
      useRoomStore.getState().handleRoomClosed(payload);
    });

    socket.on(SocketEvents.SESSION_RESTORED, (payload: SessionRestoredPayload) => {
      if (payload.room) {
        useRoomStore.getState().applyRoomUpdate(payload.room);
      }
    });

    socket.on(SocketEvents.WORD_OPTIONS, (p: WordOptionsPayload) => {
      useGameStore.getState().setWordOptions(p);
    });

    socket.on(SocketEvents.GAME_TIMER, (p: GameTimerPayload) => {
      useGameStore.getState().setTimer(p);
    });

    socket.on(SocketEvents.HINT_UPDATE, (p: HintUpdatePayload) => {
      useGameStore.getState().setHint(p.hint);
    });

    socket.on(SocketEvents.CHAT_MESSAGE, (p: ChatMessagePayload) => {
      useGameStore.getState().addChatMessage(p.message);
    });

    socket.on(SocketEvents.ROUND_END, (p: RoundEndPayload) => {
      useGameStore.getState().setRoundEnd(p);
    });

    socket.on(SocketEvents.GAME_END, (p: GameEndPayload) => {
      useGameStore.getState().setGameEnd(p);
    });

    socket.on(SocketEvents.ERROR, (payload: { message: string }) => {
      useRoomStore.getState().setError(payload.message);
    });

    set({ socket });
  },

  disconnect() {
    const socket = get().socket;
    if (socket) {
      socket.removeAllListeners();
      socket.disconnect();
    }
    set({ socket: null, isConnected: false });
  },

  authenticate(token) {
    get().socket?.emit(SocketEvents.AUTHENTICATE, { token });
  },
}));
