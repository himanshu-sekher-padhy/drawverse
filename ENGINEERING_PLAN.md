# DrawVerse — Engineering Plan

> Derived strictly from `ARCHITECTURE.md`. This document is the implementation contract for all development work. Do not implement features outside these phases without updating this plan.

---

## 1. Architecture Analysis

### 1.1 Product Summary

**DrawVerse** is a real-time multiplayer drawing-and-guessing game (Skribbl.io / Gartic.io style) with a modern gaming-dashboard UX. Players join rooms (2–12), rotate drawer/guesser roles, draw on a shared canvas, guess in chat, and compete on speed-based scoring with combos and XP progression.

### 1.2 Architectural Style

| Layer | Responsibility |
|-------|----------------|
| **Client (Next.js)** | UI, canvas (Fabric.js), local state (Zustand), Socket.IO client |
| **Transport** | Socket.IO — all real-time game, draw, chat, moderation |
| **Gateway** | NestJS WebSocket gateway — auth, rate limits, event routing |
| **Game Engine** | Authoritative match/round state machine, timers, role rotation |
| **Services** | Room, Word, Chat, Score — domain logic isolated from transport |
| **Persistence** | PostgreSQL (Prisma) — users, matches, words, social |
| **Cache / Queue** | Redis — room snapshots, sessions; BullMQ — async jobs |
| **Storage** | Cloudinary / S3 — avatars, optional replay assets |

### 1.3 Data Flow (Authoritative Server)

```
Client UI
  → Socket.IO emit (draw, guess, room, chat)
  → Gateway (JWT validate, rate limit)
  → Game Engine (state transitions, timers)
  → Services (word pick, score calc, chat filter)
  → Redis (hot room state) + PostgreSQL (durable records)
  → Socket.IO broadcast (room-update, strokes, leaderboard)
  → Client UI (Zustand + canvas apply)
```

**Critical constraints from spec:**

- **Stroke packets only** — never full-canvas sync per frame; throttle ~16ms, optional msgpack + batching.
- **Server-authoritative** — guesses, scores, timers, winners validated server-side.
- **Anti-cheat** — 5 guesses/sec, mute on spam, hide correct answers in chat, no client-trusted points.

### 1.4 Room State Machine

```
CREATED → WAITING → STARTING → PLAYING ⇄ ROUND_END → FINISHED → CLOSED
```

In-round sub-states: `DRAWER SELECTED → WORD CHOICE (15s) → DRAWING (60–120s) → GUESSING → REVEAL → LEADERBOARD → NEXT ROUND`.

### 1.5 Deployment Topology

| Component | Target |
|-----------|--------|
| Frontend | Vercel |
| API + WS | Railway / AWS ECS / Render |
| PostgreSQL | Neon |
| Redis | Upstash |
| Assets | Cloudinary / S3 |
| Observability | Sentry, Prometheus |

Local dev: Docker Compose (`frontend`, `backend`, `postgres`, `redis`, `nginx`).

### 1.6 Cross-Cutting Concerns

- **Auth**: Guest + Google + Email → JWT; persistent sessions.
- **Theming**: Dark + light; fun, competitive, premium feel.
- **Responsive**: Desktop 3-column (leaderboard | canvas | chat); mobile stacked.
- **i18n-ready**: Not in V1 spec but structure should not block it.

---

## 2. Required Modules

### 2.1 Monorepo Packages (`/packages`)

| Package | Purpose |
|---------|---------|
| `@drawverse/shared` | Constants, enums (room state, roles, difficulties), scoring formulas, XP/level helpers |
| `@drawverse/socket-types` | Typed Socket.IO event names + payload interfaces (client ↔ server contract) |
| `@drawverse/ui` | Shared React components (buttons, modals, avatars, theme tokens) |
| `@drawverse/config` | ESLint, TypeScript, Tailwind presets (optional but recommended) |

### 2.2 Frontend App (`/apps/frontend`)

| Module | Responsibility |
|--------|----------------|
| `app/(marketing)` | Landing page |
| `app/(auth)` | Login, guest entry |
| `app/(game)/lobby` | Public/private room browser |
| `app/(game)/room/[id]` | Waiting lobby + host settings |
| `app/(game)/play/[id]` | Active match UI |
| `app/profile`, `app/leaderboard`, `app/settings` | Account & meta pages |
| `features/canvas` | Fabric.js wrapper, stroke capture, undo/redo, tool state |
| `features/socket` | Socket.IO client, reconnect, event handlers |
| `features/game` | Round UI, word picker, timer, hint display |
| `features/chat` | Guesses, typing, emoji, correct-answer masking |
| `features/room` | Join/create, player list, spectator |
| `stores` | Zustand slices (room, player, canvas, chat, ui) |
| `hooks` | useSocket, useRoom, useCanvas, useAuth |
| `lib/api` | REST helpers (auth, profile, history) |

