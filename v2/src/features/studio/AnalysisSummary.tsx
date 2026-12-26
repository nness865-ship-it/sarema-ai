import { Mic2, Sparkles } from "lucide-react";
import { RAGAS } from "@/core/music/ragas";
import { saFromHz } from "@/core/session";
import { useNav } from "@/app/routes";
import { useRiyaz } from "@/features/riyaz/store";
import type { AnalysisResult } from "@/classic/types/analysis";

const IN_SUR = 25;

/** The headline of an analysis: Sa, likely raga, how much was in sur, and what to do next. */
export function AnalysisSummary({ result, onGuru }: { result: AnalysisResult; onGuru: () => void }) {
  const go = useNav((s) => s.go);
  const sa = saFromHz(result.tonic.detected_hz);
  const ev = result.swar_events.filter((e) => e.duration > 0.08);
  const total = ev.reduce((a, e) => a + e.duration, 0);
  const sur = total ? ev.filter((e) => Math.abs(e.deviation_cents) <= IN_SUR).reduce((a, e) => a + e.duration, 0) / total : 0;
  const top = result.raga_candidates[0];
  const known = top ? RAGAS.find((r) => r.name.toLowerCase().replace(/\s+/g, "") === top.raga.toLowerCase().replace(/\s+/g, "")) : undefined;

  // Swars sung most often off-sur (by time)
  const off = new Map<string, number>();
  for (const e of ev) if (Math.abs(e.deviation_cents) > IN_SUR) off.set(e.sargam, (off.get(e.sargam) ?? 0) + e.duration);
  const worst = [...off.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([s]) => s);

  const mins = Math.floor(result.audio.duration_seconds / 60);
  const secs = Math.round(result.audio.duration_seconds % 60);
  const cells: [string, string, string][] = [
    [`${sa.note}${sa.octave}`, "Your Sa", `${Math.round(result.tonic.detected_hz)} Hz · ${Math.round(result.tonic.confidence * 100)}% sure`],
    [total ? `${Math.round(sur * 100)}%` : "–", "In sur", `within ±${IN_SUR} cents, by time`],
    [top ? top.raga : "–", "Closest raga", !top ? "not enough notes" : result.raga_candidates[1] ? `then ${result.raga_candidates[1].raga} · a guess from the notes` : "a guess from the notes"],
    [`${mins}:${String(secs).padStart(2, "0")}`, "Length", `${ev.length} notes found`],
  ];

  return (
    <div className="rounded-3xl border border-line bg-ink-1 p-6">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {cells.map(([v, k, sub]) => (
          <div key={k}>
            <p className="text-[12px] text-fg-faint">{k}</p>
            <p className="display mt-1 truncate text-[34px] leading-none">{v}</p>
            <p className="mt-1 text-[12px] text-fg-faint">{sub}</p>
          </div>
        ))}
      </div>
      <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-line pt-5">
        <p className="mr-auto text-[14px] text-fg-dim">
          {worst.length ? <>Most time off sur on <span className="text-fg">{worst.join(" and ")}</span>.</> : total ? "Every note held close to sur." : "Too few clear notes to judge sur."}
        </p>
        {known && (
          <button
            onClick={() => {
              useRiyaz.getState().set({ ragaId: known.id });
              go("riyaz:trainer");
            }}
            className="flex h-10 items-center gap-2 rounded-full bg-saffron px-4 text-[13px] font-medium text-ink hover:brightness-110"
          >
            <Mic2 size={14} /> Practise {known.name}
          </button>
        )}
        <button onClick={onGuru} className="flex h-10 items-center gap-2 rounded-full border border-line-strong px-4 text-[13px] hover:bg-ink-3">
          <Sparkles size={14} /> Ask the Guru about it
        </button>
      </div>
    </div>
  );
}
