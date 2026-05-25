import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  CanvasCommand,
  DrawTool,
  FillPacket,
  MAX_STROKES_PER_SECOND,
  PlayerRole,
  RoomState,
  RoundPhase,
  StrokePacket,
  STROKE_BATCH_MAX,
} from "@drawverse/shared";
import { RoomsService } from "../rooms/rooms.service";
import type { InternalRoom } from "../rooms/rooms.utils";
import { bumpVersion, emptyCanvasState } from "../rooms/rooms.utils";
import { v4 as uuidv4 } from "uuid";

export interface CanvasBroadcast {
  roomId: string;
  revision: number;
  strokes?: CanvasCommand[];
  cleared?: boolean;
  undoStrokeIds?: string[];
  fromRevision: number;
}

@Injectable()
export class DrawingService {
  private readonly rateBuckets = new Map<string, { count: number; resetAt: number }>();
  private readonly undoStacks = new Map<string, CanvasCommand[][]>();
  private readonly redoStacks = new Map<string, CanvasCommand[][]>();

  constructor(private readonly roomsService: RoomsService) {}

  canUserDraw(room: InternalRoom, userId: string): boolean {
    const player = room.players.get(userId);
    if (!player || !player.isConnected) return false;
    if (player.role === PlayerRole.SPECTATOR) return false;

    if (room.state !== RoomState.PLAYING) return false;
    if (room.game.phase !== RoundPhase.DRAWING) return false;
    if (!room.drawerId) return false;
    return room.drawerId === userId;
  }

  applyDrawBatch(
    userId: string,
    roomId: string,
    strokes: StrokePacket[],
  ): CanvasBroadcast {
    this.assertRateLimit(userId);
    if (strokes.length === 0 || strokes.length > STROKE_BATCH_MAX) {
      throw new BadRequestException(`Batch size 1–${STROKE_BATCH_MAX}`);
    }

    const room = this.roomsService.getInternalRoom(roomId);
    if (!this.canUserDraw(room, userId)) {
      throw new ForbiddenException("Only the drawer can draw");
    }

    const normalized = strokes.map((s) => this.normalizeStroke(s, userId, DrawTool.PEN));
    return this.appendStrokes(room, normalized);
  }

  applyDraw(userId: string, roomId: string, stroke: StrokePacket): CanvasBroadcast {
    return this.applyDrawBatch(userId, roomId, [stroke]);
  }

  applyErase(userId: string, roomId: string, stroke: StrokePacket): CanvasBroadcast {
    this.assertRateLimit(userId);
    const room = this.roomsService.getInternalRoom(roomId);
    if (!this.canUserDraw(room, userId)) {
      throw new ForbiddenException("Only the drawer can erase");
    }
    const normalized = this.normalizeStroke(stroke, userId, DrawTool.ERASER);
    return this.appendStrokes(room, [normalized]);
  }

  applyFill(userId: string, roomId: string, fill: FillPacket): CanvasBroadcast {
    this.assertRateLimit(userId);
    const room = this.roomsService.getInternalRoom(roomId);
    if (!this.canUserDraw(room, userId)) {
      throw new ForbiddenException("Only the drawer can fill");
    }
    const cmd: FillPacket = {
      id: fill.id || uuidv4(),
      x: fill.x,
      y: fill.y,
      color: fill.color,
      tool: DrawTool.FILL,
      playerId: userId,
      ts: Date.now(),
    };
    return this.appendStrokes(room, [cmd]);
  }

  undo(userId: string, roomId: string): CanvasBroadcast {
    const room = this.roomsService.getInternalRoom(roomId);
    if (!this.canUserDraw(room, userId)) {
      throw new ForbiddenException("Only the drawer can undo");
    }

    const stack = this.undoStacks.get(roomId) ?? [];
    if (stack.length === 0) {
      throw new BadRequestException("Nothing to undo");
    }

    const last = stack.pop()!;
    const redo = this.redoStacks.get(roomId) ?? [];
    redo.push(last);
    this.redoStacks.set(roomId, redo);

    const removedIds = last.map((s) => s.id);
    room.canvasState.strokes = room.canvasState.strokes.filter(
      (s) => !removedIds.includes(s.id),
    );
    room.canvasState.revision += 1;
    bumpVersion(room);

    return {
      roomId,
      revision: room.canvasState.revision,
      undoStrokeIds: removedIds,
      fromRevision: room.canvasState.revision - 1,
    };
  }

