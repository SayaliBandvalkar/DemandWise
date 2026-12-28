import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useToast } from '../components/Toast';
import { api } from '../api/client';
import { SIGNED_OUT_EVENT, SessionUser, clearSession, loadSession, saveSession } from './session';

interface AuthState {
  user: SessionUser | null;
  /** Why the user was signed out, shown on the sign-in page. */
  notice: string | null;
  signIn: (username: string, password: string) => Promise<SessionUser>;
  /** Create your own account (ordinary User role) and sign in. */
  signUp: (username: string, name: string, password: string) => Promise<void>;
  signOut: () => void;
  can: (permission: string) => boolean;
}

const AuthContext = createContext<AuthState | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<SessionUser | null>(() => loadSession()?.user ?? null);
  const [notice, setNotice] = useState<string | null>(null);
  const toast = useToast();

  // Any 401 from the API clears the session; follow it here.
  useEffect(() => {
    const onSignedOut = (e: Event) => {
      setUser(null);
      const detail = (e as CustomEvent).detail;
      if (detail?.expired) setNotice('Your session ended. Please sign in again.');
    };
    window.addEventListener(SIGNED_OUT_EVENT, onSignedOut);
    return () => window.removeEventListener(SIGNED_OUT_EVENT, onSignedOut);
  }, []);

  // Re-check a stored session with the server once (role changes, revoked users).
  useEffect(() => {
    if (!loadSession()) return;
    api
      .me()
      .then((u) => {
        const s = loadSession();
        if (s) saveSession({ ...s, user: u });
        setUser(u);
      })
      .catch(() => undefined); // 401 is handled by the API client
  }, []);

  const signIn = useCallback(
    async (username: string, password: string) => {
      const res = await api.login(username, password);
      saveSession({ token: res.access_token, expiresAt: res.expires_at, user: res.user });
      setNotice(null);
      setUser(res.user);
      toast(`Welcome, ${res.user.name.split(' ')[0]}! You are signed in.`);
      return res.user;
    },
    [toast],
  );

  const signUp = useCallback(
    async (username: string, name: string, password: string) => {
      const res = await api.register(username, name, password);
      saveSession({ token: res.access_token, expiresAt: res.expires_at, user: res.user });
      setNotice(null);
      setUser(res.user);
      toast(`Welcome, ${res.user.name.split(' ')[0]}! Your account is ready.`);
    },
    [toast],
  );

  const signOut = useCallback(() => {
    clearSession(false);
    setNotice(null);
    setUser(null);
  }, []);

  const can = useCallback((permission: string) => !!user?.permissions.includes(permission), [user]);

  return (
    <AuthContext.Provider value={{ user, notice, signIn, signUp, signOut, can }}>{children}</AuthContext.Provider>
  );
};

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