### 2.3 Backend App (`/apps/backend`)

| Module | Responsibility |
|--------|----------------|
| `gateway/game.gateway` | Socket.IO namespace, connection lifecycle |
| `gateway/guards` | JWT WS guard, rate limit guard |
| `modules/auth` | Guest, OAuth, email, JWT issue/refresh |
| `modules/users` | Profile, XP, level, stats |
| `modules/rooms` | create/join/leave, settings, host controls |
| `modules/game-engine` | Match FSM, round lifecycle, drawer rotation |
| `modules/drawing` | Stroke ingest, throttle, broadcast, canvas clear |
| `modules/words` | Random selection, anti-repeat, hints, custom/community |
| `modules/scoring` | Guesser/drawer points, combos, difficulty multiplier |
| `modules/chat` | Messages, guesses, typing, emoji, spam/mute |
| `modules/moderation` | kick, mute, report |
| `modules/matches` | Persist match + match_players on game-end |
| `modules/social` | Friends, invites (V2+) |
| `modules/achievements` | Badges, missions (V3+) |
| `modules/admin` | Host settings validation |
| `jobs` | BullMQ — match cleanup, leaderboard sync, notifications |
| `prisma` | Schema, migrations, seeds (words) |
| `redis` | Room cache, session, pub/sub for horizontal scale |

### 2.4 Infrastructure (`/docker`, `/scripts`, CI)

| Module | Responsibility |
|--------|----------------|
| `docker-compose.yml` | Local full stack |
| `nginx` | Reverse proxy WS + HTTP in prod-like local |
| `.github/workflows` | Lint, test, deploy frontend/backend |
| `scripts/seed-words.ts` | Initial word bank by category/difficulty |

### 2.5 Database Entities (Prisma)

Core (V1): `users`, `matches`, `match_players`, `words`  
Social (V2): `friends`  
Meta (V3): `achievements`, user-achievement join  
Safety: `reports`  

Redis keys (not Prisma): `room:{id}`, `session:{id}`, rate-limit counters.

---

## 3. Implementation Phases

Phases are ordered by **dependency** and aligned with ARCHITECTURE §22 (V1–V4), subdivided for delivery.

### Phase 0 — Foundation (Week 1–2)

**Goal:** Runnable monorepo, empty apps, typed contracts, local Docker.

- [ ] Turborepo/pnpm workspace: `apps/*`, `packages/*`
- [ ] `@drawverse/socket-types` — all events from §9
- [ ] `@drawverse/shared` — enums, scoring/XP formulas from §3–4
- [ ] NestJS skeleton + Next.js skeleton + Tailwind
- [ ] Prisma schema (all tables stubbed); migrate + seed words
- [ ] Docker Compose: postgres, redis, backend, frontend
- [ ] CI: lint, typecheck, build
- [ ] Env templates (`.env.example`)

**Exit criteria:** `pnpm dev` starts FE+BE; health check OK; DB migrated.

---

### Phase 1 — V1 Core Multiplayer (Week 3–6)

**Goal:** Playable end-to-end match with drawing, guessing, scoring.

#### 1A — Auth & Identity
- Guest session (anonymous ID + display name)
- JWT middleware (HTTP + WS)
- Minimal user record creation on first play

#### 1B — Room Lifecycle
- `create-room`, `join-room`, `leave-room`, `room-update`
- Room states: CREATED → WAITING → STARTING
- Host settings object (§2 match settings)
- Player cap 2–12, spectator flag

#### 1C — Game Engine
- `start-game`, `start-round`, `choose-word`, `end-round`, `next-round`, `game-end`
- Drawer selection + rotation
- Word choice timer (15s), drawing timer (60–120s configurable)
- Round FSM enforced server-side only

#### 1D — Drawing Sync
- `draw`, `erase`, `fill`, `undo`, `redo`, `clear-canvas`
- Stroke packet model (§10–11); 16ms throttle server-side
- Drawer-only validation; broadcast to room

#### 1E — Guessing & Chat
- `send-guess`, `correct-guess`, `typing`, `emoji`
- Server guess validation + rate limit (5/sec)
- Hide correct answer in chat for others
- Hint underscores progressive reveal (§4)

#### 1F — Scoring & Leaderboard
- Guesser formula: base + time bonus + combo + difficulty
- Drawer formula: correctGuessers × 50 + perfect round
- In-match scoreboard + round leaderboard events

