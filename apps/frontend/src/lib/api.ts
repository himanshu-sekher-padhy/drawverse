const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export interface AuthUser {
  id: string;
  username: string;
  email: string | null;
  avatar: string | null;
  xp: number;
  level: number;
  isGuest: boolean;
}

export interface AuthResponse {
  user: AuthUser;
  accessToken: string;
  refreshToken: string;
}

async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: res.statusText }));
    throw new Error(err.message ?? "Request failed");
  }
  return res.json();
}

export const api = {
  guestLogin(username: string) {
    return request<AuthResponse>("/auth/guest", {
      method: "POST",
      body: JSON.stringify({ username }),
    });
  },

  register(username: string, email: string, password: string) {
    return request<AuthResponse>("/auth/register", {
      method: "POST",
      body: JSON.stringify({ username, email, password }),
    });
  },

  login(email: string, password: string) {
    return request<AuthResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
  },

  refresh(refreshToken: string) {
    return request<AuthResponse>("/auth/refresh", {
      method: "POST",
      body: JSON.stringify({ refreshToken }),
    });
  },

  getPublicRooms() {
    return request<{ rooms: PublicRoom[] }>("/rooms/public");
  },
};

export interface PublicRoom {
  id: string;
  code: string;
  name: string;
  hostUsername: string;
  playerCount: number;
  maxPlayers: number;
  state: string;
  difficulty: string;
  isPrivate: boolean;
}
