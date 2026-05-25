import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  WsException,
} from "@nestjs/websockets";
import { Server, Socket } from "socket.io";
import { JwtService } from "@nestjs/jwt";
import { ConfigService } from "@nestjs/config";
import { DISCONNECT_GRACE_MS, RoundPhase } from "@drawverse/shared";
import { SocketEvents } from "@drawverse/socket-types";
import type {
  AuthenticatePayload,
  CreateRoomPayload,
  GetRoomPayload,
  JoinRoomPayload,
  KickPlayerPayload,
  LeaveRoomPayload,
  MutePlayerPayload,
  SetReadyPayload,
  SyncRoomPayload,
  UpdateSettingsPayload,
} from "@drawverse/socket-types";
import type {
  CanvasActionPayload,
  ChooseWordPayload,
  DrawBatchPayload,
  DrawPayload,
  ErasePayload,
  FillPayload,
  SendGuessPayload,
} from "@drawverse/socket-types";
import { AuthService, JwtPayload } from "../modules/auth/auth.service";
import { ChatService } from "../modules/chat/chat.service";
import { DrawingService, CanvasBroadcast } from "../modules/drawing/drawing.service";
import { GameEngineService } from "../modules/game-engine/game-engine.service";
import { RoomsService } from "../modules/rooms/rooms.service";
import { SocketSessionService } from "../modules/rooms/socket-session.service";
import { UsersService } from "../modules/users/users.service";
import type { RoomMutationResult } from "../modules/rooms/rooms.utils";

interface AuthenticatedSocket extends Socket {
  data: {
    user?: { id: string; username: string; isGuest: boolean };
  };
}