#### 1G — Frontend Game UI
- Pages: Landing → Lobby → Room → Game (§17)
- Desktop 3-column layout; mobile stack
- Fabric canvas + tool palette
- Chat/guess panel, player list, timers

**V1 exit criteria:** 2+ clients complete a full match in local Docker; scores persist to `matches` / `match_players`.

---

### Phase 2 — V2 Social & Profiles (Week 7–9)

- Google + Email login (§14)
- Profile page: avatar, XP, level (`sqrt(totalXP)`), stats
- Match history API
- Friends table + invite flow
- Ranked mode (MMR or tier — define in Phase 2 design spike)
- Global leaderboard page (REST + cache)
- Spectator join-next-game flow

**Exit criteria:** Registered user sees profile + history; friend can join room via invite.

---

### Phase 3 — V3 Progression & Meta (Week 10–12)

- Achievements + badges
- Daily missions
- Season rewards
- Community/custom words admin flow
- Word anti-repeat + `timesUsed` tracking
- Enhanced notifications (§13)

**Exit criteria:** Mission progress updates; achievement unlock on trigger.

---

### Phase 4 — V4 Platform & Scale (Week 13+)

- Voice chat integration
- AI moderation pipeline
- Tournaments bracket system
- msgpack + stroke batching optimization
- Horizontal WS scaling (Redis adapter)
- Prometheus metrics + Sentry full coverage
- Replay storage (optional S3)

**Exit criteria:** Load test target met; tournament MVP playable.

---

### Phase 5 — Production Hardening (Parallel from Phase 1B+)

- Anti-cheat audit (§12)
- Host controls: kick, mute, settings (§16)
- Reports pipeline
- nginx TLS termination pattern
- Vercel + Railway/Neon + Upstash deploy
- E2E tests (Playwright): join → draw → guess → win

---

## 4. Scalable Folder Structure

Expands ARCHITECTURE §19 for maintainability at scale.

```
drawverse/
├── apps/
│   ├── frontend/
│   │   ├── public/
│   │   ├── src/
│   │   │   ├── app/                    # Next.js App Router
│   │   │   │   ├── (marketing)/
│   │   │   │   │   └── page.tsx        # Landing
│   │   │   │   ├── (auth)/
│   │   │   │   │   ├── login/
│   │   │   │   │   └── guest/
│   │   │   │   ├── lobby/
│   │   │   │   ├── room/[roomId]/
│   │   │   │   ├── play/[roomId]/
│   │   │   │   ├── profile/
│   │   │   │   ├── leaderboard/
│   │   │   │   └── settings/
│   │   │   ├── components/             # App-specific composites
│   │   │   │   ├── layout/
│   │   │   │   ├── game/
│   │   │   │   └── lobby/
│   │   │   ├── features/
│   │   │   │   ├── auth/
│   │   │   │   ├── canvas/
│   │   │   │   ├── chat/
│   │   │   │   ├── game/
│   │   │   │   ├── room/
│   │   │   │   └── socket/
│   │   │   ├── stores/
│   │   │   ├── hooks/
│   │   │   ├── lib/
│   │   │   └── styles/
│   │   ├── next.config.ts
│   │   ├── tailwind.config.ts
│   │   └── package.json
│   │
│   └── backend/
│       ├── src/
│       │   ├── main.ts
│       │   ├── app.module.ts
│       │   ├── gateway/
│       │   │   ├── game.gateway.ts
│       │   │   ├── guards/
│       │   │   └── filters/
│       │   ├── modules/
│       │   │   ├── auth/
│       │   │   ├── users/
│       │   │   ├── rooms/
│       │   │   ├── game-engine/
│       │   │   ├── drawing/
│       │   │   ├── words/
│       │   │   ├── scoring/
│       │   │   ├── chat/
│       │   │   ├── moderation/
│       │   │   ├── matches/
│       │   │   ├── social/           # V2
│       │   │   └── achievements/     # V3
│       │   ├── jobs/
│       │   ├── common/               # decorators, pipes, utils
│       │   └── config/
│       ├── prisma/
│       │   ├── schema.prisma
│       │   ├── migrations/
│       │   └── seed.ts
│       └── package.json
│
├── packages/
│   ├── shared/
│   │   └── src/
│   │       ├── constants/
│   │       ├── enums/
│   │       ├── scoring/
│   │       └── validation/
│   ├── socket-types/
│   │   └── src/
│   │       ├── events/
│   │       ├── payloads/
│   │       └── index.ts
│   ├── ui/
│   │   └── src/
│   │       ├── components/
│   │       └── theme/
│   └── config/                       # shared ts/eslint/tailwind
│
├── docker/
│   ├── docker-compose.yml
│   ├── nginx/
│   │   └── default.conf
│   ├── backend.Dockerfile
│   └── frontend.Dockerfile
│
├── scripts/
│   ├── seed-words.ts
│   └── dev-setup.sh
│
├── .github/
│   └── workflows/
│       ├── ci.yml
│       └── deploy.yml
│
├── ARCHITECTURE.md                   # Product spec (source of truth)
├── ENGINEERING_PLAN.md               # This file
├── turbo.json
├── pnpm-workspace.yaml
├── package.json
└── .env.example
```

