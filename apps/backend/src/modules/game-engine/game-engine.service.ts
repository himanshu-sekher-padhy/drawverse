import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  OnModuleDestroy,
} from "@nestjs/common";
import {
  HINT_REVEAL_INTERVAL_SEC,
  LEADERBOARD_PHASE_SECONDS,
  PlayerRole,
  REVEAL_PHASE_SECONDS,
  RoomState,
  RoundPhase,
  WORD_CHOICE_SECONDS,
  buildHintDisplay,
  calculateDrawerScore,
  calculateGuesserScore,
} from "@drawverse/shared";
import type { ChatMessage, LeaderboardEntry } from "@drawverse/shared";
import { RoomsService } from "../rooms/rooms.service";
import {
  bumpVersion,
  canStartGame,
  emptyCanvasState,
  emptyGameState,
  InternalRoom,
  RoomMutationResult,
  toSnapshot,
} from "../rooms/rooms.utils";
import { WordsService } from "../words/words.service";
import { DrawingService } from "../drawing/drawing.service";
import { v4 as uuidv4 } from "uuid";

export interface GameEngineEmit {
  onRoomUpdate: (roomId: string, result: RoomMutationResult) => void;
  onWordOptions: (
    roomId: string,
    drawerId: string,
    words: string[],
    expiresAt: number,
  ) => void;
  onTimer: (
    roomId: string,
    phase: RoundPhase,
    endsAt: number,
  ) => void;
  onHintUpdate: (roomId: string, hint: string) => void;
  onCorrectGuess: (
    roomId: string,
    playerId: string,
    username: string,
    points: number,
    word: string,
  ) => void;
  onChatMessage: (roomId: string, message: ChatMessage) => void;
  onRoundEnd: (roomId: string, payload: {
    word: string;
    leaderboard: LeaderboardEntry[];
    round: number;
  }) => void;
  onGameEnd: (roomId: string, payload: {
    winnerId: string | null;
    winnerUsername: string | null;
    leaderboard: LeaderboardEntry[];
  }) => void;
  onClearCanvas: (roomId: string) => void;
}

@Injectable()
export class GameEngineService implements OnModuleDestroy {
  private emit: GameEngineEmit | null = null;
  private readonly timers = new Map<string, NodeJS.Timeout>();
  private readonly hintIntervals = new Map<string, NodeJS.Timeout>();

  constructor(
    private readonly roomsService: RoomsService,
    private readonly wordsService: WordsService,
    private readonly drawingService: DrawingService,
  ) {}

  registerEmit(handlers: GameEngineEmit) {
    this.emit = handlers;
  }

  onModuleDestroy() {
    for (const t of this.timers.values()) clearTimeout(t);
    for (const t of this.hintIntervals.values()) clearInterval(t);
  }

  startMatch(roomId: string, hostId: string): RoomMutationResult {
    const room = this.roomsService.getInternalRoom(roomId);
    if (room.hostId !== hostId) {
      throw new ForbiddenException("Only host can start");
    }

    if (!canStartGame(room)) {
      throw new BadRequestException(
        "Need at least 2 connected players ready (host counts as ready)",
      );
    }

    const active = this.activePlayers(room);
    room.state = RoomState.PLAYING;
    room.round = 1;
    room.scoreboard = {};
    for (const p of room.players.values()) {
      p.score = 0;
    }

    room.game = emptyGameState();
    room.game.drawerOrder = active.map((p) => p.id);
    room.game.drawerTurnIndex = 0;

    this.beginRound(room);
    return this.mutation(room);
  }

  chooseWord(
    roomId: string,
    userId: string,
    word: string,
  ): RoomMutationResult {
    const room = this.roomsService.getInternalRoom(roomId);
    if (room.drawerId !== userId) {
      throw new ForbiddenException("Only the drawer can choose a word");
    }
    if (room.game.phase !== RoundPhase.WORD_CHOICE) {
      throw new BadRequestException("Not in word choice phase");
    }

    const normalized = word.trim().toLowerCase();
    if (!room.game.wordOptions.includes(normalized)) {
      throw new BadRequestException("Invalid word choice");
    }

    this.clearTimers(roomId);
    this.startDrawingPhase(room, normalized);
    return this.mutation(room);
  }

