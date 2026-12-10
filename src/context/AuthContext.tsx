import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import type { SessionUser } from "../types";
import { API_MODE } from "../services/api";
import { clearSession, fetchCurrentUser, readSession, writeSession } from "../services/authService";

interface AuthContextValue {
  user: SessionUser | null;
  signIn: (user: SessionUser, remember: boolean) => void;
  signOut: () => void;
  /** True once a stored token has been checked against the API. */
  restored: boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(() => readSession());
  const [restored, setRestored] = useState(!API_MODE);

  // With a server, a stored session is only real if the token still works.
  useEffect(() => {
    if (!API_MODE) return;
    let cancelled = false;
    fetchCurrentUser()
      .then((current) => {
        if (cancelled) return;
        setUser(current ?? null);
      })
      .catch(() => {
        /* The server may be asleep: keep the stored session and let the
           clinical context report the waking state when it tries to load. */
      })
      .finally(() => {
        if (!cancelled) setRestored(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const signIn = useCallback((nextUser: SessionUser, remember: boolean) => {
    setUser(nextUser);
    writeSession(nextUser, remember);
  }, []);

  const signOut = useCallback(() => {
    setUser(null);
    clearSession();
  }, []);

  const value = useMemo<AuthContextValue>(() => ({ user, signIn, signOut, restored }), [user, signIn, signOut, restored]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside <AuthProvider>");
  return context;
}
