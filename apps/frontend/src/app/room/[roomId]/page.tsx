"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Navbar } from "@/components/layout/navbar";
import { ActivityFeed } from "@/components/room/activity-feed";
import { CanvasToolbar } from "@/components/canvas/canvas-toolbar";
import { GameTimer } from "@/components/game/game-timer";
import { GuessPanel } from "@/components/game/guess-panel";
import { LeaderboardPanel } from "@/components/game/leaderboard-panel";
import { WordPicker } from "@/components/game/word-picker";
import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/stores/auth-store";
import { useCanvasStore } from "@/stores/canvas-store";
import { useGameStore } from "@/stores/game-store";
import { useRoomStore } from "@/stores/room-store";
import { useSocketStore } from "@/stores/socket-store";
import { SocketEvents } from "@drawverse/socket-types";
import {
  DISCONNECT_GRACE_MS,
  MIN_PLAYERS,
  PlayerRole,
  RoomState,
  RoundPhase,
} from "@drawverse/shared";
import { clsx } from "clsx";

const DrawingCanvas = dynamic(
  () =>
    import("@/components/canvas/drawing-canvas").then((m) => m.DrawingCanvas),
  {
    ssr: false,
    loading: () => (
      <div className="h-[480px] glass rounded-2xl animate-pulse" />
    ),
  },
);

