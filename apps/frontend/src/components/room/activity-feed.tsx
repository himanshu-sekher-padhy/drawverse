"use client";

import type { PlayerLifecyclePayload } from "@drawverse/socket-types";
import { clsx } from "clsx";

function formatMessage(event: PlayerLifecyclePayload): string {
  switch (event.action) {
    case "joined":
      return `${event.username} joined the room`;
    case "left":
      return `${event.username} left the room`;
    case "disconnected":
      return `${event.username} disconnected`;
    case "reconnected":
      return `${event.username} reconnected`;
    case "kicked":
      return `${event.username} was kicked${event.meta?.reason ? `: ${event.meta.reason}` : ""}`;
    case "host_changed":
      return `${event.meta?.newHostUsername ?? event.username} is now the host`;
    default:
      return `${event.username} — ${event.action}`;
  }
}

const actionStyles: Record<string, string> = {
  joined: "text-emerald-400",
  left: "text-slate-400",
  disconnected: "text-amber-400",
  reconnected: "text-brand-400",
  kicked: "text-red-400",
  host_changed: "text-amber-300",
};

export function ActivityFeed({ events }: { events: PlayerLifecyclePayload[] }) {
  if (events.length === 0) {
    return (
      <p className="text-sm text-slate-500 text-center py-4">
        Room activity will appear here
      </p>
    );
  }

  return (
    <ul className="space-y-2 max-h-48 overflow-y-auto text-sm">
      {events.map((e) => (
        <li
          key={`${e.timestamp}-${e.action}-${e.playerId}`}
          className={clsx(
            "px-2 py-1 rounded",
            actionStyles[e.action] ?? "text-slate-300",
          )}
        >
          <span className="text-slate-500 text-xs mr-2">
            {new Date(e.timestamp).toLocaleTimeString()}
          </span>
          {formatMessage(e)}
        </li>
      ))}
    </ul>
  );
}
