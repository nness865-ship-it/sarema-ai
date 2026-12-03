import { useEffect, useMemo, useState } from "react";
import { Copy, Download, FileImage, History, Save, Search, Trash2, Volume2 } from "lucide-react";
import { getRagaLibrary, getRagaLibraryPhrase, getTaals } from "../services/api";
import { parseSargamPhrase } from "../utils/sargamPhrase";
import { findGrammarConflicts } from "../utils/ragaGrammar";
import { findSimilarPhrases, type CorpusPhrase, type SimilarityMatch } from "../utils/originalityCheck";
import { setPendingPhrase } from "../utils/pendingPhrase";
import { downloadBlob, renderHarmoniumWav, renderNotationImage } from "../utils/bandishExport";
import { NOTE_NAMES, noteNameToHz } from "../utils/pitch";
import LyricAssistant from "../components/LyricAssistant";
import {
  loadBandishes,
  saveBandish,
  deleteBandish,
  duplicateBandish,
  restoreBandishVersion,
  SaveError,
  type BandishVersion,
  type SavedBandish,
} from "../utils/bandishLibrary";
import type { RagaLibraryEntry, TaalDef } from "../types/analysis";

function Section({
  title,
  notation,
  setNotation,
  lyrics,
  setLyrics,
  conflicts,
  similar,
  ragaName,
  onOpenInTaalPlayer,
}: {
  title: string;
  notation: string;
  setNotation: (v: string) => void;
  lyrics: string;
  setLyrics: (v: string) => void;
  conflicts: string[];
  similar: SimilarityMatch[];
  ragaName?: string;
  onOpenInTaalPlayer: () => void;
}) {
  return (
    <div className="rounded border border-[var(--sarema-border)] border-l-2 border-l-[var(--sarema-gold)]/50 bg-[var(--sarema-surface-2)] p-3 mb-3">
      <h4 className="text-sm text-[var(--sarema-ivory)] font-medium mb-2">{title}</h4>
      <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Melodic line (sargam)</label>
      <textarea
        value={notation}
        onChange={(e) => setNotation(e.target.value)}
        rows={2}
        placeholder="S R G M P D N S"
        className="w-full rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface)] px-2.5 py-2 text-sm text-[var(--sarema-ivory)] font-mono mb-2"
      />
      <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Lyrics</label>
      <textarea
        value={lyrics}
        onChange={(e) => setLyrics(e.target.value)}
        rows={2}
        placeholder="(optional)"
        className="w-full rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface)] px-2.5 py-2 text-sm text-[var(--sarema-ivory)] mb-2"
      />
      <div className="mb-2">
        <LyricAssistant ragaName={ragaName} onInsert={(text) => setLyrics(lyrics ? `${lyrics}\n${text}` : text)} />
      </div>
      {conflicts.length > 0 && (
        <p className="text-xs text-[var(--sarema-gold-soft)] mb-2">
          Possible raga-grammar conflict — {conflicts.join(", ")} don't appear in this raga's aroh/avroh. This is
          just a note for your judgment; composition sometimes deliberately stretches grammar.
        </p>
      )}
      {similar.length > 0 && (
        <p className="text-xs text-[var(--sarema-ivory-dim)] mb-2">
          Leans on this raga's reference material — {similar
            .slice(0, 2)
            .map((m) => `${m.runLength} notes in a row match its ${m.label}`)
            .join("; ")}. Only a comparison against this app's own reference phrases for the raga, not a
          plagiarism or copyright check — plenty of real compositions echo the pakad closely on purpose.
        </p>
      )}
      <button onClick={onOpenInTaalPlayer} className="text-xs rounded border border-[var(--sarema-border)] px-2 py-1 text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]">
        Check rhythmic fit & play in taal player ↑
      </button>
    </div>
  );
}

