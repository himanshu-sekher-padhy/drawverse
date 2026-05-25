# DrawVerse

Real-time multiplayer drawing & guessing game. See [ARCHITECTURE.md](./ARCHITECTURE.md) for the full product spec.

## What's implemented

- **Authentication**: Guest login, email register/login, JWT access + refresh tokens, persistent sessions (localStorage)
- **Lobby**: Public room list, join by code, create room with settings
- **Rooms**: Socket.IO `create-room`, `join-room`, `leave-room`, `room-update`, ready-up, host start (validates min players)

## Quick start

### 1. Start database

```bash
docker compose -f docker/docker-compose.yml up -d
```

### 2. Environment

```bash
cp .env.example .env
cp .env.example apps/backend/.env
```

Edit `DATABASE_URL` if needed (default matches Docker Compose).

### 3. Install & migrate

```bash
pnpm install
pnpm --filter @drawverse/shared build
pnpm --filter @drawverse/socket-types build
pnpm db:push
```

### 4. Run dev servers

```bash
pnpm dev
```

- Frontend: http://localhost:3000
- API + WebSocket: http://localhost:4000

## Flow

1. Open http://localhost:3000 → **Play as Guest** or **Login**
2. Go to **Lobby** → create a room or join by code / public list
3. In the **Room** waiting lobby → ready up → host starts (needs 2+ players)

## API endpoints

| Method | Path | Description |
|--------|------|-------------|
| POST | `/auth/guest` | Guest login `{ username }` |
| POST | `/auth/register` | Register `{ username, email, password }` |
| POST | `/auth/login` | Login `{ email, password }` |
| POST | `/auth/refresh` | Refresh tokens |
| GET | `/auth/me` | Current user (JWT) |
| GET | `/rooms/public` | List public rooms |
| GET | `/health` | Health check |

## Socket events

**Room sync**
- `authenticate` / `session-restored` — auth + reconnect to active room
- `create-room` / `join-room` / `leave-room` / `sync-room` / `get-room`
- `room-update` — versioned full room snapshot (authoritative)
- `lobby-update` — public room list broadcast
- `room-closed` — room destroyed or player kicked

**Player lifecycle**
- `player-lifecycle` — `joined` | `left` | `disconnected` | `reconnected` | `kicked` | `host_changed`

**Lobby**
- `list-rooms` / `set-ready` / `update-settings` / `start-game`
- `kick-player` / `mute-player` (host moderation)

Disconnected players are removed after **30s** grace (`DISCONNECT_GRACE_MS`).

**Drawing sync** (§10–11): stroke packets only, `draw-batch` at 16ms, `canvas-strokes` broadcast, `canvas-diff` on join/sync. Drawer-only during `PLAYING`.