### Naming Conventions

- **Socket events**: kebab-case matching spec (`create-room`, `send-guess`)
- **NestJS modules**: one folder per domain; `*.service.ts`, `*.gateway.ts` only in gateway layer
- **Zustand stores**: `useRoomStore`, `useCanvasStore` — one slice per domain
- **Shared types**: never duplicate event payloads between FE/BE — import from `@drawverse/socket-types`

---

## 5. Engineering Roadmap

### 5.1 Milestone Timeline (Suggested)

| Milestone | Scope | Target |
|-----------|--------|--------|
| **M0** | Monorepo + Docker + typed socket contract | Week 2 |
| **M1** | Room join + lobby UI (no game) | Week 3 |
| **M2** | Game engine + word pick + timers | Week 4 |
| **M3** | Canvas sync + drawing tools | Week 5 |
| **M4** | Guessing, chat, scoring, V1 playable | Week 6 |
| **M5** | Auth, profiles, match history | Week 9 |
| **M6** | Friends, ranked, global leaderboard | Week 10 |
| **M7** | Achievements, seasons, missions | Week 12 |
| **M8** | Scale, tournaments, voice (V4) | Week 16+ |

### 5.2 Dependency Graph

```
Phase 0 (tooling)
    └── Phase 1A (auth)
            └── Phase 1B (rooms)
                    └── Phase 1C (game engine)
                            ├── Phase 1D (drawing)
                            └── Phase 1E (chat/guess)
                                    └── Phase 1F (scoring)
                                            └── Phase 1G (UI)
                                                    └── Phase 2 (social)
                                                            └── Phase 3 (meta)
                                                                    └── Phase 4 (scale)
```

### 5.3 Socket Event Implementation Order

1. Connection + JWT
2. `create-room` / `join-room` / `leave-room` / `room-update`
3. `start-game` / `start-round` / `choose-word`
4. `draw` (+ erase, fill, undo, redo, clear-canvas)
5. `send-guess` / `correct-guess` / `typing` / `emoji`
6. `end-round` / `next-round` / `game-end`
7. `kick-player` / `mute-player` / `report-player`

### 5.4 Technical Risks & Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| Canvas sync latency | Poor UX | Stroke-only, throttle, batch; avoid Fabric JSON export |
| WS scale on single node | Downtime at peak | Redis Socket.IO adapter early in Phase 4 |
| Guess spam / bots | Unfair games | Server rate limit + mute; never trust client score |
| Word leakage in DOM | Cheating | Drawer-only word event; hints server-driven |
| State desync | Broken rounds | Single game-engine service owns FSM |
| Guest abuse | Spam rooms | CAPTCHA or rate limit room creation (Phase 5) |

### 5.5 Definition of Done (Per Feature)

- [ ] Types in `@drawverse/socket-types`
- [ ] Server validation + unit tests for rules
- [ ] Gateway handler + service method
- [ ] Client handler + Zustand update
- [ ] UI wired with loading/error states
- [ ] Works in Docker with 2+ browser tabs
- [ ] Documented in changelog / PR description

### 5.6 Alignment with ARCHITECTURE §22

| Spec Version | Engineering Phases |
|--------------|-------------------|
| V1 — Multiplayer, drawing, guessing, scoring | Phase 0 + Phase 1 |
| V2 — Profiles, ranked, friends | Phase 2 |
| V3 — Achievements, seasons, global leaderboard | Phase 3 |
| V4 — Voice, AI mod, tournaments | Phase 4 |

---

## 6. Next Steps (When Implementation Starts)

1. Initialize monorepo (pnpm + Turborepo) per §4 folder structure.
2. Implement `@drawverse/socket-types` from §9 event list.
3. Scaffold NestJS gateway + Prisma schema from §8.
4. Scaffold Next.js pages from §17.
5. Begin **Phase 1B** (rooms) only after **Phase 0** exit criteria pass.

**Do not skip Phase 0** — typed contracts and Docker prevent FE/BE drift.

---

*Last updated: 2026-05-25 — derived from ARCHITECTURE.md*
