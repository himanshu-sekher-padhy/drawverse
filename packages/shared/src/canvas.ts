export enum DrawTool {
  PEN = "pen",
  ERASER = "eraser",
  FILL = "fill",
}

/** Single stroke segment — never sync full canvas bitmap */
export interface StrokePacket {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  brush: number;
  tool: DrawTool;
  playerId?: string;
  ts?: number;
}

export interface FillPacket {
  id: string;
  x: number;
  y: number;
  color: string;
  tool: DrawTool.FILL;
  playerId?: string;
  ts?: number;
}

export type CanvasCommand = StrokePacket | FillPacket;

export interface CanvasDiff {
  revision: number;
  strokes: CanvasCommand[];
  cleared?: boolean;
}

export const CANVAS_THROTTLE_MS = 16;
export const STROKE_BATCH_MAX = 24;
export const MAX_STROKES_PER_SECOND = 120;
export const CANVAS_WIDTH = 800;
export const CANVAS_HEIGHT = 480;
