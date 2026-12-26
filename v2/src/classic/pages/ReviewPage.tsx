import { useMemo, useState } from "react";
import { Pause, Play, Trash2 } from "lucide-react";
import {
  dueSrsItems,
  loadSrsItems,
  removeSrsItem,
  reviewSrsItem,
  setSrsPaused,
  type SrsItem,
} from "../utils/spacedRepetition";

const TYPE_LABELS: Record<string, string> = { pakad: "Raga pakad", theka: "Taal theka", glossary: "Glossary term" };

export default function ReviewPage() {
  const [items, setItems] = useState<SrsItem[]>(() => loadSrsItems());
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const due = useMemo(() => dueSrsItems(), [items]);
  const queue = due.length > 0 ? due : [];
  const current = queue[0] ?? null;

  const reveal = (id: string) => setRevealed((s) => new Set(s).add(id));

  const grade = (id: string, g: 0 | 1 | 2 | 3) => {
    setItems(reviewSrsItem(id, g));
    setRevealed((s) => {
      const next = new Set(s);
      next.delete(id);
      return next;
    });
  };

  const remove = (id: string) => setItems(removeSrsItem(id));
  const togglePause = (id: string, paused: boolean) => setItems(setSrsPaused(id, !paused));

  return (
    <div className="max-w-2xl mx-auto px-6 py-8 space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-[var(--sarema-ivory)]">Review</h1>
        <p className="text-sm text-[var(--sarema-ivory-dim)] mt-1">
          Spaced-repetition review for raga pakads, taal thekas, and glossary terms you've chosen to memorize — add
          items from the raga library, taal metronome, or glossary. Nothing here is a streak or a score to protect;
          pause or remove anything at any time.
        </p>
      </div>

      {current ? (
        <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-6 text-center">
          <p className="text-xs text-[var(--sarema-ivory-dim)] mb-2">{TYPE_LABELS[current.type]} · {due.length} due</p>
          <p className="text-lg text-[var(--sarema-ivory)] mb-4">{current.prompt}</p>
          {revealed.has(current.id) ? (
            <>
              <p className="text-base text-[var(--sarema-gold-soft)] font-mono mb-4">{current.answer}</p>
              <div className="flex justify-center gap-2">
                <button onClick={() => grade(current.id, 0)} className="rounded border border-red-400/50 text-red-400 px-3 py-1.5 text-sm hover:bg-red-400/10">
                  Forgot it
                </button>
                <button onClick={() => grade(current.id, 1)} className="rounded border border-[var(--sarema-border)] px-3 py-1.5 text-sm text-[var(--sarema-ivory)] hover:bg-[var(--sarema-border)]">
                  Hard
                </button>
                <button onClick={() => grade(current.id, 2)} className="rounded bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] px-3 py-1.5 text-sm font-medium">
                  Good
                </button>
                <button onClick={() => grade(current.id, 3)} className="rounded border border-emerald-400/50 text-emerald-400 px-3 py-1.5 text-sm hover:bg-emerald-400/10">
                  Easy
                </button>
              </div>
            </>
          ) : (
            <button onClick={() => reveal(current.id)} className="rounded bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] px-4 py-2 text-sm font-medium">
              Show answer
            </button>
          )}
        </div>
      ) : (
        <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-6 text-center text-sm text-[var(--sarema-ivory-dim)]">
          Nothing due right now. Add items from the raga library, taal metronome, or glossary.
        </div>
      )}

      {items.length > 0 && (
        <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] divide-y divide-[var(--sarema-border)]">
          {items.map((i) => (
            <div key={i.id} className="flex items-center gap-2 px-4 py-2.5 text-sm text-[var(--sarema-ivory)]">
              <span className="text-xs text-[var(--sarema-ivory-dim)] w-28 shrink-0">{TYPE_LABELS[i.type]}</span>
              <span className="flex-1 truncate">{i.label}</span>
              <span className="text-xs text-[var(--sarema-ivory-dim)]">
                {i.paused ? "paused" : new Date(i.dueAt).toLocaleDateString()}
              </span>
              <button onClick={() => togglePause(i.id, i.paused)} title={i.paused ? "Resume" : "Pause"} className="text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]">
                {i.paused ? <Play size={14} /> : <Pause size={14} />}
              </button>
              <button onClick={() => remove(i.id)} title="Remove" className="text-[var(--sarema-ivory-dim)] hover:text-red-400">
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
