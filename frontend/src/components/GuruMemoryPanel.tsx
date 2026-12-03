import { useEffect, useState } from "react";
import { Database, Download, Trash2, X } from "lucide-react";
import { clearGuruMemory, getGuruMemory, setGuruMemorySettings } from "../services/api";
import type { GuruMemorySnapshot } from "../types/analysis";

export default function GuruMemoryPanel({ sessionId, onClose }: { sessionId: string; onClose: () => void }) {
  const [snapshot, setSnapshot] = useState<GuruMemorySnapshot | null>(null);
  const [goalsDraft, setGoalsDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getGuruMemory(sessionId)
      .then((s) => {
        setSnapshot(s);
        setGoalsDraft(s.goals);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Couldn't load your memory settings."));
  }, [sessionId]);

  const toggleMemory = async (enabled: boolean) => {
    setSaving(true);
    setError(null);
    try {
      const s = await setGuruMemorySettings(sessionId, enabled);
      setSnapshot(s);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save that setting.");
    } finally {
      setSaving(false);
    }
  };

  const saveGoals = async () => {
    setSaving(true);
    setError(null);
    try {
      const s = await setGuruMemorySettings(sessionId, undefined, goalsDraft);
      setSnapshot(s);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save your goals.");
    } finally {
      setSaving(false);
    }
  };

  const handleClear = async () => {
    setSaving(true);
    setError(null);
    try {
      const s = await clearGuruMemory(sessionId);
      setSnapshot(s);
      setGoalsDraft("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't delete your goals and practice scores.");
    } finally {
      setSaving(false);
    }
  };

  const exportSnapshot = () => {
    if (!snapshot) return;
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `guru_memory_${sessionId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!snapshot) {
    return (
      <div className="mx-5 mb-3 rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-bg)]/40 p-4 space-y-2 shrink-0">
        <div className="flex items-center justify-between">
          <h4 className="flex items-center gap-2 text-xs font-medium text-[var(--sarema-ivory)]">
            <Database size={13} className="text-[var(--sarema-gold)]" /> Guru memory
          </h4>
          <button onClick={onClose} title="Close" className="text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-gold)]">
            <X size={14} />
          </button>
        </div>
        <p className="text-[11px] text-[var(--sarema-danger)]">{error ?? "Loading…"}</p>
      </div>
    );
  }

  return (
    <div className="mx-5 mb-3 rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-bg)]/40 p-4 space-y-3 shrink-0">
      <div className="flex items-center justify-between">
        <h4 className="flex items-center gap-2 text-xs font-medium text-[var(--sarema-ivory)]">
          <Database size={13} className="text-[var(--sarema-gold)]" /> Guru memory
        </h4>
        <button onClick={onClose} title="Close" className="text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-gold)]">
          <X size={14} />
        </button>
      </div>

      {error && <p className="text-[11px] text-[var(--sarema-danger)]">{error}</p>}

      <p className="text-[11px] text-[var(--sarema-ivory-dim)]/80 leading-relaxed">
        Your chat history is always kept so conversations can continue after you reload. This toggle controls
        something separate and optional: whether the guru remembers your typed goals across chats, and whether your
        practice-recording scores get saved here. Off by default.
      </p>

      <label className="flex items-center gap-2 text-xs text-[var(--sarema-ivory)]">
        <input
          type="checkbox"
          checked={snapshot.memory_enabled}
          disabled={saving}
          onChange={(e) => toggleMemory(e.target.checked)}
          className="accent-[var(--sarema-gold)]"
        />
        Remember my goals and practice scores across chats
      </label>

      {snapshot.memory_enabled && (
        <div className="space-y-1.5">
          <label className="text-[11px] text-[var(--sarema-ivory-dim)] block">
            Your goals (shown to the guru every chat while this is on)
          </label>
          <textarea
            value={goalsDraft}
            onChange={(e) => setGoalsDraft(e.target.value)}
            onBlur={saveGoals}
            rows={2}
            placeholder="e.g. prepping Yaman for a recital in March, want to work on taan speed"
            className="w-full rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2.5 py-1.5 text-xs text-[var(--sarema-ivory)]"
          />
        </div>
      )}

      <div className="text-[11px] text-[var(--sarema-ivory-dim)]/80 space-y-0.5">
        <p>What's stored right now:</p>
        <p>
          {snapshot.message_count} chat message{snapshot.message_count === 1 ? "" : "s"} ·{" "}
          {snapshot.attempts.length} practice attempt{snapshot.attempts.length === 1 ? "" : "s"} ·{" "}
          {snapshot.linked_job_id ? "a recording linked for discussion" : "no recording linked"}
          {snapshot.goals && " · goals saved"}
        </p>
      </div>

      <div className="flex items-center gap-3">
        <button
          onClick={exportSnapshot}
          className="flex items-center gap-1.5 text-xs text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-gold)]"
        >
          <Download size={12} /> Export what's stored (JSON)
        </button>
        <button
          onClick={handleClear}
          disabled={saving}
          className="flex items-center gap-1.5 text-xs text-[var(--sarema-danger)] hover:opacity-80 disabled:opacity-50"
        >
          <Trash2 size={12} /> Delete goals and practice scores
        </button>
      </div>
    </div>
  );
}
