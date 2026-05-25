DRAWVERSE — COMPLETE PRODUCTION-READY MULTIPLAYER GAME SPECIFICATION

===========================================================
1. GAME CONCEPT
===========================================================

Name:
DrawVerse

Genre:
Real-time multiplayer social drawing + guessing game

Inspired By:
- Skribbl.io
- Gartic.io
- Discord activity games
- Modern gaming dashboards

Goal:
Players join rooms, take turns drawing selected words while others guess in real time. Earn points through speed, accuracy, and streaks.

Core Gameplay Loop:

Join Room
→ Waiting Lobby
→ Match Start
→ Drawer Selection
→ Word Selection
→ Drawing Phase
→ Guessing Phase
→ Scoring
→ Leaderboard Update
→ Next Round
→ Match End
→ Replay


===========================================================
2. GAMEPLAY MECHANICS
===========================================================

Players:
- 2–12 players
- Guest mode supported
- Registered users supported
- Spectator mode supported

Roles:

A) Drawer
- Receives 3/5/7 random words
- Selects one within timer
- Draws on shared canvas
- Earns bonus from successful guesses

B) Guesser
- Unlimited guesses
- Correct guesses rewarded by speed
- Combo streaks increase score

C) Spectator
- Watch only
- Join next game

Round Lifecycle:

WAITING
↓
DRAWER SELECTED
↓
WORD CHOICE (15 sec)
↓
DRAWING PHASE (60–120 sec)
↓
GUESSING PHASE
↓
REVEAL ANSWER
↓
LEADERBOARD
↓
NEXT ROUND

Match Settings:

{
rounds
maxPlayers
roundDuration
difficulty
privateRoom
hintsEnabled
wordChoices
}


===========================================================
3. SCORING SYSTEM
===========================================================

Guesser Score:

score =
basePoints
+
remainingTimeBonus
+
comboBonus
+
difficultyMultiplier

Example:

100 + 70 + 20

= 190 points

Drawer Score:

drawerScore =

(correctGuessers × 50)

+

perfectRoundBonus

Combo System:

1 correct:
1x

2 correct:
1.2x

3 correct:
1.5x

5+:
2x

XP Formula:

XP =

matches

+

wins

+

accuracy

+

streaks

Level:

level = sqrt(totalXP)


===========================================================
4. WORD SYSTEM
===========================================================

Word Categories:

Animals

Food

Movies

 Sports

Objects

Technology

Nature

Countries

Celebrities

Memes

Difficulty:

Easy

Medium

Hard

Features:

Randomized selection

Anti-repeat algorithm

Custom words

Community words

Hint System:

Display underscores:

APPLE

↓

_ _ _ _ _

Reveal:

_ P _ _ _

↓

A P _ _ _

↓

APPLE


===========================================================
5. MULTIPLAYER ARCHITECTURE
===========================================================

Frontend:

NextJS

TypeScript

TailwindCSS

FabricJS

Socket.IO Client

Zustand

Backend:

NestJS

Socket.IO

JWT

Redis

BullMQ

Database:

PostgreSQL

Prisma ORM

Deployment:

Frontend:

Vercel

Backend:

Railway / AWS

Database:

Neon PostgreSQL

Redis:

Upstash

Storage:

Cloudinary / AWS S3


===========================================================
6. SYSTEM ARCHITECTURE
===========================================================

Client
    |
Socket.IO
    |
Gateway Layer
    |
Game Engine
    |
Room Manager
    |
Word Service
    |
Chat Service
    |
Score Service
    |
Database


===========================================================
7. ROOM MANAGEMENT
===========================================================

Room States:

CREATED

WAITING

STARTING

PLAYING

ROUND_END

FINISHED

CLOSED

Room Structure:

Room {

id

hostId

players[]

drawerId

settings

state

scoreboard

canvasState

round

}


===========================================================
8. DATABASE SCHEMA
===========================================================

USERS TABLE

users

id

username

email

avatar

xp

level

wins

matches

accuracy

createdAt


MATCHES TABLE

matches

id

roomId

winnerId

startedAt

endedAt

difficulty


MATCH PLAYERS

match_players

id

matchId

userId

score

accuracy


WORDS TABLE

words

