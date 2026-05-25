import { Injectable } from "@nestjs/common";
import { Difficulty } from "@drawverse/shared";

const WORD_BANK: Record<Difficulty, Record<string, string[]>> = {
  [Difficulty.EASY]: {
    Animals: ["cat", "dog", "fish", "bird", "horse", "rabbit", "mouse"],
    Food: ["pizza", "apple", "bread", "cake", "rice", "egg", "milk"],
    Objects: ["chair", "table", "phone", "book", "lamp", "door", "key"],
    Nature: ["tree", "sun", "rain", "cloud", "flower", "grass", "moon"],
  },
  [Difficulty.MEDIUM]: {
    Animals: ["elephant", "penguin", "dolphin", "giraffe", "octopus"],
    Food: ["spaghetti", "hamburger", "sandwich", "pancake", "avocado"],
    Movies: ["titanic", "frozen", "inception", "matrix", "avatar"],
    Technology: ["computer", "internet", "keyboard", "software", "robot"],
    Sports: ["football", "basketball", "tennis", "swimming", "baseball"],
  },
  [Difficulty.HARD]: {
    Countries: ["germany", "australia", "brazil", "japan", "canada"],
    Celebrities: ["einstein", "shakespeare", "mozart", "picasso"],
    Technology: ["blockchain", "algorithm", "encryption", "satellite"],
    Nature: ["volcano", "hurricane", "ecosystem", "photosynthesis"],
    Memes: ["distracted boyfriend", "doge", "rickroll"],
  },
};

@Injectable()
export class WordsService {
  private readonly recentWords = new Map<string, string[]>();

  pickWords(
    roomId: string,
    difficulty: Difficulty,
    count: number,
  ): string[] {
    const pool: string[] = [];
    const categories = WORD_BANK[difficulty] ?? WORD_BANK[Difficulty.MEDIUM];
    for (const words of Object.values(categories)) {
      pool.push(...words);
    }

    const recent = this.recentWords.get(roomId) ?? [];
    const available = pool.filter(
      (w) => !recent.includes(w.toLowerCase()),
    );
    const source = available.length >= count ? available : pool;

    const picked: string[] = [];
    const used = new Set<string>();
    while (picked.length < count && used.size < source.length) {
      const word =
        source[Math.floor(Math.random() * source.length)].toLowerCase();
      if (!used.has(word)) {
        used.add(word);
        picked.push(word);
      }
    }

    const updatedRecent = [...recent, ...picked].slice(-30);
    this.recentWords.set(roomId, updatedRecent);

    return picked;
  }
}
