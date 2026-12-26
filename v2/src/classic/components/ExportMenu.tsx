import { useState } from "react";
import { Download } from "lucide-react";
import { exportResult } from "../services/api";

interface Props {
  jobId: string;
}

export default function ExportMenu({ jobId }: Props) {
  const [busy, setBusy] = useState<string | null>(null);

  const doExport = async (format: "csv" | "json" | "sargam") => {
    setBusy(format);
    try {
      const blob = await exportResult(jobId, format);
      const ext = format === "sargam" ? "txt" : format;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `sarema_${jobId.slice(0, 8)}.${ext}`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex items-center gap-2">
      {(["csv", "json", "sargam"] as const).map((fmt) => (
        <button
          key={fmt}
          disabled={busy !== null}
          onClick={() => doExport(fmt)}
          className="flex items-center gap-1.5 rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-3 py-1.5 text-sm text-[var(--sarema-ivory)] hover:border-[var(--sarema-gold)] disabled:opacity-50"
        >
          <Download size={13} />
          {busy === fmt ? "Exporting…" : fmt.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
