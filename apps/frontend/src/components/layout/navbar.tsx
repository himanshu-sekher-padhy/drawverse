"use client";

import Link from "next/link";
import { useAuthStore } from "@/stores/auth-store";
import { Button } from "@/components/ui/button";

export function Navbar() {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);

  return (
    <header className="sticky top-0 z-50 border-b border-slate-800/80 glass">
      <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between">
        <Link
          href="/"
          className="font-display font-bold text-xl bg-gradient-to-r from-brand-400 to-accent-pink bg-clip-text text-transparent"
        >
          DrawVerse
        </Link>
        <nav className="flex items-center gap-4">
          {user ? (
            <>
              <Link
                href="/lobby"
                className="text-sm text-slate-300 hover:text-white"
              >
                Lobby
              </Link>
              <span className="text-sm text-slate-400">
                {user.username}
                {user.isGuest && (
                  <span className="ml-1 text-xs text-slate-500">(guest)</span>
                )}
              </span>
              <Button variant="ghost" size="sm" onClick={logout}>
                Log out
              </Button>
            </>
          ) : (
            <>
              <Link href="/login">
                <Button variant="ghost" size="sm">
                  Log in
                </Button>
              </Link>
              <Link href="/login?mode=guest">
                <Button size="sm">Play as Guest</Button>
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
