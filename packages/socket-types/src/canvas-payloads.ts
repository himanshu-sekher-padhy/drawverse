import type { CanvasCommand, FillPacket, StrokePacket } from "@drawverse/shared";

export interface DrawPayload {
  roomId: string;
  data: StrokePacket;
}

export interface DrawBatchPayload {
  roomId: string;
  strokes: StrokePacket[];
}

export interface ErasePayload {
  roomId: string;
  data: StrokePacket;
}

export interface FillPayload {
  roomId: string;
  data: FillPacket;
}

export interface CanvasActionPayload {
  roomId: string;
}

export interface CanvasStrokesPayload {
  roomId: string;
  revision: number;
  strokes: CanvasCommand[];
  fromRevision: number;
}

export interface CanvasDiffPayload {
  roomId: string;
  diff: {
    revision: number;
    strokes: CanvasCommand[];
    cleared?: boolean;
  };
}

export interface CanvasClearPayload {
  roomId: string;
  revision: number;
}

export interface CanvasUndoRedoPayload {
  roomId: string;
  revision: number;
  strokeIds: string[];
}
