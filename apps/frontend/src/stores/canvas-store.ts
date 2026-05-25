import { create } from "zustand";
import {
  CanvasCommand,
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  DrawTool,
  StrokePacket,
} from "@drawverse/shared";
import { SocketEvents } from "@drawverse/socket-types";
import type { CanvasStrokesPayload, CanvasDiffPayload } from "@drawverse/socket-types";
import { useSocketStore } from "./socket-store";

interface CanvasState {
  revision: number;
  strokes: CanvasCommand[];
  canDraw: boolean;
  tool: DrawTool;
  color: string;
  brush: number;
  setCanDraw: (v: boolean) => void;
  setTool: (t: DrawTool) => void;
  setColor: (c: string) => void;
  setBrush: (b: number) => void;
  applyStrokes: (strokes: CanvasCommand[], revision: number) => void;
  applyDiff: (diff: CanvasDiffPayload["diff"]) => void;
  removeStrokeIds: (ids: string[], revision: number) => void;
  clear: (revision: number) => void;
  reset: () => void;
  emitDrawBatch: (roomId: string, strokes: StrokePacket[]) => void;
  emitErase: (roomId: string, stroke: StrokePacket) => void;
  emitClear: (roomId: string) => void;
  emitUndo: (roomId: string) => void;
  emitRedo: (roomId: string) => void;
  requestSync: (roomId: string, sinceRevision: number) => void;
}

export const useCanvasStore = create<CanvasState>((set, get) => ({
  revision: 0,
  strokes: [],
  canDraw: false,
  tool: DrawTool.PEN,
  color: "#1e293b",
  brush: 6,

  setCanDraw(v) {
    set({ canDraw: v });
  },

  setTool(t) {
    set({ tool: t });
  },

  setColor(c) {
    set({ color: c });
  },

  setBrush(b) {
    set({ brush: b });
  },

  applyStrokes(strokes, revision) {
    set((s) => {
      if (revision < s.revision) return s;
      const ids = new Set(s.strokes.map((x) => x.id));
      const novel = strokes.filter((x) => !ids.has(x.id));
      return {
        revision,
        strokes: [...s.strokes, ...novel],
      };
    });
  },

  applyDiff(diff) {
    if (diff.cleared) {
      set({ revision: diff.revision, strokes: [] });
      return;
    }
    if (diff.revision < get().revision) return;
    set((s) => ({
      revision: diff.revision,
      strokes:
        diff.strokes.length > 0
          ? [...s.strokes, ...diff.strokes.filter(
              (ns) => !s.strokes.some((ex) => ex.id === ns.id),
            )]
          : s.strokes,
    }));
  },

  removeStrokeIds(ids, revision) {
    const idSet = new Set(ids);
    set((s) => ({
      revision,
      strokes: s.strokes.filter((st) => !idSet.has(st.id)),
    }));
  },

  clear(revision) {
    set({ revision, strokes: [] });
  },

  reset() {
    set({ revision: 0, strokes: [], canDraw: false });
  },

  emitDrawBatch(roomId, strokes) {
    const socket = useSocketStore.getState().socket;
    if (!socket?.connected || strokes.length === 0) return;
    socket.emit(SocketEvents.DRAW_BATCH, { roomId, strokes });
  },

  emitErase(roomId, stroke) {
    const socket = useSocketStore.getState().socket;
    socket?.emit(SocketEvents.ERASE, { roomId, data: stroke });
  },

  emitClear(roomId) {
    const socket = useSocketStore.getState().socket;
    socket?.emit(SocketEvents.CLEAR_CANVAS, { roomId });
  },

  emitUndo(roomId) {
    const socket = useSocketStore.getState().socket;
    socket?.emit(SocketEvents.UNDO, { roomId });
  },

  emitRedo(roomId) {
    const socket = useSocketStore.getState().socket;
    socket?.emit(SocketEvents.REDO, { roomId });
  },

  requestSync(roomId, sinceRevision) {
    const socket = useSocketStore.getState().socket;
    socket?.emit(SocketEvents.SYNC_ROOM, { roomId, sinceRevision });
  },
}));

export { CANVAS_WIDTH, CANVAS_HEIGHT };
