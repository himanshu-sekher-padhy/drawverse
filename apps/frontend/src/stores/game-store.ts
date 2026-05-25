import { create } from "zustand";
import { SocketEvents } from "@drawverse/socket-types";
import type {
  ChatMessage,
  GameEndPayload,
  GameTimerPayload,
  RoundEndPayload,
  WordOptionsPayload,
} from "@drawverse/socket-types";
import type { LeaderboardEntry } from "@drawverse/shared";
import { useSocketStore } from "./socket-store";

interface GameState {
  wordOptions: string[];
  wordChoiceExpiresAt: string | null;
  timer: GameTimerPayload | null;
  hint: string | null;
  chatMessages: ChatMessage[];
  roundLeaderboard: LeaderboardEntry[];
  matchLeaderboard: LeaderboardEntry[];
  lastRoundWord: string | null;
  matchWinner: { id: string | null; username: string | null };
  setWordOptions: (payload: WordOptionsPayload) => void;
  setTimer: (payload: GameTimerPayload) => void;
  setHint: (hint: string) => void;
  addChatMessage: (msg: ChatMessage) => void;
  setRoundEnd: (payload: RoundEndPayload) => void;
  setGameEnd: (payload: GameEndPayload) => void;
  chooseWord: (roomId: string, word: string) => void;
  sendGuess: (roomId: string, guess: string) => void;
  reset: () => void;
}

export const useGameStore = create<GameState>((set, get) => ({
  wordOptions: [],
  wordChoiceExpiresAt: null,
  timer: null,
  hint: null,
  chatMessages: [],
  roundLeaderboard: [],
  matchLeaderboard: [],
  lastRoundWord: null,
  matchWinner: { id: null, username: null },

  setWordOptions(payload) {
    set({
      wordOptions: payload.words,
      wordChoiceExpiresAt: payload.expiresAt,
    });
  },

  setTimer(payload) {
    set({ timer: payload });
  },

  setHint(hint) {
    set({ hint });
  },

  addChatMessage(msg) {
    set((s) => ({
      chatMessages: [...s.chatMessages, msg].slice(-80),
    }));
  },

  setRoundEnd(payload) {
    set({
      roundLeaderboard: payload.leaderboard,
      lastRoundWord: payload.word,
      chatMessages: [],
    });
  },

  setGameEnd(payload) {
    set({
      matchLeaderboard: payload.leaderboard,
      matchWinner: {
        id: payload.winnerId,
        username: payload.winnerUsername,
      },
    });
  },

  chooseWord(roomId, word) {
    useSocketStore.getState().socket?.emit(SocketEvents.CHOOSE_WORD, {
      roomId,
      word,
    });
  },

  sendGuess(roomId, guess) {
    useSocketStore.getState().socket?.emit(SocketEvents.SEND_GUESS, {
      roomId,
      guess,
    });
  },

  reset() {
    set({
      wordOptions: [],
      wordChoiceExpiresAt: null,
      timer: null,
      hint: null,
      chatMessages: [],
      roundLeaderboard: [],
      matchLeaderboard: [],
      lastRoundWord: null,
      matchWinner: { id: null, username: null },
    });
  },
}));
