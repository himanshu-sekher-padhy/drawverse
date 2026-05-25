import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  MAX_PLAYERS,
  PlayerRole,
  RoomState,
} from "@drawverse/shared";
import type { RoomSettings, PublicRoomListing } from "@drawverse/shared";
import {
  attachSocket,
  bumpVersion,
  createInternalRoom,
  createLifecycle,
  emptyCanvasState,
  detachSocket,
  InternalPlayer,
  InternalRoom,
  RoomMutationResult,
  toSnapshot,
  canStartGame,
} from "./rooms.utils";

@Injectable()
export class RoomsService {
  private readonly rooms = new Map<string, InternalRoom>();
  private readonly codeIndex = new Map<string, string>();
  private readonly mutedPlayers = new Map<string, number>();

  createRoom(
    hostId: string,
    hostUsername: string,
    hostAvatar: string | null,
    settings?: Partial<RoomSettings>,
    roomName?: string,
    socketId?: string,
  ): RoomMutationResult {
    const room = createInternalRoom(
      hostId,
      hostUsername,
      hostAvatar,
      settings,
      roomName,
    );
    this.rooms.set(room.id, room);
    this.codeIndex.set(room.code, room.id);

    const host = room.players.get(hostId)!;
    if (socketId) {
      attachSocket(host, socketId);
    }

    return {
      snapshot: toSnapshot(room),
      lifecycles: [createLifecycle("joined", room, host)],
      lobbyChanged: !room.settings.privateRoom,
    };
  }

  joinRoom(
    userId: string,
    username: string,
    avatar: string | null,
    opts: { roomId?: string; roomCode?: string; asSpectator?: boolean },
    socketId?: string,
  ): RoomMutationResult {
    const roomId = opts.roomId ?? this.resolveByCode(opts.roomCode);
    const room = this.getInternal(roomId);

    if (
      room.state !== RoomState.WAITING &&
      room.state !== RoomState.CREATED
    ) {
      throw new BadRequestException("Room is not accepting players");
    }

    if (room.players.has(userId)) {
      const existing = room.players.get(userId)!;
      const wasOffline = !existing.isConnected;
      if (socketId) {
        attachSocket(existing, socketId);
      }
      bumpVersion(room);
      const snapshot = toSnapshot(room);
      return {
        snapshot,
        lifecycles: wasOffline
          ? [createLifecycle("reconnected", room, existing)]
          : undefined,
      };
    }

    const activeCount = Array.from(room.players.values()).filter(
      (p) => p.role !== PlayerRole.SPECTATOR,
    ).length;

    const asSpectator = opts.asSpectator ?? false;
    if (!asSpectator && activeCount >= room.settings.maxPlayers) {
      throw new BadRequestException("Room is full");
    }

    const player: InternalPlayer = {
      id: userId,
      username,
      avatar,
      role: asSpectator ? PlayerRole.SPECTATOR : PlayerRole.GUESSER,
      score: 0,
      isHost: false,
      isReady: false,
      isConnected: true,
      socketIds: new Set(),
      disconnectedAt: null,
    };
    if (socketId) {
      attachSocket(player, socketId);
    }
    room.players.set(userId, player);

    if (room.state === RoomState.CREATED) {
      room.state = RoomState.WAITING;
    }

    bumpVersion(room);
    return {
      snapshot: toSnapshot(room),
      lifecycles: [createLifecycle("joined", room, player)],
      lobbyChanged: !room.settings.privateRoom,
    };
  }

  leaveRoom(userId: string, roomId: string): RoomMutationResult | null {
    const room = this.getInternal(roomId);
    const player = room.players.get(userId);
    if (!player) {
      return null;
    }

    this.clearPlayerSockets(player);

    return this.removePlayer(room, player, "left");
  }

  /** Force-remove player after disconnect grace period expired */
  forceLeaveAfterDisconnect(userId: string, roomId: string): RoomMutationResult | null {
    const room = this.rooms.get(roomId);
    if (!room) return null;
    const player = room.players.get(userId);
    if (!player || player.isConnected) return null;
    this.clearPlayerSockets(player);
    return this.removePlayer(room, player, "left");
  }

