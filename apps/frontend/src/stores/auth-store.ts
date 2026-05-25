import { create } from "zustand";
import { api, type AuthUser } from "@/lib/api";
import { clearAuth, loadAuth, saveAuth } from "@/lib/auth-storage";
import { useSocketStore } from "./socket-store";

interface AuthState {
  user: AuthUser | null;
  accessToken: string | null;
  refreshToken: string | null;
  isLoading: boolean;
  error: string | null;
  hydrate: () => void;
  guestLogin: (username: string) => Promise<void>;
  register: (username: string, email: string, password: string) => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  clearError: () => void;
}

function applyAuth(
  set: (partial: Partial<AuthState>) => void,
  data: { user: AuthUser; accessToken: string; refreshToken: string },
) {
  saveAuth(data.accessToken, data.refreshToken, data.user);
  set({
    user: data.user,
    accessToken: data.accessToken,
    refreshToken: data.refreshToken,
    error: null,
  });
  useSocketStore.getState().connect(data.accessToken);
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  accessToken: null,
  refreshToken: null,
  isLoading: false,
  error: null,

  hydrate() {
    const { accessToken, refreshToken, user } = loadAuth();
    set({ accessToken, refreshToken, user });
  },

  async guestLogin(username) {
    set({ isLoading: true, error: null });
    try {
      const data = await api.guestLogin(username);
      applyAuth(set, data);
    } catch (e) {
      set({ error: e instanceof Error ? e.message : "Login failed" });
      throw e;
    } finally {
      set({ isLoading: false });
    }
  },

  async register(username, email, password) {
    set({ isLoading: true, error: null });
    try {
      const data = await api.register(username, email, password);
      applyAuth(set, data);
    } catch (e) {
      set({ error: e instanceof Error ? e.message : "Registration failed" });
      throw e;
    } finally {
      set({ isLoading: false });
    }
  },

  async login(email, password) {
    set({ isLoading: true, error: null });
    try {
      const data = await api.login(email, password);
      applyAuth(set, data);
    } catch (e) {
      set({ error: e instanceof Error ? e.message : "Login failed" });
      throw e;
    } finally {
      set({ isLoading: false });
    }
  },

  logout() {
    clearAuth();
    useSocketStore.getState().disconnect();
    set({
      user: null,
      accessToken: null,
      refreshToken: null,
    });
  },

  clearError() {
    set({ error: null });
  },
}));
