"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ChatMessage } from "@drawverse/shared";
import { clsx } from "clsx";

interface GuessPanelProps {
  canGuess: boolean;
  hint: string | null;
  wordLength: number;
  revealedWord: string | null;
  messages: ChatMessage[];
  onSendGuess: (guess: string) => void;
}

export function GuessPanel({
  canGuess,
  hint,
  wordLength,
  revealedWord,
  messages,
  onSendGuess,
}: GuessPanelProps) {
  const [input, setInput] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const g = input.trim();
    if (!g || !canGuess) return;
    onSendGuess(g);
    setInput("");
  }

  return (
    <div className="glass rounded-2xl p-4 flex flex-col h-full min-h-[320px]">
      <div className="mb-3">
        <h2 className="font-semibold">Chat & Guesses</h2>
        {revealedWord ? (
          <p className="text-brand-400 font-bold text-xl mt-1 uppercase">
            {revealedWord}
          </p>
        ) : hint ? (
          <p className="text-2xl font-mono tracking-widest text-slate-200 mt-1">
            {hint}
          </p>
        ) : wordLength > 0 ? (
          <p className="text-sm text-slate-500 mt-1">
            {wordLength} letters
          </p>
        ) : null}
      </div>

      <ul className="flex-1 overflow-y-auto space-y-1.5 mb-3 text-sm min-h-0">
        {messages.map((m) => (
          <li
            key={m.id}
            className={clsx(
              "px-2 py-1 rounded",
              m.isCorrect && "text-emerald-400 font-medium",
              !m.isCorrect && m.isGuess && "text-slate-300",
              !m.isGuess && "text-slate-500",
            )}
          >
            <span className="text-slate-500">{m.username}: </span>
            {m.isHidden && m.isCorrect ? "guessed correctly!" : m.text}
          </li>
        ))}
      </ul>

      <form onSubmit={submit} className="flex gap-2">
        <Input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={canGuess ? "Type your guess..." : "Watch the drawer..."}
          disabled={!canGuess}
          autoComplete="off"
        />
        <Button type="submit" disabled={!canGuess || !input.trim()}>
          Guess
        </Button>
      </form>
    </div>
  );
}
