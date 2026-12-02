import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { getMe, loginUser, registerUser } from "../services/api";

const TOKEN_KEY = "sarema:auth_token";

export interface AuthUser {
  username: string;
  displayName: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
  register: (username: string, password: string, displayName?: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(TOKEN_KEY));
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }
    getMe(token)
      .then((res) => setUser({ username: res.username, displayName: res.display_name }))
      .catch(() => {
        localStorage.removeItem(TOKEN_KEY);
        setToken(null);
      })
      .finally(() => setLoading(false));
  }, [token]);

  const login = async (username: string, password: string) => {
    const res = await loginUser(username, password);
    localStorage.setItem(TOKEN_KEY, res.token);
    setToken(res.token);
    setUser({ username: res.username, displayName: res.display_name });
  };

  const register = async (username: string, password: string, displayName?: string) => {
    const res = await registerUser(username, password, displayName);
    localStorage.setItem(TOKEN_KEY, res.token);
    setToken(res.token);
    setUser({ username: res.username, displayName: res.display_name });
  };

  const logout = () => {
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
  };

  return <AuthContext.Provider value={{ user, token, loading, login, register, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
