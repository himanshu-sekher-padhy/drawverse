"use client";

import { Button } from "@/components/ui/button";

interface WordPickerProps {
  words: string[];
  onSelect: (word: string) => void;
}

export function WordPicker({ words, onSelect }: WordPickerProps) {
  if (words.length === 0) return null;

  return (
    <div className="glass rounded-2xl p-6 space-y-4">
      <h2 className="font-semibold text-lg">Pick a word to draw</h2>
      <p className="text-sm text-slate-400">Choose within the timer</p>
      <div className="grid gap-2">
        {words.map((w) => (
          <Button
            key={w}
            variant="secondary"
            className="w-full justify-start text-lg capitalize"
            onClick={() => onSelect(w)}
          >
            {w}
          </Button>
        ))}
      </div>
    </div>
  );
}