export default function RoomPage() {
  const params = useParams();
  const roomId = params.roomId as string;
  const router = useRouter();

  const user = useAuthStore((s) => s.user);
  const accessToken = useAuthStore((s) => s.accessToken);
  const room = useRoomStore((s) => s.room);
  const lifecycleLog = useRoomStore((s) => s.lifecycleLog);
  const roomClosedReason = useRoomStore((s) => s.roomClosedReason);
  const joinRoom = useRoomStore((s) => s.joinRoom);
  const syncRoom = useRoomStore((s) => s.syncRoom);
  const leaveRoom = useRoomStore((s) => s.leaveRoom);
  const setReady = useRoomStore((s) => s.setReady);
  const kickPlayer = useRoomStore((s) => s.kickPlayer);
  const isLoading = useRoomStore((s) => s.isLoading);
  const error = useRoomStore((s) => s.error);
  const socket = useSocketStore((s) => s.socket);
  const isConnected = useSocketStore((s) => s.isConnected);

  const tool = useCanvasStore((s) => s.tool);
  const color = useCanvasStore((s) => s.color);
  const brush = useCanvasStore((s) => s.brush);
  const setTool = useCanvasStore((s) => s.setTool);
  const setColor = useCanvasStore((s) => s.setColor);
  const setBrush = useCanvasStore((s) => s.setBrush);
  const setCanDraw = useCanvasStore((s) => s.setCanDraw);
  const emitClear = useCanvasStore((s) => s.emitClear);
  const emitUndo = useCanvasStore((s) => s.emitUndo);
  const emitRedo = useCanvasStore((s) => s.emitRedo);

  const wordOptions = useGameStore((s) => s.wordOptions);
  const timer = useGameStore((s) => s.timer);
  const hint = useGameStore((s) => s.hint);
  const chatMessages = useGameStore((s) => s.chatMessages);
  const roundLeaderboard = useGameStore((s) => s.roundLeaderboard);
  const matchLeaderboard = useGameStore((s) => s.matchLeaderboard);
  const lastRoundWord = useGameStore((s) => s.lastRoundWord);
  const matchWinner = useGameStore((s) => s.matchWinner);
  const chooseWord = useGameStore((s) => s.chooseWord);
  const sendGuess = useGameStore((s) => s.sendGuess);

  const [joined, setJoined] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);

  const game = room?.game;
  const phase = game?.phase ?? null;
  const isMatchActive =
    room?.state === RoomState.PLAYING ||
    room?.state === RoomState.ROUND_END;
  const isFinished = room?.state === RoomState.FINISHED;
  const isWaiting = room?.state === RoomState.WAITING;
  const isDrawer = !!user && room?.drawerId === user.id;
  const showWordPicker = isDrawer && phase === RoundPhase.WORD_CHOICE;
  const showCanvas = phase === RoundPhase.DRAWING;
  const showReveal = phase === RoundPhase.REVEAL;
  const showRoundLeaderboard = phase === RoundPhase.LEADERBOARD;

  useEffect(() => {
    if (!accessToken) {
      router.replace("/login");
      return;
    }
    if (roomClosedReason) {
      router.replace("/lobby");
      return;
    }
    if (!isConnected) return;

    if (room?.id === roomId) {
      syncRoom(roomId).then(() => setJoined(true)).catch(() => setJoined(true));
      return;
    }

    joinRoom({ roomId })
      .then(() => setJoined(true))
      .catch(() => {});
  }, [accessToken, roomId, room?.id, isConnected, roomClosedReason, joinRoom, syncRoom, router]);

  useEffect(() => {
    setCanDraw(showCanvas && isDrawer);
  }, [showCanvas, isDrawer, setCanDraw]);

  useEffect(() => {
    if (!timer?.endsAt) {
      setSecondsLeft(0);
      return;
    }
    const tick = () => {
      const sec = Math.max(
        0,
        Math.ceil((new Date(timer.endsAt).getTime() - Date.now()) / 1000),
      );
      setSecondsLeft(sec);
    };
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [timer?.endsAt]);

  useEffect(() => {
    if (game?.hint) {
      useGameStore.getState().setHint(game.hint);
    }
  }, [game?.hint]);

  const me = room?.players.find((p) => p.id === user?.id);
  const isHost = me?.isHost ?? false;
  const activePlayers =
    room?.players.filter((p) => p.role !== PlayerRole.SPECTATOR) ?? [];
  const connectedActive = activePlayers.filter((p) => p.isConnected);
  const canStart =
    isHost &&
    isWaiting &&
    connectedActive.length >= MIN_PLAYERS &&
    connectedActive.every((p) => p.isReady || p.isHost);

  const sortedPlayers = [...(room?.players ?? [])].sort(
    (a, b) => (room?.scoreboard[b.id] ?? b.score) - (room?.scoreboard[a.id] ?? a.score),
  );

  async function handleLeave() {
    await leaveRoom();
    router.push("/lobby");
  }

  async function handleReady() {
    await setReady(!me?.isReady);
  }

  function handleStartGame() {
    socket?.emit(SocketEvents.START_GAME, { roomId }, () => {});
  }

  async function handleKick(playerId: string) {
    if (!confirm("Kick this player?")) return;
    await kickPlayer(playerId, "Removed by host");
  }

  if (!user) return null;

  if (!joined || !room) {
    return (
      <div className="min-h-screen">
        <Navbar />
        <div className="flex items-center justify-center py-32 text-slate-400">
          {isLoading ? "Syncing room..." : error ?? "Loading room..."}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="max-w-6xl mx-auto w-full px-4 py-6 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
          <div>
            <p className="text-sm text-slate-500 uppercase tracking-wide">
              {isWaiting ? "Waiting lobby" : isFinished ? "Match over" : "Live match"}
            </p>
            <h1 className="font-display text-2xl font-bold">{room.code}</h1>
            <p className="text-slate-400 text-sm">
              {isConnected ? "● Connected" : "○ Reconnecting..."}
              {isMatchActive && game && (
                <>
                  {" "}
                  · Round {game.round}/{game.totalRounds}
                </>
              )}
            </p>
          </div>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              onClick={() => navigator.clipboard.writeText(room.code)}
            >
              Copy code
            </Button>
            <Button variant="ghost" onClick={handleLeave}>
              Leave
            </Button>
          </div>
        </div>

        {error && <p className="text-red-400 text-sm mb-4">{error}</p>}

        {isFinished && matchLeaderboard.length > 0 && (
          <section className="mb-6">
            <LeaderboardPanel
              title={
                matchWinner.username
                  ? `🏆 ${matchWinner.username} wins!`
                  : "Final standings"
              }
              entries={matchLeaderboard}
            />
          </section>
        )}

        {isMatchActive && (
          <GameTimer
            phase={phase}
            secondsRemaining={secondsLeft || timer?.secondsRemaining || 0}
            round={game?.round ?? 1}
            totalRounds={game?.totalRounds ?? room.settings.rounds}
          />
        )}

        {showWordPicker && (
          <section className="my-4">
            <WordPicker
              words={wordOptions}
              onSelect={(w) => chooseWord(roomId, w)}
            />
          </section>
        )}

        {isMatchActive && !showRoundLeaderboard && !showReveal && (
          <div className="grid lg:grid-cols-[200px_1fr_280px] gap-4 mt-4">
            <aside className="glass rounded-2xl p-4 order-2 lg:order-1">
              <h2 className="font-semibold text-sm mb-3 text-slate-400">
                Leaderboard
              </h2>
              <ol className="space-y-2 text-sm">
                {sortedPlayers.map((p, i) => (
                  <li
                    key={p.id}
                    className={clsx(
                      "flex justify-between",
                      p.id === user.id && "text-brand-400",
                    )}
                  >
                    <span>
                      {i + 1}. {p.username}
                    </span>
                    <span>{room.scoreboard[p.id] ?? p.score}</span>
                  </li>
                ))}
              </ol>
            </aside>

            <section className="order-1 lg:order-2 space-y-3">
              {showCanvas && (
                <>
                  <CanvasToolbar
                    canDraw={isDrawer}
                    tool={tool}
                    color={color}
                    brush={brush}
                    onToolChange={setTool}
                    onColorChange={setColor}
                    onBrushChange={setBrush}
                    onUndo={() => emitUndo(roomId)}
                    onRedo={() => emitRedo(roomId)}
                    onClear={() => emitClear(roomId)}
                  />
                  <DrawingCanvas roomId={roomId} canDraw={isDrawer} />
                </>
              )}
              {!showCanvas && !showWordPicker && (
                <div className="glass rounded-2xl p-12 text-center text-slate-400">
                  Waiting for next phase...
                </div>
              )}
            </section>

            <aside className="order-3">
              <GuessPanel
                canGuess={
                  showCanvas &&
                  !isDrawer &&
                  me?.role !== PlayerRole.SPECTATOR &&
                  !game?.correctPlayerIds.includes(user.id)
                }
                hint={hint ?? game?.hint ?? null}
                wordLength={game?.wordLength ?? 0}
                revealedWord={game?.revealedWord ?? null}
                messages={chatMessages}
                onSendGuess={(g) => sendGuess(roomId, g)}
              />
            </aside>
          </div>
        )}

        {showReveal && (
          <section className="my-6 text-center glass rounded-2xl p-8">
            <p className="text-sm text-slate-500 mb-2">The word was</p>
            <p className="text-4xl font-display font-bold text-brand-400 uppercase">
              {game?.revealedWord}
            </p>
          </section>
        )}

        {showRoundLeaderboard && roundLeaderboard.length > 0 && (
          <section className="my-4">
            <LeaderboardPanel
              title="Round scores"
              entries={roundLeaderboard}
              highlightWord={lastRoundWord}
            />
          </section>
        )}

        {isWaiting && (
          <div className="grid md:grid-cols-2 gap-6 mt-6">
            <section className="glass rounded-2xl p-6">
              <h2 className="font-semibold mb-4">
                Players ({connectedActive.length}/{room.settings.maxPlayers})
              </h2>
              <ul className="space-y-2">
                {room.players.map((p) => (
                  <li
                    key={p.id}
                    className={clsx(
                      "flex items-center justify-between px-3 py-2 rounded-lg",
                      p.id === user.id &&
                        "bg-brand-500/10 border border-brand-500/20",
                    )}
                  >
                    <span>
                      {p.username}
                      {p.isHost && (
                        <span className="ml-2 text-xs text-amber-400">HOST</span>
                      )}
                    </span>
                    <span className="text-sm">
                      {p.isReady ? (
                        <span className="text-emerald-400">Ready</span>
                      ) : (
                        <span className="text-slate-500">Not ready</span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
              {me && me.role !== PlayerRole.SPECTATOR && (
                <Button
                  className="w-full mt-4"
                  variant={me.isReady ? "secondary" : "primary"}
                  onClick={handleReady}
                >
                  {me.isReady ? "Unready" : "Ready up"}
                </Button>
              )}
              {isHost && (
                <Button
                  className="w-full mt-2"
                  onClick={handleStartGame}
                  disabled={!canStart}
                >
                  {canStart ? "Start game" : `Need ${MIN_PLAYERS}+ ready players`}
                </Button>
              )}
            </section>
            <section className="glass rounded-2xl p-6">
              <h2 className="font-semibold mb-3">Activity</h2>
              <ActivityFeed events={lifecycleLog} />
              <p className="text-xs text-slate-500 mt-4">
                Offline grace: {DISCONNECT_GRACE_MS / 1000}s
              </p>
            </section>
          </div>
        )}

        <p className="text-center mt-8">
          <Link href="/lobby" className="text-sm text-slate-500 hover:text-brand-400">
            ← Back to lobby
          </Link>
        </p>
      </main>
    </div>
  );
}