  redo(userId: string, roomId: string): CanvasBroadcast {
    const room = this.roomsService.getInternalRoom(roomId);
    if (!this.canUserDraw(room, userId)) {
      throw new ForbiddenException("Only the drawer can redo");
    }

    const redo = this.redoStacks.get(roomId) ?? [];
    if (redo.length === 0) {
      throw new BadRequestException("Nothing to redo");
    }

    const batch = redo.pop()!;
    this.redoStacks.set(roomId, redo);

    const undo = this.undoStacks.get(roomId) ?? [];
    undo.push(batch);
    this.undoStacks.set(roomId, undo);

    room.canvasState.strokes.push(...batch);
    room.canvasState.revision += 1;
    bumpVersion(room);

    return {
      roomId,
      revision: room.canvasState.revision,
      strokes: batch,
      fromRevision: room.canvasState.revision - 1,
    };
  }

  clearCanvas(userId: string, roomId: string): CanvasBroadcast {
    const room = this.roomsService.getInternalRoom(roomId);
    if (!this.canUserDraw(room, userId)) {
      throw new ForbiddenException("Only the drawer can clear the canvas");
    }

    const fromRevision = room.canvasState.revision;
    room.canvasState = emptyCanvasState();
    room.canvasState.revision = fromRevision + 1;
    this.undoStacks.set(roomId, []);
    this.redoStacks.set(roomId, []);
    bumpVersion(room);

    return {
      roomId,
      revision: room.canvasState.revision,
      cleared: true,
      fromRevision,
    };
  }

  getCanvasDiff(roomId: string, sinceRevision = 0): CanvasBroadcast {
    const room = this.roomsService.getInternalRoom(roomId);
    if (sinceRevision >= room.canvasState.revision) {
      return {
        roomId,
        revision: room.canvasState.revision,
        strokes: [],
        fromRevision: sinceRevision,
      };
    }
    return {
      roomId,
      revision: room.canvasState.revision,
      strokes: [...room.canvasState.strokes],
      fromRevision: sinceRevision,
    };
  }

  clearCanvasState(roomId: string) {
    const room = this.roomsService.getInternalRoom(roomId);
    room.canvasState = emptyCanvasState();
    this.undoStacks.set(roomId, []);
    this.redoStacks.set(roomId, []);
  }

  private appendStrokes(
    room: InternalRoom,
    strokes: CanvasCommand[],
  ): CanvasBroadcast {
    const fromRevision = room.canvasState.revision;
    room.canvasState.strokes.push(...strokes);
    room.canvasState.revision += 1;

    const undo = this.undoStacks.get(room.id) ?? [];
    undo.push(strokes);
    this.undoStacks.set(room.id, undo);
    this.redoStacks.set(room.id, []);

    bumpVersion(room);

    return {
      roomId: room.id,
      revision: room.canvasState.revision,
      strokes,
      fromRevision,
    };
  }

  private normalizeStroke(
    stroke: StrokePacket,
    userId: string,
    tool: DrawTool,
  ): StrokePacket {
    return {
      id: stroke.id || uuidv4(),
      x1: Number(stroke.x1),
      y1: Number(stroke.y1),
      x2: Number(stroke.x2),
      y2: Number(stroke.y2),
      color: tool === DrawTool.ERASER ? "#000000" : (stroke.color ?? "#000000"),
      brush: Math.min(48, Math.max(1, Number(stroke.brush) || 4)),
      tool,
      playerId: userId,
      ts: Date.now(),
    };
  }

  private assertRateLimit(userId: string) {
    const now = Date.now();
    let bucket = this.rateBuckets.get(userId);
    if (!bucket || now > bucket.resetAt) {
      bucket = { count: 0, resetAt: now + 1000 };
      this.rateBuckets.set(userId, bucket);
    }
    bucket.count += 1;
    if (bucket.count > MAX_STROKES_PER_SECOND) {
      throw new BadRequestException("Stroke rate limit exceeded");
    }
  }
}