id

word

category

difficulty

timesUsed


FRIENDS TABLE

friends

id

userA

userB

status


ACHIEVEMENTS TABLE

achievements

id

title

reward


REPORTS TABLE

reports

id

reporterId

reportedId

reason


===========================================================
9. SOCKET EVENT FLOW
===========================================================

ROOM EVENTS

create-room

join-room

leave-room

room-update

start-game


MATCH EVENTS

choose-word

start-round

end-round

next-round

game-end


DRAW EVENTS

draw

erase

fill

undo

redo

clear-canvas


CHAT EVENTS

send-guess

correct-guess

typing

emoji


MODERATION EVENTS

kick-player

mute-player

report-player


===========================================================
10. SOCKET PAYLOAD EXAMPLE
===========================================================

{
event:"draw",

data:{
x1:100,
y1:200,

x2:120,
y2:240,

color:"#000",

brush:6,

tool:"pen"
}
}


===========================================================
11. DRAWING SYNCHRONIZATION
===========================================================

Avoid:

Sending full canvas every frame

BAD ❌

Use:

Stroke packets

GOOD ✅

Example:

[
{
x1:10,
y1:20,

x2:50,
y2:70,

color:"#000"
}
]

Optimization:

Throttle:
16ms

Compression:
msgpack

Batching:
multiple strokes

Canvas diff updates


===========================================================
12. ANTI-CHEAT SYSTEM
===========================================================

Prevent:

Guess bots

Word leaks

Modified clients

Spam

Server validates:

guess

score

winner

timer

points

Rate Limiting:

5 guesses/sec

Mute:

temporary spam ban


===========================================================
13. CHAT SYSTEM
===========================================================

Features:

Realtime chat

Typing indicator

Emoji reactions

Correct answer hiding

Spam protection

Notifications:

Player joined

Round starting

Player guessed correctly

Time running out

Game ended


===========================================================
14. AUTHENTICATION
===========================================================

Guest Mode

Google Login

Email Login

JWT Authentication

Persistent Sessions

Profiles

Match History

Statistics


===========================================================
15. SOCIAL FEATURES
===========================================================

Friends

Invites

Achievements

Season rewards

Daily missions

Badges

Global leaderboard

Ranked mode

Spectator mode


===========================================================
16. ADMIN / HOST CONTROLS
===========================================================

Change:

Round duration

Max players

Rounds count

Difficulty

Hints

Private/public room

Kick player

Mute player


===========================================================
17. RESPONSIVE UI STRUCTURE
===========================================================

Desktop Layout:

--------------------------------------

Leaderboard | Canvas | Chat

Players     |       | Guess

Scoreboard  |       | Emoji

--------------------------------------


Mobile:

Canvas

↓

Chat

↓

Leaderboard


Pages:

Landing

Login

Lobby

Room

Game

Profile

Leaderboard

Settings


===========================================================
18. VISUAL STYLE
===========================================================

Must Feel:

Fun

Competitive

Social

Addictive

Premium

Modern

Animated

Colorful

Smooth

Dark + Light mode


===========================================================
19. FOLDER STRUCTURE
===========================================================

/apps

frontend

backend


/packages

ui

socket-types

shared


/docker

docker-compose.yml


===========================================================
20. DOCKER SERVICES
===========================================================

frontend

backend

postgres

redis

nginx


===========================================================
21. DEPLOYMENT PIPELINE
===========================================================

Frontend:

Vercel

Backend:

Railway

AWS ECS

Render

Database:

Neon PostgreSQL

Redis:

Upstash

Monitoring:

Sentry

Prometheus


===========================================================
22. ROADMAP
===========================================================

V1:

Multiplayer

Drawing

Guessing

Scoring


V2:

Profiles

Ranked

Friends


V3:

Achievements

Seasonal rewards

Global leaderboard


V4:

Voice chat

AI moderation

Tournaments


===========================================================
23. FINAL PRODUCT VISION
===========================================================

DrawVerse should feel like:

"Skribbl.io + Discord Activities + modern multiplayer gaming platform"

with:

Low latency

Scalable architecture

Real-time multiplayer

Smooth UX

Mobile support

Competitive ranking

Production-ready deployment

Premium social experience