  processGuess(
    roomId: string,
    userId: string,
    username: string,
    guess: string,
  ): {
    result: RoomMutationResult;
    correct: boolean;
    points?: number;
  } {
    const room = this.roomsService.getInternalRoom(roomId);
    if (room.game.phase !== RoundPhase.DRAWING) {
      return { result: this.mutation(room), correct: false };
    }
    if (userId === room.drawerId) {
      return { result: this.mutation(room), correct: false };
    }

    const player = room.players.get(userId);
    if (!player || player.role === PlayerRole.SPECTATOR) {
      return { result: this.mutation(room), correct: false };
    }

    if (room.game.correctGuesserIds.has(userId)) {
      this.addChatMessage(room, userId, username, guess, true, true);
      return { result: this.mutation(room), correct: false };
    }

    const normalized = guess.trim().toLowerCase();
    const word = room.game.currentWord ?? "";
    const isCorrect = this.matchesWord(normalized, word);

    if (!isCorrect) {
      this.addChatMessage(room, userId, username, guess, true, false);
      this.emit?.onChatMessage(roomId, room.game.chatMessages.at(-1)!);
      return { result: this.mutation(room), correct: false };
    }

    const totalMs = room.settings.roundDuration * 1000;
    const remaining = Math.max(
      0,
      (room.game.timerEndsAt ?? Date.now()) - Date.now(),
    );
    const order = room.game.correctOrder.length + 1;
    const points = calculateGuesserScore(
      remaining,
      totalMs,
      order,
      room.settings.difficulty,
    );

    room.game.correctGuesserIds.add(userId);
    room.game.correctOrder.push(userId);
    room.game.roundScores[userId] = (room.game.roundScores[userId] ?? 0) + points;
    player.score += points;
    room.scoreboard[userId] = (room.scoreboard[userId] ?? 0) + points;

    this.addChatMessage(room, userId, username, guess, true, true);
    this.emit?.onChatMessage(roomId, room.game.chatMessages.at(-1)!);
    this.emit?.onCorrectGuess(roomId, userId, username, points, word);

    const guessers = this.activePlayers(room).filter(
      (p) => p.id !== room.drawerId,
    );
    if (room.game.correctGuesserIds.size >= guessers.length) {
      this.clearTimers(roomId);
      this.startRevealPhase(room);
    }

    bumpVersion(room);
    return { result: this.mutation(room), correct: true, points };
  }

  private beginRound(room: InternalRoom) {
    const drawerId =
      room.game.drawerOrder[room.game.drawerTurnIndex % room.game.drawerOrder.length];
    const drawer = room.players.get(drawerId);
    if (!drawer) {
      throw new BadRequestException("Drawer not found");
    }

    room.drawerId = drawerId;
    for (const p of room.players.values()) {
      if (p.id === drawerId) {
        p.role = PlayerRole.DRAWER;
      } else if (p.role !== PlayerRole.SPECTATOR) {
        p.role = PlayerRole.GUESSER;
      }
    }

    room.game.phase = RoundPhase.WORD_CHOICE;
    room.game.currentWord = null;
    room.game.correctGuesserIds = new Set();
    room.game.correctOrder = [];
    room.game.roundScores = {};
    room.game.hintLettersRevealed = 0;
    room.game.wordOptions = this.wordsService.pickWords(
      room.id,
      room.settings.difficulty,
      room.settings.wordChoices,
    );

    const endsAt = Date.now() + WORD_CHOICE_SECONDS * 1000;
    room.game.timerEndsAt = endsAt;

    this.emit?.onWordOptions(
      room.id,
      drawerId,
      room.game.wordOptions,
      endsAt,
    );
    this.emit?.onTimer(room.id, RoundPhase.WORD_CHOICE, endsAt);

    this.timers.set(
      room.id,
      setTimeout(() => this.onWordChoiceTimeout(room.id), WORD_CHOICE_SECONDS * 1000),
    );
  }

