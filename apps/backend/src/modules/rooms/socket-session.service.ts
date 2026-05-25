import { Injectable } from "@nestjs/common";

/** Tracks active socket ↔ user ↔ room bindings for lifecycle management */
@Injectable()
export class SocketSessionService {
  private readonly socketToUser = new Map<string, string>();
  private readonly userToSockets = new Map<string, Set<string>>();
  private readonly userToRoom = new Map<string, string>();

  registerSocket(socketId: string, userId: string) {
    this.socketToUser.set(socketId, userId);
    if (!this.userToSockets.has(userId)) {
      this.userToSockets.set(userId, new Set());
    }
    this.userToSockets.get(userId)!.add(socketId);
  }

  unregisterSocket(socketId: string): string | null {
    const userId = this.socketToUser.get(socketId);
    if (!userId) return null;
    this.socketToUser.delete(socketId);
    const sockets = this.userToSockets.get(userId);
    sockets?.delete(socketId);
    if (sockets?.size === 0) {
      this.userToSockets.delete(userId);
    }
    return userId;
  }

  getUserId(socketId: string): string | null {
    return this.socketToUser.get(socketId) ?? null;
  }

  getSocketIds(userId: string): string[] {
    return Array.from(this.userToSockets.get(userId) ?? []);
  }

  setUserRoom(userId: string, roomId: string | null) {
    if (roomId) {
      this.userToRoom.set(userId, roomId);
    } else {
      this.userToRoom.delete(userId);
    }
  }

  getUserRoom(userId: string): string | null {
    return this.userToRoom.get(userId) ?? null;
  }
}
