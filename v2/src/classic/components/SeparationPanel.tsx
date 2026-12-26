import { useEffect, useRef, useState } from "react";
import { AudioLines, Scissors } from "lucide-react";
import type { SeparationStatus } from "../types/analysis";
import { getSeparationStatus, startSeparation } from "../services/api";

interface Props {
  jobId: string;
  activeSource: "original" | "vocals" | "accompaniment";
  onSourceChange: (source: "original" | "vocals" | "accompaniment") => void;
}

export default function SeparationPanel({ jobId, activeSource, onSourceChange }: Props) {
  const [status, setStatus] = useState<SeparationStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pollRef = useRef<number | null>(null);

  useEffect(() => {
    getSeparationStatus(jobId)
      .then(setStatus)
      .catch((e) => setError(e instanceof Error ? e.message : "Couldn't check separation status."));
    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current);
    };
  }, [jobId]);

  const trigger = async () => {
    setError(null);
    try {
      const s = await startSeparation(jobId);
      setStatus(s);
      pollRef.current = window.setInterval(async () => {
        try {
          const latest = await getSeparationStatus(jobId);
          setStatus(latest);
          if (latest.separation_status !== "processing") {
            if (pollRef.current) window.clearInterval(pollRef.current);
          }
        } catch (e) {
          if (pollRef.current) window.clearInterval(pollRef.current);
          setError(e instanceof Error ? e.message : "Lost track of separation progress.");
        }
      }, 2000);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't start separation.");
    }
  };

  return (
    <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-4">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-sm font-medium text-[var(--sarema-ivory-dim)]">
          <Scissors size={14} /> Vocal / Accompaniment Separation
        </h3>
        {(!status || status.separation_status === "not_requested") && (
          <button
            onClick={trigger}
            className="flex items-center gap-1.5 rounded bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] px-3 py-1.5 text-sm font-medium hover:bg-[var(--sarema-gold-soft)]"
          >
            Run separation (Demucs)
          </button>
        )}
        {status?.separation_status === "processing" && (
          <span className="text-sm text-[var(--sarema-ivory-dim)] flex items-center gap-2">
            <AudioLines size={14} className="animate-pulse" /> Separating… this can take a minute or two
          </span>
        )}
        {status?.separation_status === "failed" && (
          <span className="text-sm text-[var(--sarema-danger)]">Separation failed: {status.separation_error}</span>
        )}
      </div>
      {error && <p className="text-sm text-[var(--sarema-danger)] mt-2">{error}</p>}

      {status?.separation_status === "completed" && (
        <div className="mt-3 flex items-center gap-2">
          <span className="text-xs text-[var(--sarema-ivory-dim)] mr-1">Play from:</span>
          {(["original", "vocals", "accompaniment"] as const).map((src) => (
            <button
              key={src}
              onClick={() => onSourceChange(src)}
              className={`rounded px-3 py-1 text-sm capitalize border ${
                activeSource === src
                  ? "border-[var(--sarema-gold)] text-[var(--sarema-gold-soft)] bg-[var(--sarema-gold)]/10"
                  : "border-[var(--sarema-border)] text-[var(--sarema-ivory-dim)] hover:border-[var(--sarema-gold)]/50"
              }`}
            >
              {src}
            </button>
          ))}
        </div>
      )}
      <p className="text-xs text-[var(--sarema-ivory-dim)]/70 mt-2">
        Uses Demucs's pretrained htdemucs model. This now also runs automatically before pitch/tonic analysis, so
        tanpura/tabla/harmonium accompaniment doesn't pull Sa detection onto the wrong note — quality still varies
        with recording conditions, so treat the vocal stem as an aid, not a perfectly clean signal.
      </p>
    </div>
  );
}