export default function BandishMaker() {
  const [ragas, setRagas] = useState<RagaLibraryEntry[]>([]);
  const [taals, setTaals] = useState<TaalDef[]>([]);
  const [ragaName, setRagaName] = useState("");
  const [taalName, setTaalName] = useState("");
  const [bpm, setBpm] = useState(60);
  const [note, setNote] = useState("C");
  const [octave, setOctave] = useState(3);
  const [rendering, setRendering] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [sthayiNotation, setSthayiNotation] = useState("");
  const [sthayiLyrics, setSthayiLyrics] = useState("");
  const [antaraNotation, setAntaraNotation] = useState("");
  const [antaraLyrics, setAntaraLyrics] = useState("");
  const [allowedShorts, setAllowedShorts] = useState<Set<string>>(new Set());
  const [corpus, setCorpus] = useState<CorpusPhrase[]>([]);
  const [saved, setSaved] = useState<SavedBandish[]>(() => loadBandishes());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tagsInput, setTagsInput] = useState("");
  const [saveStatus, setSaveStatus] = useState<{ kind: "ok" | "error"; message: string } | null>(null);
  const [libraryQuery, setLibraryQuery] = useState("");
  const [historyOpenFor, setHistoryOpenFor] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    getRagaLibrary()
      .then((list) => {
        setRagas(list);
        setRagaName(list[0]?.name ?? "");
      })
      .catch((e) => setLoadError(e instanceof Error ? e.message : "Couldn't load ragas or taals."));
    getTaals()
      .then((list) => {
        setTaals(list);
        const teentaal = list.find((t) => t.name === "Teentaal");
        setTaalName((teentaal ?? list[0])?.name ?? "");
      })
      .catch((e) => setLoadError(e instanceof Error ? e.message : "Couldn't load ragas or taals."));
  }, []);

  useEffect(() => {
    if (!ragaName) return;
    Promise.all([getRagaLibraryPhrase(ragaName, "aroh"), getRagaLibraryPhrase(ragaName, "avroh")]).then(([aroh, avroh]) => {
      setAllowedShorts(new Set([...aroh.notes.map((n) => n.short), ...avroh.notes.map((n) => n.short)]));
    });
    Promise.all(
      (["aroh", "avroh", "pakad", "taan"] as const).map((type) =>
        getRagaLibraryPhrase(ragaName, type)
          .then((p): CorpusPhrase => ({ label: type, shorts: p.notes.map((n) => n.short) }))
          .catch((): CorpusPhrase => ({ label: type, shorts: [] }))
      )
    ).then(setCorpus);
  }, [ragaName]);

  const sthayiConflicts = useMemo(() => findGrammarConflicts(parseSargamPhrase(sthayiNotation).items, allowedShorts), [sthayiNotation, allowedShorts]);
  const antaraConflicts = useMemo(() => findGrammarConflicts(parseSargamPhrase(antaraNotation).items, allowedShorts), [antaraNotation, allowedShorts]);
  const sthayiSimilar = useMemo(() => findSimilarPhrases(parseSargamPhrase(sthayiNotation).items, corpus), [sthayiNotation, corpus]);
  const antaraSimilar = useMemo(() => findSimilarPhrases(parseSargamPhrase(antaraNotation).items, corpus), [antaraNotation, corpus]);

  const handleSave = () => {
    if (!name.trim()) {
      setSaveStatus({ kind: "error", message: "Name this bandish before saving." });
      return;
    }
    const now = Date.now();
    const entry: SavedBandish = {
      id: selectedId ?? crypto.randomUUID(),
      name: name.trim(),
      tags: tagsInput
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
      raga: ragaName,
      taal: taalName,
      bpm,
      sthayiNotation,
      sthayiLyrics,
      antaraNotation,
      antaraLyrics,
      createdAt: now,
      updatedAt: now,
    };
    try {
      setSaved(saveBandish(entry));
      setSelectedId(entry.id);
      setSaveStatus({ kind: "ok", message: "Saved." });
    } catch (err) {
      setSaveStatus({ kind: "error", message: err instanceof SaveError ? err.message : "Couldn't save." });
    }
  };

  const restoreVersion = (id: string, version: BandishVersion) => {
    try {
      setSaved(restoreBandishVersion(id, version));
      setHistoryOpenFor(null);
      const restored = loadBandishes().find((b) => b.id === id);
      if (restored) loadSaved(restored);
      setSaveStatus({ kind: "ok", message: "Restored that version." });
    } catch (err) {
      setSaveStatus({ kind: "error", message: err instanceof SaveError ? err.message : "Couldn't restore that version." });
    }
  };

  const loadSaved = (b: SavedBandish) => {
    setSelectedId(b.id);
    setName(b.name);
    setTagsInput((b.tags ?? []).join(", "));
    setRagaName(b.raga);
    setTaalName(b.taal);
    setBpm(b.bpm);
    setSthayiNotation(b.sthayiNotation);
    setSthayiLyrics(b.sthayiLyrics);
    setAntaraNotation(b.antaraNotation);
    setAntaraLyrics(b.antaraLyrics);
  };

  const newBandish = () => {
    setSelectedId(null);
    setName("");
    setTagsInput("");
    setSthayiNotation("");
    setSthayiLyrics("");
    setAntaraNotation("");
    setAntaraLyrics("");
    setSaveStatus(null);
  };

  const exportNotationImage = () => {
    const blob = renderNotationImage({
      title: name,
      raga: ragaName,
      taal: taalName,
      sthayiNotation,
      sthayiLyrics,
      antaraNotation,
      antaraLyrics,
    });
    if (blob) downloadBlob(blob, `${(name || "bandish").replace(/\s+/g, "_")}_notation.png`);
  };

  const exportHarmoniumAudio = async () => {
    setRenderError(null);
    setRendering(true);
    try {
      const tonicHz = noteNameToHz(note, octave);
      const blob = await renderHarmoniumWav(
        [{ notes: parseSargamPhrase(sthayiNotation).items }, { notes: parseSargamPhrase(antaraNotation).items }],
        tonicHz,
        bpm
      );
      downloadBlob(blob, `${(name || "bandish").replace(/\s+/g, "_")}.wav`);
    } catch (e) {
      setRenderError(e instanceof Error ? e.message : "Couldn't render audio.");
    } finally {
      setRendering(false);
    }
  };

  const exportBandish = () => {
    const payload = { name, raga: ragaName, taal: taalName, bpm, sthayiNotation, sthayiLyrics, antaraNotation, antaraLyrics };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(name || "bandish").replace(/\s+/g, "_")}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-3xl mx-auto px-6 py-8 space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-[var(--sarema-ivory)]">Bandish Maker</h1>
        <p className="text-sm text-[var(--sarema-ivory-dim)] mt-1">
          Compose an original bandish from scratch — set a raga, taal, and laya, write a sthayi and antara in sargam
          with lyrics, get an advisory raga-grammar check and a similarity note against this raga's own reference
          phrases (neither is ever a hard block or a plagiarism verdict — just a prompt for your own judgment), and
          open either section in the taal player above to check rhythmic fit and hear it on real instruments.
          Everything here is yours — save, duplicate, version, or export it as a file.
        </p>
      </div>

      {loadError && (
        <div className="rounded-lg border border-[var(--sarema-danger)]/50 bg-[var(--sarema-danger)]/10 p-4 text-sm text-[var(--sarema-danger)]">
          {loadError}
        </div>
      )}

      <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-4">
        <p className="text-xs uppercase tracking-wide text-[var(--sarema-ivory-dim)]/80 font-medium mb-2.5">Setup</p>
        <div className="flex flex-wrap items-end gap-3 mb-4 pb-4 border-b border-[var(--sarema-border)]">
          <div>
            <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Raga</label>
            <select value={ragaName} onChange={(e) => setRagaName(e.target.value)} className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1.5 text-sm text-[var(--sarema-ivory)]">
              {ragas.map((r) => (
                <option key={r.name} value={r.name}>{r.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Taal</label>
            <select value={taalName} onChange={(e) => setTaalName(e.target.value)} className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1.5 text-sm text-[var(--sarema-ivory)]">
              {taals.map((t) => (
                <option key={t.name} value={t.name}>{t.name} ({t.matras})</option>
              ))}
            </select>
          </div>
          <div className="min-w-[10rem]">
            <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Laya — {bpm} matras/min</label>
            <input type="range" min={30} max={160} value={bpm} onChange={(e) => setBpm(parseInt(e.target.value, 10))} className="w-full" />
          </div>
          <div>
            <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Your Sa (for audio export)</label>
            <div className="flex gap-1">
              <select value={note} onChange={(e) => setNote(e.target.value)} className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1.5 text-sm text-[var(--sarema-ivory)]">
                {NOTE_NAMES.map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
              <select value={octave} onChange={(e) => setOctave(parseInt(e.target.value, 10))} className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1.5 text-sm text-[var(--sarema-ivory)]">
                {[2, 3, 4].map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <p className="text-xs uppercase tracking-wide text-[var(--sarema-ivory-dim)]/80 font-medium mb-2.5">Compose</p>
        <Section
          title="Sthayi"
          notation={sthayiNotation}
          setNotation={setSthayiNotation}
          lyrics={sthayiLyrics}
          setLyrics={setSthayiLyrics}
          conflicts={sthayiConflicts}
          similar={sthayiSimilar}
          ragaName={ragaName}
          onOpenInTaalPlayer={() => setPendingPhrase(sthayiNotation, `${name || "Bandish"} — sthayi`)}
        />
        <Section
          title="Antara"
          notation={antaraNotation}
          setNotation={setAntaraNotation}
          lyrics={antaraLyrics}
          setLyrics={setAntaraLyrics}
          conflicts={antaraConflicts}
          similar={antaraSimilar}
          ragaName={ragaName}
          onOpenInTaalPlayer={() => setPendingPhrase(antaraNotation, `${name || "Bandish"} — antara`)}
        />

        <p className="text-xs uppercase tracking-wide text-[var(--sarema-ivory-dim)]/80 font-medium pt-3 mb-2.5 border-t border-[var(--sarema-border)]">
          Save &amp; export
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Name this bandish"
            className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1.5 text-sm text-[var(--sarema-ivory)]"
          />
          <input
            value={tagsInput}
            onChange={(e) => setTagsInput(e.target.value)}
            placeholder="Tags (comma-separated)"
            className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1.5 text-sm text-[var(--sarema-ivory)]"
          />
          <button onClick={handleSave} className="flex items-center gap-1 rounded bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] px-3 py-1.5 text-sm font-medium">
            <Save size={14} /> {selectedId ? "Save version" : "Save"}
          </button>
          <button onClick={newBandish} className="rounded border border-[var(--sarema-border)] px-3 py-1.5 text-sm text-[var(--sarema-ivory)] hover:bg-[var(--sarema-border)]">
            New
          </button>
          <span className="w-px h-5 bg-[var(--sarema-border)] mx-0.5" aria-hidden="true" />
          <button onClick={exportBandish} className="flex items-center gap-1 rounded border border-[var(--sarema-border)] px-3 py-1.5 text-sm text-[var(--sarema-ivory)] hover:bg-[var(--sarema-border)]">
            <Download size={14} /> Export JSON
          </button>
          <button onClick={exportNotationImage} className="flex items-center gap-1 rounded border border-[var(--sarema-border)] px-3 py-1.5 text-sm text-[var(--sarema-ivory)] hover:bg-[var(--sarema-border)]">
            <FileImage size={14} /> Export notation (PNG)
          </button>
          <button
            onClick={exportHarmoniumAudio}
            disabled={rendering}
            className="flex items-center gap-1 rounded border border-[var(--sarema-border)] px-3 py-1.5 text-sm text-[var(--sarema-ivory)] hover:bg-[var(--sarema-border)] disabled:opacity-50"
          >
            <Volume2 size={14} /> {rendering ? "Rendering…" : "Render audio (harmonium, .wav)"}
          </button>
        </div>
        {renderError && <p className="text-xs text-[var(--sarema-danger)] mt-2">{renderError}</p>}
        {saveStatus && (
          <p className={`text-xs mt-2 ${saveStatus.kind === "ok" ? "text-[var(--sarema-gold-soft)]" : "text-[var(--sarema-danger)]"}`}>
            {saveStatus.kind === "ok" ? "✓ " : "⚠ "}
            {saveStatus.message}
          </p>
        )}
        <p className="text-xs text-[var(--sarema-ivory-dim)]/70 mt-2">
          The audio render is simplified: harmonium only, one steady beat per note, no tabla and no taal-fitting
          — not a studio mix. For the real taal-synced sound with tabla, use "Check rhythmic fit" above instead.
        </p>
      </div>

      {saved.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium text-[var(--sarema-ivory)]">
              Your bandishes <span className="text-[var(--sarema-ivory-dim)] font-normal">({saved.length})</span>
            </h3>
          </div>
          <div className="relative max-w-xs">
            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--sarema-ivory-dim)]" />
            <input
              value={libraryQuery}
              onChange={(e) => setLibraryQuery(e.target.value)}
              placeholder="Search your bandishes by name, raga, or tag…"
              className="w-full rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] pl-8 pr-2 py-1.5 text-sm text-[var(--sarema-ivory)]"
            />
          </div>
          {(() => {
            const filtered = saved.filter((b) => {
              const q = libraryQuery.trim().toLowerCase();
              if (!q) return true;
              return (
                b.name.toLowerCase().includes(q) ||
                b.raga.toLowerCase().includes(q) ||
                (b.tags ?? []).some((t) => t.toLowerCase().includes(q))
              );
            });
            if (filtered.length === 0) {
              return (
                <p className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] px-4 py-3 text-sm text-[var(--sarema-ivory-dim)]">
                  No bandishes match "{libraryQuery}".
                </p>
              );
            }
            return (
          <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] divide-y divide-[var(--sarema-border)]">
            {filtered
              .map((b) => (
                <div key={b.id} className="px-4 py-2.5 text-sm text-[var(--sarema-ivory)]">
                  <div className="flex items-center gap-2">
                    <button onClick={() => loadSaved(b)} className="flex-1 text-left hover:text-[var(--sarema-gold)]">
                      {b.name} <span className="text-xs text-[var(--sarema-ivory-dim)]">({b.raga}, {b.taal})</span>
                      {(b.tags ?? []).length > 0 && (
                        <span className="text-xs text-[var(--sarema-gold-soft)]"> · {b.tags!.join(", ")}</span>
                      )}
                    </button>
                    {(b.history ?? []).length > 0 && (
                      <button
                        onClick={() => setHistoryOpenFor(historyOpenFor === b.id ? null : b.id)}
                        title="Version history"
                        className="text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]"
                      >
                        <History size={14} />
                      </button>
                    )}
                    <button onClick={() => setSaved(duplicateBandish(b.id))} title="Duplicate" className="text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]">
                      <Copy size={14} />
                    </button>
                    <button
                      onClick={() => {
                        setSaved(deleteBandish(b.id));
                        if (selectedId === b.id) newBandish();
                      }}
                      title="Delete"
                      className="text-[var(--sarema-ivory-dim)] hover:text-red-400"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                  {historyOpenFor === b.id && (
                    <div className="mt-2 ml-2 pl-3 border-l border-[var(--sarema-border)] space-y-1">
                      <p className="text-[11px] text-[var(--sarema-ivory-dim)]/70">Earlier drafts — restoring saves the current state as a version too.</p>
                      {(b.history ?? [])
                        .slice()
                        .reverse()
                        .map((v, i) => (
                          <button
                            key={i}
                            onClick={() => restoreVersion(b.id, v)}
                            className="block text-xs text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-gold)]"
                          >
                            Restore version from {new Date(v.savedAt).toLocaleString()}
                          </button>
                        ))}
                    </div>
                  )}
                </div>
              ))}
          </div>
            );
          })()}
        </div>
      )}
    </div>
  );
}
