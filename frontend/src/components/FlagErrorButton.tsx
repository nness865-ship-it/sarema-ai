/** Ch.61: a correction workflow for reference content — raga/taal profiles,
 * lessons, reference entries — without any editor role to auto-apply a fix
 * (Ch.53's teacher tools are out of scope). Flagging is additive: it never
 * edits the content itself, just records that a learner thinks it's wrong,
 * for whoever maintains the content next. */
import { useState } from "react";
import { Flag } from "lucide-react";
import { flagContentError } from "../services/api";

interface Props {
  contentType: "raga" | "taal" | "lesson" | "reference";
  contentId: string;
  label?: string;
}

export default function FlagErrorButton({ contentType, contentId, label = "Flag an error" }: Props) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");

  const submit = async () => {
    if (!note.trim()) return;
    setStatus("sending");
    try {
      await flagContentError(contentType, contentId, note.trim());
      setStatus("sent");
      setNote("");
    } catch {
      setStatus("error");
    }
  };

  if (status === "sent") {
    return <p className="text-[11px] text-[var(--sarema-success)]">Thanks — noted for review.</p>;
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="flex items-center gap-1 text-[11px] text-[var(--sarema-ivory-dim)]/70 hover:text-[var(--sarema-danger)]"
      >
        <Flag size={10} /> {label}
      </button>
    );
  }

  return (
    <div className="space-y-1.5">
      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="What looks wrong here?"
        rows={2}
        className="w-full rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1 text-[11px] text-[var(--sarema-ivory)]"
      />
      <div className="flex gap-2">
        <button
          onClick={submit}
          disabled={status === "sending" || !note.trim()}
          className="rounded-full bg-[var(--sarema-danger)]/80 text-white px-2.5 py-1 text-[10px] font-medium disabled:opacity-50"
        >
          {status === "sending" ? "Sending…" : "Submit"}
        </button>
        <button onClick={() => setOpen(false)} className="rounded-full border border-[var(--sarema-border)] px-2.5 py-1 text-[10px] text-[var(--sarema-ivory-dim)]">
          Cancel
        </button>
      </div>
      {status === "error" && <p className="text-[10px] text-[var(--sarema-danger)]">Couldn't send — try again.</p>}
    </div>
  );
}
