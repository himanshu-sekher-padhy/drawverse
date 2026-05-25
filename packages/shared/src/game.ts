import type { Difficulty } from "./enums";

export enum RoundPhase {
  WORD_CHOICE = "WORD_CHOICE",
  DRAWING = "DRAWING",
  REVEAL = "REVEAL",
  LEADERBOARD = "LEADERBOARD",
}

export interface GamePublicState {
  phase: RoundPhase | null;
  round: number;
  totalRounds: number;
  timerEndsAt: string | null;
  hint: string | null;
  wordLength: number;
  revealedWord: string | null;
  drawerId: string | null;
  correctPlayerIds: string[];
  roundScores: Record<string, number>;
}

export interface LeaderboardEntry {
  playerId: string;
  username: string;
  score: number;
  roundScore: number;
  rank: number;
}

export interface ChatMessage {
  id: string;
  playerId: string;
  username: string;
  text: string;
  isGuess: boolean;
  isCorrect: boolean;
  isHidden: boolean;
  timestamp: string;
}
