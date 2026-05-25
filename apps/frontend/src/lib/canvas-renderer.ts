import {
  CanvasCommand,
  DrawTool,
  FillPacket,
  StrokePacket,
} from "@drawverse/shared";

/** Render stroke packets to a 2D context (used with Fabric canvas lower-level ctx) */
export function renderStroke(
  ctx: CanvasRenderingContext2D,
  cmd: CanvasCommand,
) {
  if (cmd.tool === DrawTool.FILL) {
    renderFill(ctx, cmd as FillPacket);
    return;
  }
  const stroke = cmd as StrokePacket;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = stroke.brush;

  if (stroke.tool === DrawTool.ERASER) {
    ctx.globalCompositeOperation = "destination-out";
    ctx.strokeStyle = "rgba(0,0,0,1)";
  } else {
    ctx.globalCompositeOperation = "source-over";
    ctx.strokeStyle = stroke.color;
  }

  ctx.beginPath();
  ctx.moveTo(stroke.x1, stroke.y1);
  ctx.lineTo(stroke.x2, stroke.y2);
  ctx.stroke();
  ctx.restore();
}

function renderFill(ctx: CanvasRenderingContext2D, fill: FillPacket) {
  ctx.save();
  ctx.fillStyle = fill.color;
  ctx.fillRect(fill.x - 8, fill.y - 8, 16, 16);
  ctx.restore();
}

export function renderAllStrokes(
  ctx: CanvasRenderingContext2D,
  strokes: CanvasCommand[],
  width: number,
  height: number,
) {
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  for (const s of strokes) {
    renderStroke(ctx, s);
  }
}

export function removeStrokesById(
  ctx: CanvasRenderingContext2D,
  allStrokes: CanvasCommand[],
  removeIds: Set<string>,
  width: number,
  height: number,
) {
  const remaining = allStrokes.filter((s) => !removeIds.has(s.id));
  renderAllStrokes(ctx, remaining, width, height);
  return remaining;
}
