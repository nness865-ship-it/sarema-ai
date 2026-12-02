import { useState } from "react";
import { Check, ChevronDown, ChevronUp } from "lucide-react";
import type { RagaCandidate } from "../types/analysis";
import { correctRaga } from "../services/api";

interface Props {
  candidates: RagaCandidate[];
  jobId: string;
}

export default function RagaPanel({ candidates, jobId }: Props) {
  const [expanded, setExpanded] = useState<number | null>(0);
  const [confirmed, setConfirmed] = useState<string | null>(null);

  if (candidates.length === 0) {
    return (
      <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-4 text-sm text-[var(--sarema-ivory-dim)]">
        Not enough transcribed swars yet to suggest a raga.
      </div>
    );
  }

  const maxScore = Math.max(...candidates.map((c) => c.match_score), 0.01);

  return (
    <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-4">
      <div className="flex items-baseline justify-between mb-1">
        <h3 className="text-sm font-medium text-[var(--sarema-ivory-dim)]">Possible Raga (rule-based match, not a trained model)</h3>
      </div>
      <p className="text-xs text-[var(--sarema-ivory-dim)]/70 mb-3">
        Ranked by scale/vadi/samvadi overlap against a 16-raga reference. Not a statistical probability — review the
        reasoning before trusting a rank.
      </p>
      <div className="space-y-2">
        {candidates.map((c, i) => {
          const isOpen = expanded === i;
          const barWidth = Math.max(4, (c.match_score / maxScore) * 100);
          return (
            <div key={c.raga} className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)]">
              <button
                className="w-full flex items-center gap-3 px-3 py-2 text-left"
                onClick={() => setExpanded(isOpen ? null : i)}
              >
                <span className="text-xs text-[var(--sarema-ivory-dim)] w-5">{i + 1}</span>
                <span className="font-medium text-[var(--sarema-ivory)] flex-1">{c.raga}</span>
                <span className="text-xs text-[var(--sarema-ivory-dim)]">{c.thaat} thaat</span>
                <div className="w-20 h-1.5 rounded-full bg-[var(--sarema-bg)] overflow-hidden">
                  <div className="h-full bg-[var(--sarema-gold)]" style={{ width: `${barWidth}%` }} />
                </div>
                {isOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
              {isOpen && (
                <div className="px-3 pb-3 text-sm text-[var(--sarema-ivory-dim)] space-y-1.5">
                  <p>{c.reasoning}</p>
                  {c.matched_swars.length > 0 && (
                    <p>
                      <span className="text-[var(--sarema-ivory)]">Matched swars:</span> {c.matched_swars.join(", ")}
                    </p>
                  )}
                  {c.missing_swars.length > 0 && (
                    <p>
                      <span className="text-[var(--sarema-ivory)]">Not yet heard:</span> {c.missing_swars.join(", ")}
                    </p>
                  )}
                  <button
                    onClick={async () => {
                      await correctRaga(jobId, c.raga);
                      setConfirmed(c.raga);
                    }}
                    className="flex items-center gap-1.5 mt-1 text-xs rounded border border-[var(--sarema-border)] px-2.5 py-1 hover:border-[var(--sarema-gold)] text-[var(--sarema-ivory)]"
                  >
                    <Check size={12} /> This is correct
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
      {confirmed && (
        <p className="text-xs text-[var(--sarema-success)] mt-2">Thanks — recorded "{confirmed}" as the confirmed raga.</p>
      )}
    </div>
  );
}