  private onWordChoiceTimeout(roomId: string) {
    const room = this.roomsService.getInternalRoom(roomId);
    if (room.game.phase !== RoundPhase.WORD_CHOICE) return;
    const word = room.game.wordOptions[0];
    if (!word) return;
    this.startDrawingPhase(room, word);
    this.emit?.onRoomUpdate(roomId, this.mutation(room));
  }

  private startDrawingPhase(room: InternalRoom, word: string) {
    room.game.phase = RoundPhase.DRAWING;
    room.game.currentWord = word;
    room.game.hintLettersRevealed = 0;
    room.canvasState = emptyCanvasState();
    this.drawingService.clearCanvasState(room.id);
    this.emit?.onClearCanvas(room.id);

    const durationMs = room.settings.roundDuration * 1000;
    const endsAt = Date.now() + durationMs;
    room.game.timerEndsAt = endsAt;

    this.emit?.onTimer(room.id, RoundPhase.DRAWING, endsAt);
    if (room.settings.hintsEnabled) {
      this.emit?.onHintUpdate(
        room.id,
        buildHintDisplay(word, 0),
      );
      const interval = setInterval(() => {
        try {
          const r = this.roomsService.getInternalRoom(room.id);
          if (r.game.phase !== RoundPhase.DRAWING || !r.game.currentWord) {
            clearInterval(interval);
            return;
          }
          const maxLetters = r.game.currentWord.replace(/\s/g, "").length;
          if (r.game.hintLettersRevealed >= maxLetters) return;
          r.game.hintLettersRevealed += 1;
          this.emit?.onHintUpdate(
            r.id,
            buildHintDisplay(
              r.game.currentWord,
              r.game.hintLettersRevealed,
            ),
          );
          this.emit?.onRoomUpdate(r.id, this.mutation(r));
        } catch {
          clearInterval(interval);
        }
      }, HINT_REVEAL_INTERVAL_SEC * 1000);
      this.hintIntervals.set(room.id, interval);
    }

    this.timers.set(
      room.id,
      setTimeout(() => this.onDrawingTimeout(room.id), durationMs),
    );
    bumpVersion(room);
  }

  private onDrawingTimeout(roomId: string) {
    const room = this.roomsService.getInternalRoom(roomId);
    if (room.game.phase !== RoundPhase.DRAWING) return;
    this.startRevealPhase(room);
    this.emit?.onRoomUpdate(roomId, this.mutation(room));
  }

  private startRevealPhase(room: InternalRoom) {
    this.clearTimers(room.id);
    room.game.phase = RoundPhase.REVEAL;

    const drawerId = room.drawerId!;
    const correctCount = room.game.correctGuesserIds.size;
    const guessers = this.activePlayers(room).filter((p) => p.id !== drawerId);
    const allGuessed =
      guessers.length > 0 &&
      room.game.correctGuesserIds.size >= guessers.length;

    const drawerPoints = calculateDrawerScore(correctCount, allGuessed);
    room.game.roundScores[drawerId] =
      (room.game.roundScores[drawerId] ?? 0) + drawerPoints;
    const drawer = room.players.get(drawerId);
    if (drawer) {
      drawer.score += drawerPoints;
      room.scoreboard[drawerId] = (room.scoreboard[drawerId] ?? 0) + drawerPoints;
    }

    const endsAt = Date.now() + REVEAL_PHASE_SECONDS * 1000;
    room.game.timerEndsAt = endsAt;
    this.emit?.onTimer(room.id, RoundPhase.REVEAL, endsAt);

    this.timers.set(
      room.id,
      setTimeout(() => {
        this.startLeaderboardPhase(room.id);
      }, REVEAL_PHASE_SECONDS * 1000),
    );
    bumpVersion(room);
  }

