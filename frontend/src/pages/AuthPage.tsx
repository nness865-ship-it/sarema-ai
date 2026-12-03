import { useState } from "react";
import { Music4 } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";

export default function AuthPage() {
  const { login, register } = useAuth();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === "login") await login(username, password);
      else await register(username, password, displayName || undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-6">
      <div className="w-full max-w-sm">
        <div className="flex items-center gap-2.5 justify-center mb-8">
          <Music4 className="text-[var(--sarema-gold)]" size={22} />
          <span className="font-display text-lg font-medium tracking-wide text-[var(--sarema-ivory)]">SaReMa AI</span>
        </div>

        <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-6">
          <div className="flex gap-1 mb-5 rounded-full bg-[var(--sarema-surface-2)] p-1">
            <button
              type="button"
              onClick={() => setMode("login")}
              className={`flex-1 py-1.5 rounded-full text-sm font-medium transition-colors ${
                mode === "login" ? "bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)]" : "text-[var(--sarema-ivory-dim)]"
              }`}
            >
              Log in
            </button>
            <button
              type="button"
              onClick={() => setMode("register")}
              className={`flex-1 py-1.5 rounded-full text-sm font-medium transition-colors ${
                mode === "register" ? "bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)]" : "text-[var(--sarema-ivory-dim)]"
              }`}
            >
              Sign up
            </button>
          </div>

          <form onSubmit={submit} className="space-y-3">
            <div>
              <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Username</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                required
                className="w-full rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2.5 py-2 text-sm text-[var(--sarema-ivory)]"
              />
            </div>
            {mode === "register" && (
              <div>
                <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Display name (optional)</label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2.5 py-2 text-sm text-[var(--sarema-ivory)]"
                />
              </div>
            )}
            <div>
              <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                required
                minLength={8}
                className="w-full rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2.5 py-2 text-sm text-[var(--sarema-ivory)]"
              />
              {mode === "register" && <p className="text-[11px] text-[var(--sarema-ivory-dim)]/60 mt-1">At least 8 characters.</p>}
            </div>

            {error && <p className="text-[11px] text-[var(--sarema-danger)]">{error}</p>}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-full bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] py-2 text-sm font-medium hover:bg-[var(--sarema-gold-soft)] disabled:opacity-50"
            >
              {loading ? "Please wait…" : mode === "login" ? "Log in" : "Create account"}
            </button>
          </form>
        </div>

        <p className="text-[11px] text-[var(--sarema-ivory-dim)]/60 text-center mt-4">
          Your account just identifies your own practice data — nothing here is shared with anyone else.
        </p>
      </div>
    </div>
  );
}
