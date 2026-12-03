import { useEffect, useState } from "react";
import { GitCompare } from "lucide-react";
import { getRagaLibrary, getRagaLibraryPhrase } from "../services/api";
import { alignSequences, type AlignStep } from "../utils/sequenceAlign";
import { SWAR_SHORT_DEFS } from "../utils/swarShorts";
import type { PhraseType, RagaLibraryEntry, SwarEvent } from "../types/analysis";

const DISPLAY_TO_SHORT: Record<string, string> = Object.fromEntries(SWAR_SHORT_DEFS.map((s) => [s.display, s.short]));

const PHRASE_TYPES: { value: PhraseType; label: string }[] = [
  { value: "pakad", label: "Pakad" },
  { value: "aroh", label: "Aroh" },
  { value: "avroh", label: "Avroh" },
  { value: "taan", label: "Taan (generated)" },
];

/** Collapses consecutive repeats of the same swar — a sustained note is one
 * event in the comparison, not N. */
function compress(events: SwarEvent[]): string[] {
  const out: string[] = [];
  for (const e of events) {
    const short = DISPLAY_TO_SHORT[e.swar];
    if (short && out[out.length - 1] !== short) out.push(short);
  }
  return out;
}

function chipFor(step: AlignStep): { text: string; className: string } | null {
  const short = step.a ?? step.b;
  if (!short) return null;
  const display = SWAR_SHORT_DEFS.find((s) => s.short === short)?.display ?? short;
  switch (step.op) {
    case "match":
      return { text: display, className: "border-emerald-400/60 text-emerald-300" };
    case "substitute":
      return { text: display, className: "border-[var(--sarema-gold)]/60 text-[var(--sarema-gold)]" };
    case "insert":
      return { text: display, className: "border-red-400/60 text-red-300" };
    case "delete":
      return { text: display, className: "border-dashed border-[var(--sarema-ivory-dim)]/50 text-[var(--sarema-ivory-dim)]" };
  }
}

export default function TakeComparison({ events }: { events: SwarEvent[] }) {
  const [open, setOpen] = useState(false);
  const [ragas, setRagas] = useState<RagaLibraryEntry[]>([]);
  const [ragaName, setRagaName] = useState("");
  const [phraseType, setPhraseType] = useState<PhraseType>("pakad");
  const [steps, setSteps] = useState<AlignStep[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open && ragas.length === 0) {
      getRagaLibrary()
        .then((list) => {
          setRagas(list);
          setRagaName(list[0]?.name ?? "");
        })
        .catch((e) => setError(e instanceof Error ? e.message : "Couldn't load the raga list."));
    }
  }, [open, ragas.length]);

  const run = async () => {
    setLoading(true);
    setSteps(null);
    setError(null);
    try {
      const phrase = await getRagaLibraryPhrase(ragaName, phraseType);
      const reference = phrase.notes.map((n) => n.short);
      const yours = compress(events);
      setSteps(alignSequences(yours, reference));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't run the comparison.");
    } finally {
      setLoading(false);
    }
  };

  const mismatches = steps?.filter((s) => s.op !== "match") ?? [];

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="flex items-center gap-1.5 rounded border border-[var(--sarema-border)] px-3 py-1.5 text-sm text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]"
      >
        <GitCompare size={14} /> Compare against a reference phrase
      </button>
    );
  }

  return (
    <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-4">
      <h3 className="text-sm font-medium text-[var(--sarema-ivory-dim)] mb-1 flex items-center gap-1.5">
        <GitCompare size={14} /> Reference comparison
      </h3>
      <p className="text-xs text-[var(--sarema-ivory-dim)] mb-3">
        Lines up your detected swar sequence against a built-in reference phrase's note sequence, by order — not
        timing, tone, or ornament, and not your own earlier takes or a teacher's reference (not available yet).
        There's no single score here; just where the sequences match, substitute, or differ in length.
      </p>
      <div className="flex flex-wrap items-end gap-2 mb-3">
        <select value={ragaName} onChange={(e) => setRagaName(e.target.value)} className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1.5 text-sm text-[var(--sarema-ivory)]">
          {ragas.map((r) => (
            <option key={r.name} value={r.name}>{r.name}</option>
          ))}
        </select>
        <select value={phraseType} onChange={(e) => setPhraseType(e.target.value as PhraseType)} className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1.5 text-sm text-[var(--sarema-ivory)]">
          {PHRASE_TYPES.map((p) => (
            <option key={p.value} value={p.value}>{p.label}</option>
          ))}
        </select>
        <button onClick={run} disabled={loading || !ragaName} className="rounded bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] px-3 py-1.5 text-sm font-medium disabled:opacity-50">
          {loading ? "Comparing…" : "Compare"}
        </button>
        <button onClick={() => setOpen(false)} className="text-sm text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]">
          Close
        </button>
      </div>

      {error && <p className="text-sm text-[var(--sarema-danger)] mb-3">{error}</p>}

      {steps && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {steps.map((s, i) => {
              const chip = chipFor(s);
              if (!chip) return null;
              return (
                <span key={i} className={`rounded border px-2 py-0.5 text-xs ${chip.className}`}>
                  {chip.text}
                </span>
              );
            })}
          </div>
          <div className="flex gap-4 text-[11px] text-[var(--sarema-ivory-dim)]">
            <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-400" /> match</span>
            <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[var(--sarema-gold)]" /> substituted</span>
            <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-red-400" /> extra in your take</span>
            <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[var(--sarema-ivory-dim)]" /> missing from your take</span>
          </div>
          {mismatches.length === 0 ? (
            <p className="text-sm text-emerald-300">Your sequence matches the reference's note order exactly.</p>
          ) : (
            <ul className="text-sm text-[var(--sarema-ivory)] space-y-1 list-disc list-inside">
              {mismatches.map((s, i) => {
                const yourDisplay = s.a ? SWAR_SHORT_DEFS.find((d) => d.short === s.a)?.display : null;
                const refDisplay = s.b ? SWAR_SHORT_DEFS.find((d) => d.short === s.b)?.display : null;
                if (s.op === "substitute") return <li key={i}>You sang {yourDisplay}; the reference has {refDisplay} there.</li>;
                if (s.op === "insert") return <li key={i}>Extra note in your take: {yourDisplay} (not in the reference at this point).</li>;
                return <li key={i}>Missing from your take: {refDisplay} (present in the reference).</li>;
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
