"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Navbar } from "@/components/layout/navbar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuthStore } from "@/stores/auth-store";
import { useRoomStore } from "@/stores/room-store";
import { useSocketStore } from "@/stores/socket-store";
import { Difficulty, MAX_PLAYERS, MIN_PLAYERS } from "@drawverse/shared";
import type { PublicRoomListing } from "@drawverse/shared";

export default function LobbyPage() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const accessToken = useAuthStore((s) => s.accessToken);
  const isConnected = useSocketStore((s) => s.isConnected);

  const publicRooms = useRoomStore((s) => s.publicRooms);
  const fetchPublicRooms = useRoomStore((s) => s.fetchPublicRooms);
  const listRoomsSocket = useRoomStore((s) => s.listRoomsSocket);
  const createRoom = useRoomStore((s) => s.createRoom);
  const joinRoom = useRoomStore((s) => s.joinRoom);
  const isLoading = useRoomStore((s) => s.isLoading);
  const error = useRoomStore((s) => s.error);

  const [joinCode, setJoinCode] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [roomName, setRoomName] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [difficulty, setDifficulty] = useState<Difficulty>(Difficulty.MEDIUM);
  const [maxPlayers, setMaxPlayers] = useState(8);

  useEffect(() => {
    if (!accessToken) {
      router.replace("/login");
      return;
    }
    refreshRooms();
  }, [accessToken, router, isConnected]);

  async function refreshRooms() {
    try {
      if (isConnected) {
        await listRoomsSocket();
      } else {
        await fetchPublicRooms();
      }
    } catch {
      await fetchPublicRooms().catch(() => {});
    }
  }

  async function handleCreate() {
    const room = await createRoom(
      {
        privateRoom: isPrivate,
        difficulty,
        maxPlayers,
        rounds: 3,
        roundDuration: 80,
        hintsEnabled: true,
        wordChoices: 3,
      },
      roomName || undefined,
    );
    router.push(`/room/${room.id}`);
  }

  async function handleJoinCode() {
    const room = await joinRoom({
      roomCode: joinCode.trim().toUpperCase(),
    });
    router.push(`/room/${room.id}`);
  }

  async function handleJoinRoom(listing: PublicRoomListing) {
    const room = await joinRoom({ roomId: listing.id });
    router.push(`/room/${room.id}`);
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-slate-400">Redirecting to login...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="max-w-4xl mx-auto w-full px-4 py-8 flex-1">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="font-display text-3xl font-bold">Game Lobby</h1>
            <p className="text-slate-400 text-sm mt-1">
              Hi {user.username}!{" "}
              <span
                className={
                  isConnected ? "text-emerald-400" : "text-amber-400"
                }
              >
                {isConnected ? "● Connected" : "○ Connecting..."}
              </span>
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setShowCreate(!showCreate)}>
              {showCreate ? "Cancel" : "+ Create Room"}
            </Button>
            <Button variant="ghost" onClick={refreshRooms}>
              Refresh
            </Button>
          </div>
        </div>

        {showCreate && (
          <section className="glass rounded-2xl p-6 mb-8 space-y-4">
            <h2 className="font-semibold text-lg">Create a room</h2>
            <Input
              placeholder="Room name (optional)"
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
            />
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="text-sm text-slate-400">Max players</label>
                <Input
                  type="number"
                  min={MIN_PLAYERS}
                  max={MAX_PLAYERS}
                  value={maxPlayers}
                  onChange={(e) =>
                    setMaxPlayers(
                      Math.min(
                        MAX_PLAYERS,
                        Math.max(MIN_PLAYERS, Number(e.target.value)),
                      ),
                    )
                  }
                />
              </div>
              <div>
                <label className="text-sm text-slate-400">Difficulty</label>
                <select
                  className="w-full px-4 py-2.5 rounded-xl glass bg-slate-900/50 text-slate-100"
                  value={difficulty}
                  onChange={(e) =>
                    setDifficulty(e.target.value as Difficulty)
                  }
                >
                  {Object.values(Difficulty).map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-300">
              <input
                type="checkbox"
                checked={isPrivate}
                onChange={(e) => setIsPrivate(e.target.checked)}
                className="rounded"
              />
              Private room (hidden from public list)
            </label>
            <Button
              className="w-full"
              onClick={handleCreate}
              disabled={isLoading}
            >
              {isLoading ? "Creating..." : "Create & Enter Room"}
            </Button>
          </section>
        )}

        <section className="glass rounded-2xl p-6 mb-8">
          <h2 className="font-semibold mb-4">Join with code</h2>
          <div className="flex gap-2">
            <Input
              placeholder="ABCDEF"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              maxLength={6}
              className="font-mono tracking-widest uppercase"
            />
            <Button onClick={handleJoinCode} disabled={joinCode.length < 4 || isLoading}>
              Join
            </Button>
          </div>
        </section>

        {error && (
          <p className="text-red-400 text-sm mb-4 text-center">{error}</p>
        )}

        <section>
          <h2 className="font-semibold text-lg mb-4">Public rooms</h2>
          {publicRooms.length === 0 ? (
            <p className="text-slate-500 text-center py-12 glass rounded-2xl">
              No public rooms yet — create one!
            </p>
          ) : (
            <ul className="space-y-3">
              {publicRooms.map((r) => (
                <li
                  key={r.id}
                  className="glass rounded-xl p-4 flex items-center justify-between gap-4 hover:border-brand-500/30 transition-colors"
                >
                  <div>
                    <p className="font-semibold">{r.name}</p>
                    <p className="text-sm text-slate-400">
                      Host: {r.hostUsername} · {r.difficulty} · Code:{" "}
                      <span className="font-mono text-brand-400">{r.code}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm text-slate-400">
                      {r.playerCount}/{r.maxPlayers}
                    </span>
                    <Button
                      size="sm"
                      onClick={() => handleJoinRoom(r)}
                      disabled={isLoading}
                    >
                      Join
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
