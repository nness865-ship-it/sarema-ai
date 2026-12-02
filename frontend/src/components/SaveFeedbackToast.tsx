import { useEffect, useState } from "react";
import { AlertTriangle } from "lucide-react";
import type { SaveFeedbackDetail } from "../utils/saveFeedback";

export default function SaveFeedbackToast() {
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<SaveFeedbackDetail>).detail;
      if (!detail || detail.ok) return;
      setMessage(detail.message);
      const timeout = window.setTimeout(() => setMessage(null), 6000);
      return () => window.clearTimeout(timeout);
    };
    window.addEventListener("sarema:save-feedback", handler);
    return () => window.removeEventListener("sarema:save-feedback", handler);
  }, []);

  if (!message) return null;

  return (
    <div className="fixed bottom-5 right-5 z-50 flex items-start gap-2 rounded-lg border border-[var(--sarema-danger)]/50 bg-[var(--sarema-bg)] px-4 py-3 shadow-lg max-w-sm">
      <AlertTriangle size={16} className="text-[var(--sarema-danger)] shrink-0 mt-0.5" />
      <div className="flex-1">
        <p className="text-sm text-[var(--sarema-danger)] font-medium">Save failed</p>
        <p className="text-xs text-[var(--sarema-ivory-dim)] mt-0.5">{message}</p>
      </div>
      <button onClick={() => setMessage(null)} className="text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)] text-xs">
        ✕
      </button>
    </div>
  );
}
