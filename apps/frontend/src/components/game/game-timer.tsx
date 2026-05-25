"use client";

import { RoundPhase } from "@drawverse/shared";
import { clsx } from "clsx";

interface GameTimerProps {
  phase: string | null;
  secondsRemaining: number;
  round: number;
  totalRounds: number;
}

const phaseLabels: Record<string, string> = {
  [RoundPhase.WORD_CHOICE]: "Choose a word",
  [RoundPhase.DRAWING]: "Draw & guess",
  [RoundPhase.REVEAL]: "Reveal",
  [RoundPhase.LEADERBOARD]: "Leaderboard",
};

export function GameTimer({
  phase,
  secondsRemaining,
  round,
  totalRounds,
}: GameTimerProps) {
  const urgent = secondsRemaining <= 10;

  return (
    <div
      className={clsx(
        "flex items-center justify-between px-4 py-3 rounded-xl glass",
        urgent && "border border-amber-500/40",
      )}
    >
      <div>
        <p className="text-xs text-slate-500 uppercase tracking-wide">
          Round {round}/{totalRounds}
        </p>
        <p className="font-semibold text-slate-200">
          {phase ? phaseLabels[phase] ?? phase : "Waiting"}
        </p>
      </div>
      <div
        className={clsx(
          "font-display text-3xl font-bold tabular-nums",
          urgent ? "text-amber-400" : "text-brand-400",
        )}
      >
        {secondsRemaining}s
      </div>
    </div>
  );
}
