"use client";

import { useCallback, useEffect, useRef } from "react";
import {
  CanvasCommand,
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  DrawTool,
  FillPacket,
} from "@drawverse/shared";
import { SocketEvents } from "@drawverse/socket-types";
import { renderAllStrokes, renderStroke } from "@/lib/canvas-renderer";
import { StrokeBatcher } from "@/lib/stroke-batcher";
import { useCanvasStore } from "@/stores/canvas-store";
import { useSocketStore } from "@/stores/socket-store";

interface DrawingCanvasProps {
  roomId: string;
  canDraw: boolean;
}

export function DrawingCanvas({ roomId, canDraw }: DrawingCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const batcherRef = useRef<StrokeBatcher | null>(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);

  const strokes = useCanvasStore((s) => s.strokes);
  const revision = useCanvasStore((s) => s.revision);
  const tool = useCanvasStore((s) => s.tool);
  const color = useCanvasStore((s) => s.color);
  const brush = useCanvasStore((s) => s.brush);
  const emitDrawBatch = useCanvasStore((s) => s.emitDrawBatch);

  const getPoint = useCallback((e: PointerEvent, canvas: HTMLCanvasElement) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  }, []);

  const repaint = useCallback((cmds: CanvasCommand[]) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!ctx || !canvas) return;
    renderAllStrokes(ctx, cmds, CANVAS_WIDTH, CANVAS_HEIGHT);
  }, []);

  useEffect(() => {
    batcherRef.current = new StrokeBatcher((batch) => {
      emitDrawBatch(roomId, batch);
    });
    return () => {
      batcherRef.current?.dispose();
      batcherRef.current = null;
    };
  }, [roomId, emitDrawBatch]);

  useEffect(() => {
    repaint(strokes);
  }, [strokes, revision, repaint]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !canDraw) return;

    const onDown = (e: PointerEvent) => {
      const ptr = getPoint(e, canvas);
      if (tool === DrawTool.FILL) {
        const fill: FillPacket = {
          id: crypto.randomUUID(),
          x: ptr.x,
          y: ptr.y,
          color,
          tool: DrawTool.FILL,
        };
        const ctx = canvas.getContext("2d");
        if (ctx) renderStroke(ctx, fill);
        useSocketStore.getState().socket?.emit(SocketEvents.FILL, {
          roomId,
          data: fill,
        });
        return;
      }
      drawingRef.current = true;
      lastPointRef.current = ptr;
      canvas.setPointerCapture(e.pointerId);
    };

    const onMove = (e: PointerEvent) => {
      if (!drawingRef.current || !lastPointRef.current) return;
      const ptr = getPoint(e, canvas);
      const from = lastPointRef.current;
      const segment = {
        x1: from.x,
        y1: from.y,
        x2: ptr.x,
        y2: ptr.y,
        color: tool === DrawTool.ERASER ? "#000000" : color,
        brush,
        tool: tool === DrawTool.ERASER ? DrawTool.ERASER : DrawTool.PEN,
      };
      const ctx = canvas.getContext("2d");
      if (ctx) {
        renderStroke(ctx, { ...segment, id: "_local" });
      }
      batcherRef.current?.push(segment);
      lastPointRef.current = ptr;
    };

    const onUp = (e: PointerEvent) => {
      drawingRef.current = false;
      lastPointRef.current = null;
      batcherRef.current?.flushNow();
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    };

    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointerleave", onUp);

    return () => {
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointerleave", onUp);
    };
  }, [canDraw, tool, color, brush, roomId, getPoint]);

  return (
    <div className="rounded-2xl overflow-hidden border border-slate-700/50 shadow-xl bg-white max-w-full">
      <canvas
        ref={canvasRef}
        width={CANVAS_WIDTH}
        height={CANVAS_HEIGHT}
        className="w-full h-auto touch-none"
        style={{ maxWidth: "100%", aspectRatio: `${CANVAS_WIDTH}/${CANVAS_HEIGHT}` }}
      />
    </div>
  );
}
