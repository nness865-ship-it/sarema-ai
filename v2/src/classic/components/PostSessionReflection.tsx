import { useState } from "react";
import { NotebookPen, Trash2 } from "lucide-react";
import { addReflection, deleteReflection, loadReflections } from "../utils/reflections";

/** Ch.42: offered after a practice/rehearsal session — entirely optional,
 * three short prompts, no scoring. `context` labels which tool/session
 * this follows (e.g. "Karaoke Riyaz") so a later reflections list reads
 * sensibly. */
export default function PostSessionReflection({ context }: { context: string }) {
  const [open, setOpen] = useState(false);
  const [stable, setStable] = useState("");
  const [needsAttention, setNeedsAttention] = useState("");
  const [nextTime, setNextTime] = useState("");
  const [saved, setSaved] = useState(false);
  const [history, setHistory] = useState(() => loadReflections().filter((r) => r.context === context));
  const [showHistory, setShowHistory] = useState(false);

  const save = () => {
    if (!stable.trim() && !needsAttention.trim() && !nextTime.trim()) return;
    const all = addReflection(context, stable.trim(), needsAttention.trim(), nextTime.trim());
    setHistory(all.filter((r) => r.context === context));
    setStable("");
    setNeedsAttention("");
    setNextTime("");
    setSaved(true);
  };

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="flex items-center gap-1.5 text-xs rounded border border-[var(--sarema-border)] px-2.5 py-1.5 text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]"
      >
        <NotebookPen size={12} /> Reflect on this session
      </button>
    );
  }

  return (
    <div className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] p-3 text-sm">
      <p className="text-xs text-[var(--sarema-ivory-dim)] mb-3">
        Totally optional, and just for you — kept on this device only, never scored or analyzed.
      </p>
      {saved ? (
        <p className="text-emerald-300 text-sm mb-2">Saved. You can add another, or close this.</p>
      ) : null}
      <div className="space-y-2 mb-2">
        <div>
          <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">What felt stable?</label>
          <input value={stable} onChange={(e) => setStable(e.target.value)} className="w-full rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface)] px-2 py-1 text-sm text-[var(--sarema-ivory)]" />
        </div>
        <div>
          <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">What needs attention?</label>
          <input value={needsAttention} onChange={(e) => setNeedsAttention(e.target.value)} className="w-full rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface)] px-2 py-1 text-sm text-[var(--sarema-ivory)]" />
        </div>
        <div>
          <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">What to revisit next time?</label>
          <input value={nextTime} onChange={(e) => setNextTime(e.target.value)} className="w-full rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface)] px-2 py-1 text-sm text-[var(--sarema-ivory)]" />
        </div>
      </div>
      <div className="flex items-center gap-2">
        <button onClick={save} className="rounded bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] px-3 py-1.5 text-xs font-medium">
          Save reflection
        </button>
        <button onClick={() => setOpen(false)} className="text-xs text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]">
          Close
        </button>
        {history.length > 0 && (
          <button onClick={() => setShowHistory((s) => !s)} className="text-xs text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)] ml-auto">
            {showHistory ? "Hide" : "Show"} past reflections ({history.length})
          </button>
        )}
      </div>

      {showHistory && (
        <ul className="mt-3 space-y-2 border-t border-[var(--sarema-border)] pt-2">
          {[...history].reverse().map((r) => (
            <li key={r.id} className="text-xs text-[var(--sarema-ivory-dim)]">
              <div className="flex items-start gap-2">
                <span className="shrink-0">{new Date(r.createdAt).toLocaleDateString()}</span>
                <div className="flex-1 space-y-0.5">
                  {r.stable && <p><span className="text-[var(--sarema-ivory)]">Stable:</span> {r.stable}</p>}
                  {r.needsAttention && <p><span className="text-[var(--sarema-ivory)]">Needs attention:</span> {r.needsAttention}</p>}
                  {r.nextTime && <p><span className="text-[var(--sarema-ivory)]">Next time:</span> {r.nextTime}</p>}
                </div>
                <button onClick={() => setHistory(deleteReflection(r.id).filter((x) => x.context === context))} className="text-[var(--sarema-ivory-dim)] hover:text-red-400 shrink-0">
                  <Trash2 size={12} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
