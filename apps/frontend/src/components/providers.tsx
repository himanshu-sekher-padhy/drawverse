"use client";

import { useEffect } from "react";
import { useAuthStore } from "@/stores/auth-store";
import { useSocketStore } from "@/stores/socket-store";

export function Providers({ children }: { children: React.ReactNode }) {
  const hydrate = useAuthStore((s) => s.hydrate);
  const connect = useSocketStore((s) => s.connect);
  const token = useAuthStore((s) => s.accessToken);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (token) {
      connect(token);
    }
  }, [token, connect]);

  return <>{children}</>;
}
