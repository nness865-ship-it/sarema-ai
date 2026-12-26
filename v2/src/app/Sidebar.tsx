import { Command, Pause, Play } from "lucide-react";
import { NAV, ROUTES, useNav } from "./routes";
import { useSession } from "@/core/session";
import { useTanpura } from "@/features/tanpura/store";
import { useRiyaz } from "@/features/riyaz/store";
import { cx } from "@/ui/kit";
import { useAuth } from "@/classic/contexts/AuthContext";

function EngineStatus() {
  const { offline, loading } = useAuth();
  const state = loading ? "starting" : offline ? "offline" : "ready";
  return (
    <div className="flex items-center gap-2 px-2 text-[11px] text-fg-faint" title="Python analysis engine (recordings, ragas, Guru)">
      <span className={cx("h-1.5 w-1.5 rounded-full", state === "ready" ? "bg-sur" : state === "starting" ? "bg-saffron animate-pulse" : "bg-besur")} />
      Engine {state}
    </div>
  );
}

function NowPlaying() {
  const sa = useSession((s) => s.sa);
  const tp = useTanpura();
  const rz = useRiyaz();
  const row = (label: string, detail: string, playing: boolean, toggle: () => void) => (
    <div className="flex items-center gap-2.5">
      <button
        onClick={toggle}
        className={cx("grid h-6 w-6 shrink-0 place-items-center rounded-full transition-colors", playing ? "bg-saffron text-ink" : "bg-ink-4 text-fg-dim hover:text-fg")}
        aria-label={`${playing ? "Stop" : "Play"} ${label}`}
      >
        {playing ? <Pause size={10} /> : <Play size={10} className="ml-px" />}
      </button>
      <div className="min-w-0">
        <div className="truncate text-[12px] text-fg">{label}</div>
        <div className="truncate font-mono text-[10px] text-fg-faint">{detail}</div>
      </div>
      {playing && (
        <span className="ml-auto flex h-3 items-end gap-[2px]">
          {[0, 1, 2].map((i) => (
            <span key={i} className="w-[2px] animate-pulse rounded-full bg-saffron" style={{ height: `${6 + i * 3}px`, animationDelay: `${i * 0.2}s` }} />
          ))}
        </span>
      )}
    </div>
  );
  return (
    <div className="space-y-2.5 rounded-xl border border-line bg-ink-2/70 p-3">
      {row("Tanpura", `${sa.note}${sa.octave} · Sa–${tp.second}`, tp.playing, () => void tp.toggle())}
      {row(`Riyaz · ${rz.raga.name}`, rz.playing && rz.matra ? `${rz.exercise.title} · beat ${rz.matra}` : `${rz.exercise.title} · ${rz.bpm} bpm`, rz.playing, () => void rz.toggle())}
    </div>
  );
}

export function Sidebar({ onPalette }: { onPalette: () => void }) {
  const { route, go } = useNav();
  return (
    <aside className="relative z-10 flex h-full w-[224px] shrink-0 flex-col border-r border-line bg-ink/60 backdrop-blur-xl">
      {/* macOS traffic lights sit here (hiddenInset title bar) */}
      <div className="drag h-12 shrink-0" />
      <div className="px-5 pb-4">
        <div className="flex items-baseline gap-1.5">
          <span className="display text-[26px] leading-none">SaReMa</span>
          <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-fg-faint">studio</span>
        </div>
      </div>

      <button
        onClick={onPalette}
        className="no-drag mx-3 mb-4 flex h-8 items-center gap-2 rounded-lg border border-line bg-ink-2 px-2.5 text-[12px] text-fg-faint hover:border-line-strong hover:text-fg-dim"
      >
        <Command size={12} /> Jump to…
        <kbd className="ml-auto font-mono text-[10px]">⌘K</kbd>
      </button>

      <nav className="no-drag flex-1 space-y-0.5 overflow-y-auto px-3 pb-3">
        {NAV.map((r) => {
          const active = r.id === route;
          return (
            <button
              key={r.id}
              onClick={() => go(r.id)}
              className={cx(
                "flex h-10 w-full items-center gap-3 rounded-xl px-3 text-[14.5px] transition-colors",
                active ? "bg-ink-4 text-fg" : "text-fg-dim hover:bg-ink-3 hover:text-fg",
              )}
            >
              <r.icon size={18} className={active ? "text-saffron" : undefined} />
              <span className="truncate">{r.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="no-drag space-y-2 border-t border-line p-3">
        <NowPlaying />
        <EngineStatus />
        <button
          onClick={() => go("settings")}
          className={cx("flex w-full items-center gap-2.5 rounded-lg px-2 h-8 text-[13px]", route === "settings" ? "bg-ink-4 text-fg" : "text-fg-dim hover:bg-ink-3")}
        >
          {(() => { const S = ROUTES.find((r) => r.id === "settings")!.icon; return <S size={15} />; })()} Settings
        </button>
      </div>
    </aside>
  );
}
