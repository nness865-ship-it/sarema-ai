import { useEffect, useState } from "react";
import { Sparkles, Copy, Trash2 } from "lucide-react";
import { getGuruRagas, getGuruPhrase } from "../services/api";
import { SWAR_SHORT_MAP } from "../utils/swarShorts";
import { setPendingPhrase } from "../utils/pendingPhrase";
import GlossaryTerm from "./GlossaryTerm";
import { loadAlankars, saveAlankar, deleteAlankar, duplicateAlankar, type SavedAlankar } from "../utils/alankarLibrary";
import type { RagaInfo, PhraseNote } from "../types/analysis";

/** Converts the backend's generated palta/alankar run (PhraseNote[], see
 * raga_phrases.py's `_palta_run`) into the same plain sargam text every
 * other Riyaz Studio tool reads and writes — no new notation, no
 * translation loss once it's opened elsewhere. */
function notesToText(notes: PhraseNote[]): string {
  return notes.map((n) => SWAR_SHORT_MAP[n.short]?.letter ?? "?").join(" ");
}

export default function AlankarGenerator() {
  const [ragas, setRagas] = useState<RagaInfo[]>([]);
  const [ragaName, setRagaName] = useState("");
  const [generated, setGenerated] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [saved, setSaved] = useState<SavedAlankar[]>(() => loadAlankars());

  useEffect(() => {
    getGuruRagas()
      .then((list) => {
        setRagas(list);
        setRagaName(list[0]?.name ?? "");
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Couldn't load the raga list."));
  }, []);

  const generate = async () => {
    if (!ragaName) return;
    setBusy(true);
    setError(null);
    try {
      const phrase = await getGuruPhrase(ragaName, "taan");
      setGenerated(notesToText(phrase.notes));
      setName(`${ragaName} alankar`);
    } catch {
      setError("Couldn't generate a pattern for that raga — try another.");
    } finally {
      setBusy(false);
    }
  };

  const openInTaalPlayer = () => {
    if (!generated) return;
    setPendingPhrase(generated, `${name || ragaName + " alankar"} (in ${ragaName})`);
  };

  const openInPhraseEditor = () => {
    if (!generated) return;
    setPendingPhrase(generated, `${name || ragaName + " alankar"} (in ${ragaName})`);
  };

  const handleSave = () => {
    if (!generated || !name.trim()) return;
    const now = Date.now();
    setSaved(saveAlankar({ id: crypto.randomUUID(), name: name.trim(), tags: [ragaName], text: generated, createdAt: now, updatedAt: now }));
  };

  const loadSaved = (a: SavedAlankar) => {
    setGenerated(a.text);
    setName(a.name);
  };

  return (
    <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-5">
      <h3 className="flex items-center gap-2 text-sm font-medium text-[var(--sarema-ivory)] mb-1">
        <Sparkles size={15} className="text-[var(--sarema-gold)]" /> <GlossaryTerm term="Alankar">Alankar</GlossaryTerm> Generator
      </h3>
      <p className="text-xs text-[var(--sarema-ivory-dim)]/70 mb-4">
        Pick a raga and generate a standard alankar (palta) pattern built mechanically from its own aroh/avroh — a
        generated practice exercise, not a historical or lineage-specific teaching sequence. Open it in the taal
        player above to set tempo and taal and hear it on a real harmonium, or in the phrase editor to turn it into
        your own custom pattern.
      </p>

      <div className="flex flex-wrap items-end gap-3 mb-3">
        <div>
          <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Raga</label>
          <select
            value={ragaName}
            onChange={(e) => setRagaName(e.target.value)}
            className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1.5 text-sm text-[var(--sarema-ivory)]"
          >
            {ragas.map((r) => (
              <option key={r.name} value={r.name}>
                {r.name}
              </option>
            ))}
          </select>
        </div>
        <button
          onClick={generate}
          disabled={busy || !ragaName}
          className="rounded bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] px-3 py-1.5 text-sm font-medium hover:bg-[var(--sarema-gold-soft)] disabled:opacity-50"
        >
          {busy ? "Generating…" : "Generate pattern"}
        </button>
      </div>

      {error && <p className="text-xs text-red-400 mb-3">{error}</p>}

      {generated && (
        <div className="mb-4">
          <div className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2.5 py-2 text-sm text-[var(--sarema-ivory)] font-mono mb-2 break-words">
            {generated}
          </div>
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Name this favorite"
              className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1.5 text-sm text-[var(--sarema-ivory)]"
            />
            <button onClick={handleSave} className="rounded border border-[var(--sarema-border)] px-2.5 py-1.5 text-sm text-[var(--sarema-ivory)] hover:bg-[var(--sarema-border)]">
              Save as favorite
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
          <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Favorites</label>
          <ul className="space-y-1">
            {saved.map((a) => (
              <li key={a.id} className="flex items-center gap-2 text-sm text-[var(--sarema-ivory)]">
                <button onClick={() => loadSaved(a)} className="hover:text-[var(--sarema-gold)] underline-offset-2 hover:underline">
                  {a.name}
                </button>
                <span className="text-xs text-[var(--sarema-ivory-dim)]">({a.tags.join(", ")})</span>
                <button onClick={() => setSaved(duplicateAlankar(a.id))} title="Duplicate" className="ml-auto text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]">
                  <Copy size={13} />
                </button>
                <button onClick={() => setSaved(deleteAlankar(a.id))} title="Delete" className="text-[var(--sarema-ivory-dim)] hover:text-red-400">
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
