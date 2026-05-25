export const SocketEvents = {
  // Room sync
  CREATE_ROOM: "create-room",
  JOIN_ROOM: "join-room",
  LEAVE_ROOM: "leave-room",
  ROOM_UPDATE: "room-update",
  SYNC_ROOM: "sync-room",
  GET_ROOM: "get-room",
  START_GAME: "start-game",
  LIST_ROOMS: "list-rooms",
  LOBBY_UPDATE: "lobby-update",
  ROOM_CLOSED: "room-closed",
  SET_READY: "set-ready",
  UPDATE_SETTINGS: "update-settings",
  // Player lifecycle
  PLAYER_LIFECYCLE: "player-lifecycle",
  // Drawing (stroke packets — §9–11)
  DRAW: "draw",
  DRAW_BATCH: "draw-batch",
  CANVAS_STROKES: "canvas-strokes",
  CANVAS_DIFF: "canvas-diff",
  ERASE: "erase",
  FILL: "fill",
  UNDO: "undo",
  REDO: "redo",
  CLEAR_CANVAS: "clear-canvas",
  // Match / gameplay
  CHOOSE_WORD: "choose-word",
  START_ROUND: "start-round",
  END_ROUND: "end-round",
  NEXT_ROUND: "next-round",
  GAME_END: "game-end",
  SEND_GUESS: "send-guess",
  CORRECT_GUESS: "correct-guess",
  CHAT_MESSAGE: "chat-message",
  TYPING: "typing",
  WORD_OPTIONS: "word-options",
  GAME_TIMER: "game-timer",
  HINT_UPDATE: "hint-update",
  ROUND_END: "round-end",
  // Auth
  AUTHENTICATE: "authenticate",
  SESSION_RESTORED: "session-restored",
  // Moderation
  KICK_PLAYER: "kick-player",
  MUTE_PLAYER: "mute-player",
  // Errors
  ERROR: "error",
} as const;

export type SocketEventName =
  (typeof SocketEvents)[keyof typeof SocketEvents];
