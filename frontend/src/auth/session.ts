/** Signed-in session: token + user, kept in localStorage so a refresh keeps you signed in. */

export interface SessionUser {
  username: string;
  name: string;
  role: 'admin' | 'user';
  role_label: string;
  permissions: string[];
}

interface Session {
  token: string;
  expiresAt: number; // unix seconds
  user: SessionUser;
}

const KEY = 'demandwise.session';
export const SIGNED_OUT_EVENT = 'demandwise:signed-out';

export function loadSession(): Session | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Session;
    if (!s.token || s.expiresAt * 1000 < Date.now()) {
      localStorage.removeItem(KEY);
      return null;
    }
    return s;
  } catch {
    return null;
  }
}

export function saveSession(s: Session) {
  localStorage.setItem(KEY, JSON.stringify(s));
}

/** Clear the session; `expired` tells the app to show "please sign in again", or `message` if given. */
export function clearSession(expired = false, message?: string) {
  localStorage.removeItem(KEY);
  window.dispatchEvent(new CustomEvent(SIGNED_OUT_EVENT, { detail: { expired, message } }));
}

export const authHeader = (): Record<string, string> => {
  const s = loadSession();
  return s ? { Authorization: `Bearer ${s.token}` } : {};
};
