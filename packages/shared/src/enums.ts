export enum RoomState {
  CREATED = "CREATED",
  WAITING = "WAITING",
  STARTING = "STARTING",
  PLAYING = "PLAYING",
  ROUND_END = "ROUND_END",
  FINISHED = "FINISHED",
  CLOSED = "CLOSED",
}

export enum PlayerRole {
  DRAWER = "DRAWER",
  GUESSER = "GUESSER",
  SPECTATOR = "SPECTATOR",
}

export enum Difficulty {
  EASY = "EASY",
  MEDIUM = "MEDIUM",
  HARD = "HARD",
}

export enum AuthProvider {
  GUEST = "GUEST",
  EMAIL = "EMAIL",
  GOOGLE = "GOOGLE",
}
