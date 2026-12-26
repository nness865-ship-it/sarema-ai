import { useState } from "react";
import { LogIn } from "lucide-react";
import { Button, PageHeader, Panel } from "@/ui/kit";
import { useAuth } from "@/classic/contexts/AuthContext";
import ClassicSettings from "@/classic/pages/SettingsPage";

/** Sign in to an existing SaReMa account (e.g. the one from the v1 web app) to see its recordings. */
function SwitchAccount() {
  const { user, login, offline } = useAuth();
  const [u, setU] = useState("");
  const [p, setP] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const input = "h-9 w-full rounded-lg border border-line bg-ink-2 px-3 text-[13px] text-fg outline-none focus:border-fg/30";
  return (
    <Panel title="Account">
      <p className="mb-4 text-[13px] text-fg-dim">
        {offline ? "The analysis engine isn't running, so accounts are unavailable right now." : <>Signed in as <span className="text-fg">{user?.displayName ?? "…"}</span> ({user?.username ?? "…"}). The app signs in by itself; switch only if you want the recordings of an older account.</>}
      </p>
      <form
        className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]"
        onSubmit={async (e) => {
          e.preventDefault();
          setMsg(null);
          try {
            await login(u, p);
            setMsg("Switched.");
            setP("");
          } catch (err) {
            setMsg(err instanceof Error ? err.message : "Couldn't sign in.");
          }
        }}
      >
        <input className={input} placeholder="Username" value={u} onChange={(e) => setU(e.target.value)} autoComplete="username" />
        <input className={input} placeholder="Password" type="password" value={p} onChange={(e) => setP(e.target.value)} autoComplete="current-password" />
        <Button type="submit" disabled={!u || !p || offline}><LogIn size={14} /> Switch</Button>
      </form>
      {msg && <p className="mt-2 text-[12px] text-fg-faint">{msg}</p>}
    </Panel>
  );
}

export default function SettingsPage() {
  const [cleared, setCleared] = useState(false);
  return (
    <div className="fade-up">
      <PageHeader eyebrow="App" title="Settings" />
      <div className="grid gap-4 md:grid-cols-2">
        <SwitchAccount />
        <Panel title="Practice settings">
          <p className="mb-4 text-[13px] text-fg-dim">Resets your Sa, tanpura mix and taal settings to defaults.</p>
          <Button
            onClick={() => {
              Object.keys(localStorage).filter((k) => k.startsWith("sarema2:") && k !== "sarema2:local_account").forEach((k) => localStorage.removeItem(k));
              setCleared(true);
            }}
          >
            Reset practice settings
          </Button>
          {cleared && <p className="mt-3 text-[12px] text-fg-faint">Done. Restart the app to load the defaults.</p>}
        </Panel>
      </div>
      <div className="classic mt-6">
        <ClassicSettings />
      </div>
      <Panel title="About" className="mt-6">
        <dl className="grid grid-cols-[120px_1fr] gap-y-1.5 text-[13px]">
          <dt className="text-fg-faint">Version</dt><dd className="font-mono text-fg-dim">2.0.0-beta.1</dd>
          <dt className="text-fg-faint">Tanpura</dt><dd className="text-fg-dim">ragajunglism.org recordings</dd>
          <dt className="text-fg-faint">Tabla</dt><dd className="text-fg-dim">Naad project strokes (MIT)</dd>
          <dt className="text-fg-faint">Harmonium</dt><dd className="text-fg-dim">donyaquick, Freesound (CC0)</dd>
        </dl>
      </Panel>
    </div>
  );
}
