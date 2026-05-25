"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Navbar } from "@/components/layout/navbar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuthStore } from "@/stores/auth-store";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const defaultMode = searchParams.get("mode") === "guest" ? "guest" : "login";

  const [mode, setMode] = useState<"guest" | "login" | "register">(
    defaultMode === "guest" ? "guest" : "login",
  );
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const { guestLogin, login, register, isLoading, error, clearError } =
    useAuthStore();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    clearError();
    try {
      if (mode === "guest") {
        await guestLogin(username.trim());
      } else if (mode === "login") {
        await login(email, password);
      } else {
        await register(username.trim(), email, password);
      }
      router.push("/lobby");
    } catch {
      /* error in store */
    }
  }

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <h1 className="font-display text-3xl font-bold mb-2 text-center">
        {mode === "guest"
          ? "Play as Guest"
          : mode === "login"
            ? "Welcome back"
            : "Create account"}
      </h1>
      <p className="text-slate-400 text-center mb-8 text-sm">
        {mode === "guest"
          ? "Pick a display name — no account required"
          : "Sign in to save stats and progress"}
      </p>

      <div className="flex gap-2 mb-6 p-1 glass rounded-xl">
        {(["guest", "login", "register"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => {
              setMode(m);
              clearError();
            }}
            className={`flex-1 py-2 text-sm rounded-lg transition-colors ${
              mode === m
                ? "bg-brand-600 text-white"
                : "text-slate-400 hover:text-white"
            }`}
          >
            {m === "guest" ? "Guest" : m === "login" ? "Login" : "Sign up"}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 glass rounded-2xl p-6">
        {(mode === "guest" || mode === "register") && (
          <div>
            <label className="block text-sm text-slate-400 mb-1">Username</label>
            <Input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Your display name"
              required
              minLength={2}
              maxLength={20}
            />
          </div>
        )}
        {mode !== "guest" && (
          <>
            <div>
              <label className="block text-sm text-slate-400 mb-1">Email</label>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                required
              />
            </div>
            <div>
              <label className="block text-sm text-slate-400 mb-1">Password</label>
              <Input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                minLength={6}
              />
            </div>
          </>
        )}
        {error && (
          <p className="text-red-400 text-sm text-center">{error}</p>
        )}
        <Button type="submit" className="w-full" disabled={isLoading}>
          {isLoading
            ? "Loading..."
            : mode === "guest"
              ? "Enter Lobby"
              : mode === "login"
                ? "Log in"
                : "Create account"}
        </Button>
      </form>

      <p className="text-center text-sm text-slate-500 mt-6">
        <Link href="/" className="hover:text-brand-400">
          ← Back to home
        </Link>
      </p>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="min-h-screen">
      <Navbar />
      <Suspense fallback={<div className="text-center py-20">Loading...</div>}>
        <LoginForm />
      </Suspense>
    </div>
  );
}
