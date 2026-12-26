import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { getMe, loginUser, registerUser } from "../services/api";

/**
 * Desktop auth: the Python engine still keeps per-account data, but the app
 * signs in silently with a local account created on first run, so there is
 * no login screen. Settings can switch to an existing (v1) account to see
 * its recordings.
 */
const TOKEN_KEY = "sarema:auth_token";
const LOCAL_KEY = "sarema2:local_account";

export interface AuthUser {
  username: string;
  displayName: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  loading: boolean;
  /** engine unreachable (not running yet, or Python missing) */
  offline: boolean;
  login: (username: string, password: string) => Promise<void>;
  register: (username: string, password: string, displayName?: string) => Promise<void>;
  logout: () => void;
  retry: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function randomSecret() {
  const a = new Uint8Array(18);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
}

let inflight: Promise<{ token: string; username: string; display_name: string }> | null = null;

/** Single-flight: React StrictMode (and retries) must never create two accounts. */
function ensureLocalAccount() {
  inflight ??= createOrLogin().finally(() => {
    inflight = null;
  });
  return inflight;
}

async function createOrLogin(): Promise<{ token: string; username: string; display_name: string }> {
  let saved: { username: string; password: string } | null = null;
  try {
    saved = JSON.parse(localStorage.getItem(LOCAL_KEY) ?? "null");
  } catch {
    saved = null;
  }
  if (saved) {
    try {
      return await loginUser(saved.username, saved.password);
    } catch (e) {
      if (e instanceof TypeError) throw e; // network: engine not up
    }
  }
  for (let i = 0; i < 5; i++) {
    const creds = { username: i === 0 ? "sarema_me" : `sarema_me${Math.floor(Math.random() * 1e6)}`, password: randomSecret() };
    try {
      const res = await registerUser(creds.username, creds.password, "You");
      localStorage.setItem(LOCAL_KEY, JSON.stringify(creds));
      return res;
    } catch (e) {
      if (e instanceof TypeError) throw e;
    }
  }
  throw new Error("Couldn't create the local account.");
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(TOKEN_KEY));
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const adopt = (res: { token: string; username: string; display_name: string }) => {
    localStorage.setItem(TOKEN_KEY, res.token);
    setToken(res.token);
    setUser({ username: res.username, displayName: res.display_name });
  };

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const run = async () => {
      try {
        if (token) {
          try {
            const me = await getMe(token);
            if (!cancelled) setUser({ username: me.username, displayName: me.display_name });
            if (!cancelled) setOffline(false);
            return;
          } catch (e) {
            if (e instanceof TypeError) throw e;
            localStorage.removeItem(TOKEN_KEY);
          }
        }
        const res = await ensureLocalAccount();
        if (!cancelled) {
          adopt(res);
          setOffline(false);
        }
      } catch {
        // Engine still starting (or not installed): keep trying quietly.
        if (!cancelled) {
          setOffline(true);
          timer = setTimeout(() => setAttempt((n) => n + 1), 3000);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt, token === null]);

  const login = async (username: string, password: string) => adopt(await loginUser(username, password));
  const register = async (username: string, password: string, displayName?: string) =>
    adopt(await registerUser(username, password, displayName));
  const logout = () => {
    localStorage.removeItem(TOKEN_KEY);
    setUser(null);
    setToken(null);
  };
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  return (
    <AuthContext.Provider value={{ user, token, loading, offline, login, register, logout, retry }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
