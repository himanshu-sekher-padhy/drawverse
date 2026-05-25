"use client";

import type { LeaderboardEntry } from "@drawverse/shared";
import { clsx } from "clsx";

interface LeaderboardPanelProps {
  title: string;
  entries: LeaderboardEntry[];
  highlightWord?: string | null;
}

export function LeaderboardPanel({
  title,
  entries,
  highlightWord,
}: LeaderboardPanelProps) {
  return (
    <div className="glass rounded-2xl p-6">
      <h2 className="font-semibold text-lg mb-2">{title}</h2>
      {highlightWord && (
        <p className="text-sm text-slate-400 mb-4">
          The word was:{" "}
          <span className="text-brand-400 font-bold uppercase">
            {highlightWord}
          </span>
        </p>
      )}
      <ol className="space-y-2">
        {entries.map((e) => (
          <li
            key={e.playerId}
            className={clsx(
              "flex justify-between items-center px-3 py-2 rounded-lg",
              e.rank === 1 && "bg-amber-500/10 border border-amber-500/30",
            )}
          >
            <span>
              <span className="text-slate-500 mr-2">#{e.rank}</span>
              {e.username}
            </span>
            <span className="text-right">
              <span className="font-bold text-brand-400">{e.score}</span>
              {e.roundScore > 0 && (
                <span className="text-xs text-emerald-400 ml-2">
                  +{e.roundScore}
                </span>
              )}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
