interface Props {
  stage: string;
  progress: number;
}

const STAGE_LABELS: Record<string, string> = {
  queued: "Queued",
  loading_audio: "Loading & preprocessing audio",
  separating_vocals: "Isolating vocals (Demucs) so accompaniment doesn't bias pitch detection",
  tracking_pitch: "Tracking pitch (pYIN)",
  detecting_tonic: "Detecting tonic (Sa)",
  transcribing_swars: "Transcribing swars",
  identifying_raga: "Matching against raga knowledge base",
  analyzing_rhythm: "Detecting tempo & beats",
  detecting_taans: "Scanning for fast passages (taans)",
  detecting_sections: "Segmenting alap/composition/taan sections",
  finalizing: "Finalizing results",
  completed: "Completed",
  failed: "Failed",
};

export default function ProgressIndicator({ stage, progress }: Props) {
  return (
    <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-5">
      <p className="text-sm text-[var(--sarema-ivory)] mb-2">{STAGE_LABELS[stage] ?? stage}</p>
      <div className="h-1.5 w-full rounded-full bg-[var(--sarema-surface-2)] overflow-hidden">
        <div
          className="h-full rounded-full bg-[var(--sarema-gold)] transition-all duration-300"
          style={{ width: `${Math.round(progress * 100)}%` }}
        />
      </div>
    </div>
  );
}
