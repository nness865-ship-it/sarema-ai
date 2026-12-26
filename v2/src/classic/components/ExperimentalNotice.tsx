import { FlaskConical } from "lucide-react";
import type { ExperimentalModuleStatus } from "../types/analysis";

interface Props {
  modules: Record<string, ExperimentalModuleStatus>;
}

const LABELS: Record<string, string> = {
  source_separation: "Vocal/accompaniment separation",
  raga_identification: "Raga identification",
  taan_detection: "Taan detection",
  taal_analysis: "Taal & rhythm analysis",
  section_detection: "Alap / section detection",
};

const STATUS_LABELS: Record<string, string> = {
  unavailable: "Unavailable",
  heuristic: "Heuristic (not a trained model)",
  partial: "Partially automated",
  "available-on-request": "Available on request",
};

export default function ExperimentalNotice({ modules }: Props) {
  const entries = Object.entries(modules);
  if (entries.length === 0) return null;

  return (
    <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-4">
      <h3 className="flex items-center gap-2 text-sm font-medium text-[var(--sarema-ivory-dim)] mb-2">
        <FlaskConical size={15} className="text-[var(--sarema-gold)]" />
        What's real vs. not in this build
      </h3>
      <ul className="space-y-1.5">
        {entries.map(([key, m]) => (
          <li key={key} className="text-sm text-[var(--sarema-ivory-dim)] flex gap-2">
            <span className="text-[var(--sarema-ivory)] min-w-[220px]">{LABELS[key] ?? key}</span>
            <span className="text-[var(--sarema-gold-soft)] shrink-0">{STATUS_LABELS[m.status] ?? m.status}</span>
            <span>— {m.reason ?? "no further detail available"}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