  handleSocketDisconnect(
    userId: string,
    roomId: string,
    socketId: string,
  ): RoomMutationResult | null {
    const room = this.rooms.get(roomId);
    if (!room) return null;

    const player = room.players.get(userId);
    if (!player) return null;

    const fullyDisconnected = detachSocket(player, socketId);
    if (!fullyDisconnected) {
      return { snapshot: toSnapshot(room) };
    }

    player.isConnected = false;
    player.disconnectedAt = new Date();
    player.isReady = false;
    bumpVersion(room);

    return {
      snapshot: toSnapshot(room),
      lifecycles: [createLifecycle("disconnected", room, player)],
    };
  }

  kickPlayer(
    hostId: string,
    roomId: string,
    targetId: string,
    reason?: string,
  ): RoomMutationResult {
    const room = this.getInternal(roomId);
    if (room.hostId !== hostId) {
      throw new ForbiddenException("Only the host can kick players");
    }
    if (targetId === hostId) {
      throw new BadRequestException("Cannot kick yourself");
    }
    const player = room.players.get(targetId);
    if (!player) {
      throw new NotFoundException("Player not in room");
    }

    this.clearPlayerSockets(player);

    const result = this.removePlayer(room, player, "kicked", reason);
    if (!result) {
      throw new BadRequestException("Failed to kick player");
    }
    return result;
  }

  mutePlayer(
    hostId: string,
    roomId: string,
    targetId: string,
    durationMs = 60_000,
  ): { mutedUntil: number } {
    const room = this.getInternal(roomId);
    if (room.hostId !== hostId) {
      throw new ForbiddenException("Only the host can mute players");
    }
    if (!room.players.has(targetId)) {
      throw new NotFoundException("Player not in room");
    }
    const key = `${roomId}:${targetId}`;
    const mutedUntil = Date.now() + durationMs;
    this.mutedPlayers.set(key, mutedUntil);
    return { mutedUntil };
  }

  isPlayerMuted(roomId: string, userId: string): boolean {
    const key = `${roomId}:${userId}`;
    const until = this.mutedPlayers.get(key);
    if (!until) return false;
    if (Date.now() > until) {
      this.mutedPlayers.delete(key);
      return false;
    }
    return true;
  }

  setPlayerReady(userId: string, roomId: string, ready: boolean): RoomMutationResult {
    const room = this.getInternal(roomId);
    const player = room.players.get(userId);
    if (!player) {
      throw new NotFoundException("Player not in room");
    }
    if (!player.isConnected) {
      throw new BadRequestException("Cannot ready while disconnected");
    }
    if (player.role === PlayerRole.SPECTATOR) {
      throw new BadRequestException("Spectators cannot ready up");
    }
    player.isReady = ready;
    bumpVersion(room);
    return { snapshot: toSnapshot(room) };
  }

  updateSettings(
    hostId: string,
    roomId: string,
    settings: Partial<RoomSettings>,
  ): RoomMutationResult {
    const room = this.getInternal(roomId);
    if (room.hostId !== hostId) {
      throw new ForbiddenException("Only the host can change settings");
    }
    if (room.state !== RoomState.WAITING) {
      throw new BadRequestException("Settings locked during match");
    }
    const wasPublic = !room.settings.privateRoom;
    room.settings = {
      ...room.settings,
      ...settings,
      maxPlayers: Math.min(
        settings.maxPlayers ?? room.settings.maxPlayers,
        MAX_PLAYERS,
      ),
    };
    const isPublic = !room.settings.privateRoom;
    bumpVersion(room);
    return {
      snapshot: toSnapshot(room),
      lobbyChanged: wasPublic !== isPublic || isPublic,
    };
  }

  syncRoom(userId: string, roomId: string, socketId?: string): RoomMutationResult {
    const room = this.getInternal(roomId);
    const player = room.players.get(userId);
    if (!player) {
      throw new NotFoundException("You are not in this room");
    }

    const wasOffline = !player.isConnected;
    if (socketId) {
      attachSocket(player, socketId);
    }
    if (wasOffline) {
      bumpVersion(room);
      return {
        snapshot: toSnapshot(room),
        lifecycles: [createLifecycle("reconnected", room, player)],
      };
    }
    return { snapshot: toSnapshot(room) };
  }