  private startLeaderboardPhase(roomId: string) {
    const room = this.roomsService.getInternalRoom(roomId);
    room.game.phase = RoundPhase.LEADERBOARD;
    room.state = RoomState.ROUND_END;

    const leaderboard = this.buildLeaderboard(room);
    this.emit?.onRoundEnd(roomId, {
      word: room.game.currentWord ?? "",
      leaderboard,
      round: room.round,
    });

    const endsAt = Date.now() + LEADERBOARD_PHASE_SECONDS * 1000;
    room.game.timerEndsAt = endsAt;
    this.emit?.onTimer(room.id, RoundPhase.LEADERBOARD, endsAt);

    this.timers.set(
      roomId,
      setTimeout(() => this.advanceAfterLeaderboard(roomId), LEADERBOARD_PHASE_SECONDS * 1000),
    );
    bumpVersion(room);
    this.emit?.onRoomUpdate(roomId, this.mutation(room));
  }

  private advanceAfterLeaderboard(roomId: string) {
    const room = this.roomsService.getInternalRoom(roomId);
    if (room.round >= room.settings.rounds) {
      this.endMatch(room);
      return;
    }

    room.round += 1;
    room.game.drawerTurnIndex += 1;
    room.state = RoomState.PLAYING;
    this.beginRound(room);
    this.emit?.onRoomUpdate(roomId, this.mutation(room));
  }

  private endMatch(room: InternalRoom) {
    this.clearTimers(room.id);
    room.state = RoomState.FINISHED;
    room.game.phase = null;

    const leaderboard = this.buildLeaderboard(room);
    const winner = leaderboard[0];
    this.emit?.onGameEnd(room.id, {
      winnerId: winner?.playerId ?? null,
      winnerUsername: winner?.username ?? null,
      leaderboard,
    });
    bumpVersion(room);
    this.emit?.onRoomUpdate(room.id, this.mutation(room));
  }

  private buildLeaderboard(room: InternalRoom): LeaderboardEntry[] {
    const entries = Array.from(room.players.values())
      .filter((p) => p.role !== PlayerRole.SPECTATOR)
      .map((p) => ({
        playerId: p.id,
        username: p.username,
        score: room.scoreboard[p.id] ?? p.score,
        roundScore: room.game.roundScores[p.id] ?? 0,
        rank: 0,
      }))
      .sort((a, b) => b.score - a.score);

    entries.forEach((e, i) => {
      e.rank = i + 1;
    });
    return entries;
  }

  private addChatMessage(
    room: InternalRoom,
    playerId: string,
    username: string,
    text: string,
    isGuess: boolean,
    isCorrect: boolean,
  ) {
    const msg: ChatMessage = {
      id: uuidv4(),
      playerId,
      username,
      text: isCorrect ? "✓ Correct!" : text,
      isGuess,
      isCorrect,
      isHidden: isCorrect,
      timestamp: new Date().toISOString(),
    };
    room.game.chatMessages.push(msg);
    if (room.game.chatMessages.length > 100) {
      room.game.chatMessages.shift();
    }
  }

  private matchesWord(guess: string, word: string): boolean {
    return guess.replace(/\s+/g, "") === word.replace(/\s+/g, "").toLowerCase();
  }

  private activePlayers(room: InternalRoom) {
    return Array.from(room.players.values()).filter(
      (p) => p.isConnected && p.role !== PlayerRole.SPECTATOR,
    );
  }

  private clearTimers(roomId: string) {
    const t = this.timers.get(roomId);
    if (t) clearTimeout(t);
    this.timers.delete(roomId);
    const h = this.hintIntervals.get(roomId);
    if (h) clearInterval(h);
    this.hintIntervals.delete(roomId);
  }

  private mutation(room: InternalRoom): RoomMutationResult {
    return { snapshot: toSnapshot(room) };
  }
}
