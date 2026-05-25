import type { ChatMessage, LeaderboardEntry } from "@drawverse/shared";

export interface ChooseWordPayload {
  roomId: string;
  word: string;
}

export interface SendGuessPayload {
  roomId: string;
  guess: string;
}

export interface CorrectGuessPayload {
  roomId: string;
  playerId: string;
  username: string;
  points: number;
  word: string;
}

export interface WordOptionsPayload {
  roomId: string;
  words: string[];
  expiresAt: string;
}

export interface GameTimerPayload {
  roomId: string;
  phase: string;
  endsAt: string;
  secondsRemaining: number;
}

export interface HintUpdatePayload {
  roomId: string;
  hint: string;
}

export interface ChatMessagePayload {
  roomId: string;
  message: ChatMessage;
}

export interface RoundEndPayload {
  roomId: string;
  word: string;
  leaderboard: LeaderboardEntry[];
  round: number;
}

export interface GameEndPayload {
  roomId: string;
  winnerId: string | null;
  winnerUsername: string | null;
  leaderboard: LeaderboardEntry[];
}

export interface TypingPayload {
  roomId: string;
  playerId: string;
  username: string;
  isTyping: boolean;
}