  getRoom(roomId: string) {
    return toSnapshot(this.getInternal(roomId));
  }

  getRoomByCode(code: string) {
    const id = this.resolveByCode(code);
    return toSnapshot(this.getInternal(id));
  }

  listPublicRooms(): PublicRoomListing[] {
    return Array.from(this.rooms.values())
      .filter(
        (r) =>
          !r.settings.privateRoom &&
          (r.state === RoomState.WAITING || r.state === RoomState.CREATED),
      )
      .map((r) => this.toListing(r))
      .sort((a, b) => b.playerCount - a.playerCount);
  }

  findRoomIdForUser(userId: string): string | null {
    for (const [id, room] of this.rooms) {
      if (room.players.has(userId)) return id;
    }
    return null;
  }

  private removePlayer(
    room: InternalRoom,
    player: InternalPlayer,
    action: "left" | "kicked",
    reason?: string,
  ): RoomMutationResult | null {
    const lifecycles: ReturnType<typeof createLifecycle>[] = [
      createLifecycle(action, room, player, { reason }),
    ];

    const wasHost = player.isHost;
    room.players.delete(player.id);
    delete room.scoreboard[player.id];

    if (room.players.size === 0) {
      return this.destroyRoom(room.id, "empty", lifecycles);
    }

    if (wasHost) {
      const nextHost = Array.from(room.players.values()).find(
        (p) => p.isConnected && p.role !== PlayerRole.SPECTATOR,
      );
      if (!nextHost) {
        return this.destroyRoom(room.id, "host_left", lifecycles);
      }
      nextHost.isHost = true;
      room.hostId = nextHost.id;
      room.hostUsername = nextHost.username;
      lifecycles.push(
        createLifecycle("host_changed", room, nextHost, {
          newHostId: nextHost.id,
          newHostUsername: nextHost.username,
        }),
      );
    }

    bumpVersion(room);
    return {
      snapshot: toSnapshot(room),
      lifecycles,
      lobbyChanged: !room.settings.privateRoom,
    };
  }

  private destroyRoom(
    roomId: string,
    reason: "empty" | "host_left" | "finished",
    lifecycles: ReturnType<typeof createLifecycle>[],
  ): RoomMutationResult {
    const room = this.rooms.get(roomId)!;
    const lobbyChanged = !room.settings.privateRoom;
    this.codeIndex.delete(room.code);
    room.state = RoomState.CLOSED;
    const snapshot = toSnapshot(room);
    this.rooms.delete(roomId);

    return {
      snapshot,
      lifecycles,
      lobbyChanged,
      roomClosed: { roomId, reason },
    };
  }

  private clearPlayerSockets(player: InternalPlayer) {
    player.socketIds.clear();
    player.isConnected = false;
  }

  private toListing(r: InternalRoom): PublicRoomListing {
    return {
      id: r.id,
      code: r.code,
      name: r.name,
      hostUsername: r.hostUsername,
      playerCount: Array.from(r.players.values()).filter(
        (p) => p.role !== PlayerRole.SPECTATOR && p.isConnected,
      ).length,
      maxPlayers: r.settings.maxPlayers,
      state: r.state,
      difficulty: r.settings.difficulty,
      isPrivate: r.settings.privateRoom,
    };
  }

  getInternalRoom(roomId: string): InternalRoom {
    return this.getInternal(roomId);
  }

  private getInternal(roomId: string): InternalRoom {
    const room = this.rooms.get(roomId);
    if (!room) {
      throw new NotFoundException("Room not found");
    }
    return room;
  }

  private resolveByCode(code?: string): string {
    if (!code) {
      throw new BadRequestException("roomId or roomCode required");
    }
    const id = this.codeIndex.get(code.toUpperCase());
    if (!id) {
      throw new NotFoundException("Room not found");
    }
    return id;
  }

}
