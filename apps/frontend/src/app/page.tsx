import Link from "next/link";
import { Navbar } from "@/components/layout/navbar";
import { Button } from "@/components/ui/button";

export default function LandingPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 flex flex-col items-center justify-center px-4 text-center">
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-1/4 -left-32 w-96 h-96 bg-brand-500/20 rounded-full blur-3xl" />
          <div className="absolute bottom-1/4 -right-32 w-96 h-96 bg-accent-purple/20 rounded-full blur-3xl" />
        </div>
        <h1 className="font-display text-5xl md:text-7xl font-bold mb-4 relative">
          Draw.
          <span className="text-brand-400"> Guess.</span>
          <br />
          Win.
        </h1>
        <p className="text-slate-400 text-lg max-w-md mb-10 relative">
          Real-time multiplayer drawing game. Join a room, take turns drawing,
          and race to guess the word first.
        </p>
        <div className="flex flex-wrap gap-4 justify-center relative">
          <Link href="/login?mode=guest">
            <Button size="lg">Play Now — Guest</Button>
          </Link>
          <Link href="/lobby">
            <Button variant="secondary" size="lg">
              Browse Lobby
            </Button>
          </Link>
        </div>
        <p className="mt-8 text-sm text-slate-500 relative">
          2–12 players · No download · Free to play
        </p>
      </main>
    </div>
  );
}
