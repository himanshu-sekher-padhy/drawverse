import {
  CANVAS_THROTTLE_MS,
  STROKE_BATCH_MAX,
  StrokePacket,
} from "@drawverse/shared";
function newStrokeId() {
  return crypto.randomUUID();
}

export class StrokeBatcher {
  private queue: StrokePacket[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private lastFlush = 0;

  constructor(
    private readonly flush: (strokes: StrokePacket[]) => void,
  ) {}

  push(partial: Omit<StrokePacket, "id" | "ts">) {
    this.queue.push({
      ...partial,
      id: newStrokeId(),
      ts: Date.now(),
    });

    if (this.queue.length >= STROKE_BATCH_MAX) {
      this.flushNow();
      return;
    }

    if (!this.timer) {
      const elapsed = Date.now() - this.lastFlush;
      const delay = Math.max(0, CANVAS_THROTTLE_MS - elapsed);
      this.timer = setTimeout(() => this.flushNow(), delay);
    }
  }

  flushNow() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.queue.length === 0) return;
    const batch = this.queue.splice(0, STROKE_BATCH_MAX);
    this.lastFlush = Date.now();
    this.flush(batch);
  }

  dispose() {
    if (this.timer) clearTimeout(this.timer);
    this.flushNow();
  }
}
