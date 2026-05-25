import { Injectable } from "@nestjs/common";
import { MAX_GUESSES_PER_SECOND } from "@drawverse/shared";

@Injectable()
export class ChatService {
  private readonly guessRates = new Map<string, { count: number; resetAt: number }>();

  checkGuessRate(userId: string): boolean {
    const now = Date.now();
    let bucket = this.guessRates.get(userId);
    if (!bucket || now > bucket.resetAt) {
      bucket = { count: 0, resetAt: now + 1000 };
      this.guessRates.set(userId, bucket);
    }
    bucket.count += 1;
    return bucket.count <= MAX_GUESSES_PER_SECOND;
  }
}
