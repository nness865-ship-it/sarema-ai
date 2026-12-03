import { useState } from "react";
import { Wind, Copy, Trash2 } from "lucide-react";
import { parseSargamPhrase } from "../utils/sargamPhrase";
import { serializePhrase } from "../utils/phraseOps";
import { generateTaanFromSeed } from "../utils/paltaVariations";
import { setPendingPhrase } from "../utils/pendingPhrase";
import GlossaryTerm from "./GlossaryTerm";
import { loadTaans, saveTaan, deleteTaan, duplicateTaan, loadTaanMarks, setTaanMark, type SavedTaan } from "../utils/taanLibrary";

const PLACEHOLDER = "S R G M P";

export default function TaanBuilder() {
  const [seed, setSeed] = useState("");
  const [generated, setGenerated] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [saved, setSaved] = useState<SavedTaan[]>(() => loadTaans());
  const [marks, setMarks] = useState(() => loadTaanMarks());

  const generate = () => {
    setError(null);
    const { items, unmatched } = parseSargamPhrase(seed);
    if (unmatched.length > 0) {
      setError(`Didn't recognize: ${unmatched.join(", ")}`);
    }
    const taan = generateTaanFromSeed(items);
    if (taan.length === 0) {
      setError("Need at least 3 recognizable notes in the seed phrase to build a taan from.");
      setGenerated(null);
      return;
    }
    setGenerated(serializePhrase(taan));
    setName("Taan from " + (seed.trim().slice(0, 24) || "seed"));
  };

  const openInTaalPlayer = () => {
    if (!generated) return;
    setPendingPhrase(generated, name || "a generated taan");
  };

  const openInPhraseEditor = () => {
    if (!generated) return;
    setPendingPhrase(generated, name || "a generated taan");
  };

  const handleSave = () => {
    if (!generated || !name.trim()) return;
    const now = Date.now();
    setSaved(saveTaan({ id: crypto.randomUUID(), name: name.trim(), tags: ["taan"], text: generated, createdAt: now, updatedAt: now }));
  };

  const mark = (id: string, comfort: "comfortable" | "needs_work") => {
    setMarks(setTaanMark(id, comfort));
  };

  return (
    <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-5">
      <h3 className="flex items-center gap-2 text-sm font-medium text-[var(--sarema-ivory)] mb-1">
        <Wind size={15} className="text-[var(--sarema-gold)]" /> <GlossaryTerm term="Taan">Taan</GlossaryTerm> Builder
      </h3>
      <p className="text-xs text-[var(--sarema-ivory-dim)]/70 mb-4">
        Type a short seed phrase in sargam and generate a rhythmically even taan from it, using the same palta
        turn-pattern technique the alankar generator uses. This is a generated practice exercise, not a transcription
        of a real performance. Open it in the taal player above and use its tempo slider to practice slow — it's
        scheduled note-by-note, so slowing down never changes pitch — then speed it back up as it gets comfortable.
      </p>

      <textarea
        value={seed}
        onChange={(e) => setSeed(e.target.value)}
        placeholder={PLACEHOLDER}
        rows={2}
        className="w-full rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2.5 py-2 text-sm text-[var(--sarema-ivory)] font-mono mb-2"
      />
      <button
        onClick={generate}
        disabled={!seed.trim()}
        className="rounded bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] px-3 py-1.5 text-sm font-medium hover:bg-[var(--sarema-gold-soft)] disabled:opacity-50 mb-3"
      >
        Generate taan
      </button>

      {error && <p className="text-xs text-red-400 mb-3">{error}</p>}

      {generated && (
        <div className="mb-4">
          <div className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2.5 py-2 text-sm text-[var(--sarema-ivory)] font-mono mb-2 break-words">
            {generated}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Name this taan"
              className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1.5 text-sm text-[var(--sarema-ivory)]"
            />
            <button onClick={handleSave} className="rounded border border-[var(--sarema-border)] px-2.5 py-1.5 text-sm text-[var(--sarema-ivory)] hover:bg-[var(--sarema-border)]">
              Save
            </button>
            <button onClick={openInTaalPlayer} className="rounded border border-[var(--sarema-border)] px-2.5 py-1.5 text-sm text-[var(--sarema-ivory)] hover:bg-[var(--sarema-border)]">
              Open in taal player ↑
            </button>
            <button onClick={openInPhraseEditor} className="rounded border border-[var(--sarema-border)] px-2.5 py-1.5 text-sm text-[var(--sarema-ivory)] hover:bg-[var(--sarema-border)]">
              Open in phrase editor ↑
            </button>
          </div>
        </div>
      )}

      {saved.length > 0 && (
        <div>
          <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">
            Saved taans — mark how each feels (used by the daily planner later)
          </label>
          <ul className="space-y-1.5">
            {saved.map((t) => (
              <li key={t.id} className="flex items-center gap-2 text-sm text-[var(--sarema-ivory)]">
                <button onClick={() => { setGenerated(t.text); setName(t.name); }} className="hover:text-[var(--sarema-gold)] underline-offset-2 hover:underline">
                  {t.name}
                </button>
                <button
                  onClick={() => mark(t.id, "comfortable")}
                  className={`text-xs rounded px-2 py-0.5 border ${marks[t.id] === "comfortable" ? "border-emerald-400 text-emerald-400" : "border-[var(--sarema-border)] text-[var(--sarema-ivory-dim)]"}`}
                >
                  Comfortable
                </button>
                <button
                  onClick={() => mark(t.id, "needs_work")}
                  className={`text-xs rounded px-2 py-0.5 border ${marks[t.id] === "needs_work" ? "border-[var(--sarema-gold)] text-[var(--sarema-gold)]" : "border-[var(--sarema-border)] text-[var(--sarema-ivory-dim)]"}`}
                >
                  Needs work
                </button>
                <button onClick={() => setSaved(duplicateTaan(t.id))} title="Duplicate" className="ml-auto text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]">
                  <Copy size={13} />
                </button>
                <button onClick={() => setSaved(deleteTaan(t.id))} title="Delete" className="text-[var(--sarema-ivory-dim)] hover:text-red-400">
                  <Trash2 size={13} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
