import { useState } from "react";
import { Check, Pencil, Star } from "lucide-react";
import type { TonicInfo } from "../types/analysis";
import { hzToNoteName } from "../utils/pitch";
import { getRememberedSa, rememberSa } from "../utils/myTonic";

interface Props {
  tonic: TonicInfo;
  onCorrect: (hz: number) => void;
  busy?: boolean;
}

export default function TonicPanel({ tonic, onCorrect, busy }: Props) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(String(tonic.detected_hz));
  const myTonic = getRememberedSa();

  const apply = (hz: number) => {
    rememberSa(hz);
    onCorrect(hz);
  };

  return (
    <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-4">
      <h3 className="text-sm font-medium text-[var(--sarema-ivory-dim)] mb-2">Detected Sa (Tonic)</h3>
      {myTonic != null && tonic.method !== "manual-override" && Math.abs(myTonic - tonic.detected_hz) > 1 && (
        <button
          disabled={busy}
          onClick={() => apply(myTonic)}
          className="flex items-center gap-1.5 mb-2 text-xs rounded border border-[var(--sarema-gold)]/50 bg-[var(--sarema-gold)]/10 px-2.5 py-1.5 text-[var(--sarema-gold)] hover:bg-[var(--sarema-gold)]/20 disabled:opacity-50"
        >
          <Star size={12} /> Use your usual Sa — {hzToNoteName(myTonic)} ({myTonic} Hz)
        </button>
      )}
      <div className="flex items-center gap-3">
        {editing ? (
          <>
            <input
              type="number"
              step="0.1"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              className="w-24 rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1 text-[var(--sarema-ivory)] text-lg"
            />
            <span className="text-[var(--sarema-ivory-dim)]">Hz</span>
            {parseFloat(value) > 0 && (
              <span className="text-sm text-[var(--sarema-gold-soft)]">({hzToNoteName(parseFloat(value))})</span>
            )}
            <button
              disabled={busy}
              onClick={() => {
                const hz = parseFloat(value);
                if (hz > 0) {
                  apply(hz);
                  setEditing(false);
                }
              }}
              className="flex items-center gap-1 rounded bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] px-3 py-1 text-sm font-medium hover:bg-[var(--sarema-gold-soft)] disabled:opacity-50"
            >
              <Check size={14} /> Apply & re-analyze
            </button>
          </>
        ) : (
          <>
            <span className="text-2xl font-semibold text-[var(--sarema-gold-soft)]">{hzToNoteName(tonic.detected_hz)}</span>
            <span className="text-sm text-[var(--sarema-ivory-dim)]">{tonic.detected_hz} Hz</span>
            <span className="text-sm text-[var(--sarema-ivory-dim)]">
              {tonic.method === "manual-override" ? "manual override" : `confidence ${(tonic.confidence * 100).toFixed(0)}%`}
            </span>
            <button
              onClick={() => setEditing(true)}
              className="ml-auto flex items-center gap-1 text-sm text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-gold)]"
            >
              <Pencil size={14} /> Correct
            </button>
          </>
        )}
      </div>

      {tonic.candidates.length > 1 && (
        <div className="mt-3">
          <p className="text-xs text-[var(--sarema-ivory-dim)] mb-1">
            Alternative candidates (octave/harmonic ambiguity is common — pick one if the detected Sa sounds wrong):
          </p>
          <div className="flex gap-2 flex-wrap">
            {tonic.candidates.map((c) => (
              <button
                key={c.frequency_hz}
                disabled={busy}
                onClick={() => apply(c.frequency_hz)}
                className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2.5 py-1 text-xs text-[var(--sarema-ivory)] hover:border-[var(--sarema-gold)] disabled:opacity-50"
              >
                {hzToNoteName(c.frequency_hz)} ({c.frequency_hz} Hz) · {(c.confidence * 100).toFixed(0)}%
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
