import { Difficulty } from "./enums";

export const BASE_GUESS_POINTS = 100;
export const DRAWER_POINTS_PER_GUESSER = 50;
export const PERFECT_ROUND_BONUS = 100;
export const WORD_CHOICE_SECONDS = 15;
export const REVEAL_PHASE_SECONDS = 4;
export const LEADERBOARD_PHASE_SECONDS = 5;
export const MAX_GUESSES_PER_SECOND = 5;

export function comboMultiplier(correctOrderInRound: number): number {
  if (correctOrderInRound >= 5) return 2;
  if (correctOrderInRound >= 3) return 1.5;
  if (correctOrderInRound >= 2) return 1.2;
  return 1;
}

export function difficultyMultiplier(difficulty: Difficulty): number {
  switch (difficulty) {
    case Difficulty.EASY:
      return 1;
    case Difficulty.HARD:
      return 1.5;
    default:
      return 1.2;
  }
}

export function calculateGuesserScore(
  remainingMs: number,
  totalMs: number,
  correctOrderInRound: number,
  difficulty: Difficulty,
): number {
  const timeBonus = Math.floor((remainingMs / Math.max(totalMs, 1)) * 100);
  const combo = comboMultiplier(correctOrderInRound);
  const diff = difficultyMultiplier(difficulty);
  return Math.floor((BASE_GUESS_POINTS + timeBonus) * combo * diff);
}

export function calculateDrawerScore(
  correctCount: number,
  allActiveGuessed: boolean,
): number {
  return (
    correctCount * DRAWER_POINTS_PER_GUESSER +
    (allActiveGuessed && correctCount > 0 ? PERFECT_ROUND_BONUS : 0)
  );
}

export function buildHintDisplay(word: string, lettersRevealed: number): string {
  if (!word) return "";
  let revealed = 0;
  return word
    .split("")
    .map((ch) => {
      if (ch === " ") return " ";
      if (revealed < lettersRevealed) {
        revealed++;
        return ch.toUpperCase();
      }
      return "_";
    })
    .join(lettersRevealed > 0 ? " " : "");
}