@WebSocketGateway({
  cors: {
    origin: process.env.CORS_ORIGIN?.split(",") ?? "http://localhost:3000",
    credentials: true,
  },
})
export class GameGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server!: Server;

  private readonly disconnectTimers = new Map<string, NodeJS.Timeout>();

  constructor(
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
    private readonly authService: AuthService,
    private readonly roomsService: RoomsService,
    private readonly usersService: UsersService,
    private readonly sessions: SocketSessionService,
    private readonly drawingService: DrawingService,
    private readonly gameEngine: GameEngineService,
    private readonly chatService: ChatService,
  ) {}

  afterInit() {
    this.gameEngine.registerEmit({
      onRoomUpdate: (roomId, result) => this.applyMutation(result),
      onWordOptions: (roomId, drawerId, words, expiresAt) => {
        const socks = this.sessions.getSocketIds(drawerId);
        for (const sid of socks) {
          this.server.to(sid).emit(SocketEvents.WORD_OPTIONS, {
            roomId,
            words,
            expiresAt: new Date(expiresAt).toISOString(),
          });
        }
      },
      onTimer: (roomId, phase, endsAt) => {
        const sec = Math.max(
          0,
          Math.ceil((endsAt - Date.now()) / 1000),
        );
        this.server.to(roomId).emit(SocketEvents.GAME_TIMER, {
          roomId,
          phase,
          endsAt: new Date(endsAt).toISOString(),
          secondsRemaining: sec,
        });
      },
      onHintUpdate: (roomId, hint) => {
        this.server.to(roomId).emit(SocketEvents.HINT_UPDATE, { roomId, hint });
      },
      onCorrectGuess: (roomId, playerId, username, points, word) => {
        this.server.to(roomId).emit(SocketEvents.CORRECT_GUESS, {
          roomId,
          playerId,
          username,
          points,
          word,
        });
      },
      onChatMessage: (roomId, message) => {
        this.server.to(roomId).emit(SocketEvents.CHAT_MESSAGE, {
          roomId,
          message,
        });
      },
      onRoundEnd: (roomId, payload) => {
        this.server.to(roomId).emit(SocketEvents.ROUND_END, {
          roomId,
          ...payload,
        });
      },
      onGameEnd: (roomId, payload) => {
        this.server.to(roomId).emit(SocketEvents.GAME_END, {
          roomId,
          ...payload,
        });
      },
      onClearCanvas: (roomId) => {
        const snapshot = this.roomsService.getRoom(roomId);
        this.server.to(roomId).emit(SocketEvents.CLEAR_CANVAS, {
          roomId,
          revision: snapshot.canvasState.revision,
        });
      },
    });
  }

  async handleConnection(client: AuthenticatedSocket) {
    const token =
      (client.handshake.auth?.token as string) ||
      (client.handshake.query?.token as string);
    if (token) {
      await this.authenticateSocket(client, token);
    }
  }

  async handleDisconnect(client: AuthenticatedSocket) {
    const userId = this.sessions.unregisterSocket(client.id);
    if (!userId) return;

    this.clearDisconnectTimer(userId);

    const roomId = this.roomsService.findRoomIdForUser(userId);
    if (!roomId) return;

    const result = this.roomsService.handleSocketDisconnect(
      userId,
      roomId,
      client.id,
    );
    if (!result) return;

    this.applyMutation(result);
    this.scheduleDisconnectGrace(userId, roomId);
  }

  @SubscribeMessage(SocketEvents.AUTHENTICATE)
  async handleAuthenticate(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() payload: AuthenticatePayload,
  ) {
    await this.authenticateSocket(client, payload.token);
    const user = client.data.user;
    if (!user) return { ok: false };

    this.sessions.registerSocket(client.id, user.id);

    const roomId = this.roomsService.findRoomIdForUser(user.id);
    if (!roomId) {
      client.emit(SocketEvents.SESSION_RESTORED, { roomId: null, room: null });
      return { ok: true };
    }

    const profile = await this.usersService.findById(user.id);
    const result = this.roomsService.syncRoom(user.id, roomId, client.id);
    await client.join(roomId);
    this.sessions.setUserRoom(user.id, roomId);
    this.clearDisconnectTimer(user.id);
    this.applyMutation(result);

    client.emit(SocketEvents.SESSION_RESTORED, {
      roomId,
      room: result.snapshot,
    });

    return { ok: true, room: result.snapshot };
  }

  @SubscribeMessage(SocketEvents.CREATE_ROOM)
  async handleCreateRoom(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() payload: CreateRoomPayload,
  ) {
    const user = this.requireAuth(client);
    await this.leaveCurrentRoom(client, user.id);

    const profile = await this.usersService.findById(user.id);
    const result = this.roomsService.createRoom(
      user.id,
      user.username,
      profile?.avatar ?? null,
      payload.settings,
      payload.roomName,
      client.id,
    );

    await client.join(result.snapshot.id);
    this.sessions.setUserRoom(user.id, result.snapshot.id);
    this.applyMutation(result);
    return { room: result.snapshot };
  }

  @SubscribeMessage(SocketEvents.JOIN_ROOM)
  async handleJoinRoom(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() payload: JoinRoomPayload,
  ) {
    const user = this.requireAuth(client);
    const profile = await this.usersService.findById(user.id);

    const currentRoom = this.roomsService.findRoomIdForUser(user.id);
    if (currentRoom) {
      await client.leave(currentRoom);
    }

    const result = this.roomsService.joinRoom(
      user.id,
      user.username,
      profile?.avatar ?? null,
      payload,
      client.id,
    );

    await client.join(result.snapshot.id);
    this.sessions.setUserRoom(user.id, result.snapshot.id);
    this.clearDisconnectTimer(user.id);
    this.applyMutation(result);
    const diff = this.drawingService.getCanvasDiff(result.snapshot.id, 0);
    client.emit(SocketEvents.CANVAS_DIFF, {
      roomId: result.snapshot.id,
      diff: {
        revision: diff.revision,
        strokes: diff.strokes ?? [],
        cleared: diff.cleared,
      },
    });
    return { room: result.snapshot };
  }

  @SubscribeMessage(SocketEvents.LEAVE_ROOM)
  async handleLeaveRoom(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() payload: LeaveRoomPayload,
  ) {
    const user = this.requireAuth(client);
    this.clearDisconnectTimer(user.id);

    const result = this.roomsService.leaveRoom(user.id, payload.roomId);
    await client.leave(payload.roomId);
    this.sessions.setUserRoom(user.id, null);

    if (result) {
      this.applyMutation(result);
      if (result.roomClosed) {
        client.emit(SocketEvents.ROOM_CLOSED, result.roomClosed);
      }
    }
    return { ok: true };
  }

  @SubscribeMessage(SocketEvents.SYNC_ROOM)
  async handleSyncRoom(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() payload: SyncRoomPayload,
  ) {
    const user = this.requireAuth(client);
    const result = this.roomsService.syncRoom(
      user.id,
      payload.roomId,
      client.id,
    );
    await client.join(payload.roomId);
    this.sessions.setUserRoom(user.id, payload.roomId);
    this.clearDisconnectTimer(user.id);
    this.applyMutation(result);
    const diff = this.drawingService.getCanvasDiff(
      payload.roomId,
      payload.sinceRevision ?? 0,
    );
    client.emit(SocketEvents.CANVAS_DIFF, {
      roomId: payload.roomId,
      diff: {
        revision: diff.revision,
        strokes: diff.strokes ?? [],
        cleared: diff.cleared,
      },
    });
    return { room: result.snapshot };
  }

  @SubscribeMessage(SocketEvents.GET_ROOM)
  handleGetRoom(@MessageBody() payload: GetRoomPayload) {
    if (payload.roomId) {
      return { room: this.roomsService.getRoom(payload.roomId) };
    }
    if (payload.roomCode) {
      return { room: this.roomsService.getRoomByCode(payload.roomCode) };
    }
    throw new WsException({ message: "roomId or roomCode required" });
  }

  @SubscribeMessage(SocketEvents.LIST_ROOMS)
  handleListRooms() {
    return { rooms: this.roomsService.listPublicRooms() };
  }

  @SubscribeMessage(SocketEvents.SET_READY)
  handleSetReady(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() body: SetReadyPayload,
  ) {
    const user = this.requireAuth(client);
    const result = this.roomsService.setPlayerReady(
      user.id,
      body.roomId,
      body.ready,
    );
    this.applyMutation(result);
    return { room: result.snapshot };
  }

  @SubscribeMessage(SocketEvents.START_GAME)
  handleStartGame(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() body: { roomId: string },
  ) {
    const user = this.requireAuth(client);
    const result = this.gameEngine.startMatch(body.roomId, user.id);
    this.applyMutation(result);
    return { room: result.snapshot };
  }

  @SubscribeMessage(SocketEvents.CHOOSE_WORD)
  handleChooseWord(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() body: ChooseWordPayload,
  ) {
    const user = this.requireAuth(client);
    const result = this.gameEngine.chooseWord(
      body.roomId,
      user.id,
      body.word,
    );
    this.applyMutation(result);
    return { room: result.snapshot };
  }

  @SubscribeMessage(SocketEvents.SEND_GUESS)
  handleSendGuess(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() body: SendGuessPayload,
  ) {
    const user = this.requireAuth(client);
    if (!this.chatService.checkGuessRate(user.id)) {
      throw new WsException({ message: "Too many guesses", code: "RATE_LIMIT" });
    }
    const { result, correct, points } = this.gameEngine.processGuess(
      body.roomId,
      user.id,
      user.username,
      body.guess,
    );
    this.applyMutation(result);
    return { correct, points };
  }

  @SubscribeMessage(SocketEvents.UPDATE_SETTINGS)
  handleUpdateSettings(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() body: UpdateSettingsPayload,
  ) {
    const user = this.requireAuth(client);
    const result = this.roomsService.updateSettings(
      user.id,
      body.roomId,
      body.settings ?? {},
    );
    this.applyMutation(result);
    return { room: result.snapshot };
  }

  @SubscribeMessage(SocketEvents.KICK_PLAYER)
  async handleKickPlayer(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() body: KickPlayerPayload,
  ) {
    const user = this.requireAuth(client);
    const result = this.roomsService.kickPlayer(
      user.id,
      body.roomId,
      body.playerId,
      body.reason,
    );

    const kickedSockets = this.sessions.getSocketIds(body.playerId);
    for (const sid of kickedSockets) {
      const sock = this.server.sockets.sockets.get(sid);
      if (sock) {
        sock.emit(SocketEvents.ROOM_CLOSED, {
          roomId: body.roomId,
          reason: "kicked",
        });
        sock.leave(body.roomId);
      }
      this.sessions.unregisterSocket(sid);
      this.sessions.setUserRoom(body.playerId, null);
    }
    this.clearDisconnectTimer(body.playerId);

    this.applyMutation(result);
    return { room: result.snapshot };
  }

  @SubscribeMessage(SocketEvents.DRAW)
  handleDraw(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() body: DrawPayload,
  ) {
    const user = this.requireAuth(client);
    const broadcast = this.drawingService.applyDraw(
      user.id,
      body.roomId,
      body.data,
    );
    this.broadcastCanvas(body.roomId, broadcast);
    return { ok: true, revision: broadcast.revision };
  }

  @SubscribeMessage(SocketEvents.DRAW_BATCH)
  handleDrawBatch(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() body: DrawBatchPayload,
  ) {
    const user = this.requireAuth(client);
    const broadcast = this.drawingService.applyDrawBatch(
      user.id,
      body.roomId,
      body.strokes,
    );
    this.broadcastCanvas(body.roomId, broadcast);
    return { ok: true, revision: broadcast.revision };
  }

  @SubscribeMessage(SocketEvents.ERASE)
  handleErase(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() body: ErasePayload,
  ) {
    const user = this.requireAuth(client);
    const broadcast = this.drawingService.applyErase(
      user.id,
      body.roomId,
      body.data,
    );
    this.broadcastCanvas(body.roomId, broadcast);
    return { ok: true, revision: broadcast.revision };
  }

  @SubscribeMessage(SocketEvents.FILL)
  handleFill(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() body: FillPayload,
  ) {
    const user = this.requireAuth(client);
    const broadcast = this.drawingService.applyFill(
      user.id,
      body.roomId,
      body.data,
    );
    this.broadcastCanvas(body.roomId, broadcast);
    return { ok: true, revision: broadcast.revision };
  }

  @SubscribeMessage(SocketEvents.UNDO)
  handleUndo(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() body: CanvasActionPayload,
  ) {
    const user = this.requireAuth(client);
    const broadcast = this.drawingService.undo(user.id, body.roomId);
    this.broadcastCanvas(body.roomId, broadcast, true);
    return { ok: true, revision: broadcast.revision };
  }

  @SubscribeMessage(SocketEvents.REDO)
  handleRedo(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() body: CanvasActionPayload,
  ) {
    const user = this.requireAuth(client);
    const broadcast = this.drawingService.redo(user.id, body.roomId);
    this.broadcastCanvas(body.roomId, broadcast);
    return { ok: true, revision: broadcast.revision };
  }

  @SubscribeMessage(SocketEvents.CLEAR_CANVAS)
  handleClearCanvas(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() body: CanvasActionPayload,
  ) {
    const user = this.requireAuth(client);
    const broadcast = this.drawingService.clearCanvas(user.id, body.roomId);
    this.broadcastCanvas(body.roomId, broadcast, true);
    const snapshot = this.roomsService.getRoom(body.roomId);
    this.server.to(body.roomId).emit(SocketEvents.ROOM_UPDATE, { room: snapshot });
    return { ok: true, revision: broadcast.revision };
  }

  @SubscribeMessage(SocketEvents.MUTE_PLAYER)
  handleMutePlayer(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() body: MutePlayerPayload,
  ) {
    const user = this.requireAuth(client);
    return this.roomsService.mutePlayer(
      user.id,
      body.roomId,
      body.playerId,
      body.durationMs,
    );
  }

  private applyMutation(result: RoomMutationResult) {
    const { snapshot, lifecycles, lobbyChanged, roomClosed } = result;
    const roomId = snapshot.id;

    if (!roomClosed) {
      this.server.to(roomId).emit(SocketEvents.ROOM_UPDATE, { room: snapshot });
    }

    for (const event of lifecycles ?? []) {
      this.server.to(roomId).emit(SocketEvents.PLAYER_LIFECYCLE, event);
    }

    if (roomClosed) {
      this.server.to(roomId).emit(SocketEvents.ROOM_CLOSED, roomClosed);
      this.server.in(roomId).socketsLeave(roomId);
    }

    if (lobbyChanged) {
      this.broadcastLobby();
    }
  }

  private broadcastLobby() {
    this.server.emit(SocketEvents.LOBBY_UPDATE, {
      rooms: this.roomsService.listPublicRooms(),
    });
  }

  private broadcastCanvas(
    roomId: string,
    broadcast: CanvasBroadcast,
    fullRefresh = false,
  ) {
    if (broadcast.cleared) {
      this.server.to(roomId).emit(SocketEvents.CLEAR_CANVAS, {
        roomId,
        revision: broadcast.revision,
      });
      return;
    }

    if (broadcast.undoStrokeIds?.length) {
      this.server.to(roomId).emit(SocketEvents.UNDO, {
        roomId,
        revision: broadcast.revision,
        strokeIds: broadcast.undoStrokeIds,
      });
      if (fullRefresh) {
        const snapshot = this.roomsService.getRoom(roomId);
        this.server.to(roomId).emit(SocketEvents.ROOM_UPDATE, { room: snapshot });
      }
      return;
    }

    if (broadcast.strokes?.length) {
      this.server.to(roomId).emit(SocketEvents.CANVAS_STROKES, {
        roomId,
        revision: broadcast.revision,
        strokes: broadcast.strokes,
        fromRevision: broadcast.fromRevision,
      });
    }
  }

  private async leaveCurrentRoom(client: AuthenticatedSocket, userId: string) {
    const roomId = this.roomsService.findRoomIdForUser(userId);
    if (!roomId) return;
    const result = this.roomsService.leaveRoom(userId, roomId);
    await client.leave(roomId);
    this.sessions.setUserRoom(userId, null);
    if (result) this.applyMutation(result);
  }

  private scheduleDisconnectGrace(userId: string, roomId: string) {
    this.clearDisconnectTimer(userId);
    const timer = setTimeout(() => {
      this.disconnectTimers.delete(userId);
      const result = this.roomsService.forceLeaveAfterDisconnect(
        userId,
        roomId,
      );
      if (result) {
        this.applyMutation(result);
        if (result.roomClosed) {
          /* already emitted in applyMutation */
        }
        this.sessions.setUserRoom(userId, null);
      }
    }, DISCONNECT_GRACE_MS);
    this.disconnectTimers.set(userId, timer);
  }

  private clearDisconnectTimer(userId: string) {
    const timer = this.disconnectTimers.get(userId);
    if (timer) {
      clearTimeout(timer);
      this.disconnectTimers.delete(userId);
    }
  }

  private async authenticateSocket(client: AuthenticatedSocket, token: string) {
    try {
      const payload = this.jwtService.verify<JwtPayload>(token, {
        secret: this.config.get<string>("JWT_SECRET") ?? "dev-secret",
      });
      const user = await this.authService.validateUser(payload);
      if (!user) {
        this.emitError(client, "User not found");
        return;
      }
      client.data.user = {
        id: user.id,
        username: user.username,
        isGuest: user.provider === "GUEST",
      };
      this.sessions.registerSocket(client.id, user.id);
    } catch {
      this.emitError(client, "Invalid token", "AUTH_INVALID");
    }
  }

  private requireAuth(client: AuthenticatedSocket) {
    if (!client.data.user) {
      throw new WsException({
        message: "Authenticate first",
        code: "AUTH_REQUIRED",
      });
    }
    return client.data.user;
  }

  private emitError(
    client: AuthenticatedSocket,
    message: string,
    code?: string,
  ) {
    client.emit(SocketEvents.ERROR, { message, code });
  }
}
