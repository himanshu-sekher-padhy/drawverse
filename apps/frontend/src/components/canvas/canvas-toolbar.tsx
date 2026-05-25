"use client";

import { DrawTool } from "@drawverse/shared";
import { Button } from "@/components/ui/button";
import { clsx } from "clsx";

const COLORS = [
  "#1e293b",
  "#dc2626",
  "#ea580c",
  "#ca8a04",
  "#16a34a",
  "#2563eb",
  "#9333ea",
  "#db2777",
];

interface CanvasToolbarProps {
  canDraw: boolean;
  tool: DrawTool;
  color: string;
  brush: number;
  onToolChange: (t: DrawTool) => void;
  onColorChange: (c: string) => void;
  onBrushChange: (b: number) => void;
  onUndo: () => void;
  onRedo: () => void;
  onClear: () => void;
}

export function CanvasToolbar({
  canDraw,
  tool,
  color,
  brush,
  onToolChange,
  onColorChange,
  onBrushChange,
  onUndo,
  onRedo,
  onClear,
}: CanvasToolbarProps) {
  if (!canDraw) {
    return (
      <p className="text-sm text-slate-500 text-center py-2">
        Watch the drawer — you can guess when the round starts
      </p>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-3 p-3 glass rounded-xl">
      <div className="flex gap-1">
        {(
          [
            [DrawTool.PEN, "Pen"],
            [DrawTool.ERASER, "Eraser"],
            [DrawTool.FILL, "Fill"],
          ] as const
        ).map(([t, label]) => (
          <button
            key={t}
            type="button"
            onClick={() => onToolChange(t)}
            className={clsx(
              "px-3 py-1.5 rounded-lg text-sm font-medium transition-colors",
              tool === t
                ? "bg-brand-600 text-white"
                : "text-slate-400 hover:bg-slate-700/50",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="flex gap-1">
        {COLORS.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => onColorChange(c)}
            className={clsx(
              "w-7 h-7 rounded-full border-2 transition-transform",
              color === c ? "border-white scale-110" : "border-transparent",
            )}
            style={{ backgroundColor: c }}
          />
        ))}
      </div>

      <label className="flex items-center gap-2 text-sm text-slate-400">
        Size
        <input
          type="range"
          min={2}
          max={32}
          value={brush}
          onChange={(e) => onBrushChange(Number(e.target.value))}
          className="w-24"
        />
      </label>

      <div className="flex gap-1 ml-auto">
        <Button variant="ghost" size="sm" onClick={onUndo}>
          Undo
        </Button>
        <Button variant="ghost" size="sm" onClick={onRedo}>
          Redo
        </Button>
        <Button variant="secondary" size="sm" onClick={onClear}>
          Clear
        </Button>
      </div>
    </div>
  );
}
