import { useEffect, useMemo, useRef, useState } from "react";
import { useSession } from "@/core/session";
import type { NoteName } from "@/core/music/swar";
import { Copy, Pencil, Play, Redo2, Save, Trash2, Undo2 } from "lucide-react";
import { getAudioContext } from "../utils/riyazAudio";
import { createAmbientChain } from "../utils/ambience";
import { loadSample } from "../utils/sampleBank";
import { playHarmoniumNote, resolveHarmoniumSample } from "../utils/harmonium";
import { NOTE_NAMES, noteNameToHz } from "../utils/pitch";
import { SWAR_SHORT_MAP } from "../utils/swarShorts";
import { parseSargamPhrase, type PhraseItem } from "../utils/sargamPhrase";
import { serializePhrase, transposeNotes, shiftOctave } from "../utils/phraseOps";
import { loadPhrases, savePhrase, deletePhrase, duplicatePhrase, type SavedPhrase } from "../utils/phraseLibrary";
import { clearPendingPhrase, getPendingPhrase } from "../utils/pendingPhrase";

const PLACEHOLDER = "S R G M P D N S., N D P M G R S";
const HISTORY_DEBOUNCE_MS = 600;

function noteLabel(item: PhraseItem): string {
  if (!item.short) return "—";
  const def = SWAR_SHORT_MAP[item.short];
  const letter = def?.letter ?? "?";
  const base = item.octave > 0 ? letter + ".".repeat(item.octave) : item.octave < 0 ? ".".repeat(-item.octave) + letter : letter;
  return item.tiedExtra > 0 ? base + "~".repeat(item.tiedExtra) : base;
}

export default function PhraseEditor() {
  const [text, setText] = useState("");
  const [history, setHistory] = useState<{ entries: string[]; index: number }>({ entries: [""], index: 0 });
  const historyTimerRef = useRef<number | null>(null);

  const [name, setName] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [createdAt, setCreatedAt] = useState<number | null>(null);
  const [phrases, setPhrases] = useState<SavedPhrase[]>(() => loadPhrases());
  const [pendingName, setPendingName] = useState<string | null>(null);

  // The app-wide Sa: changing it here changes it everywhere.
  const sessionSa = useSession((st) => st.sa);
  const note: string = sessionSa.note;
  const octave = sessionSa.octave;
  const setNote = (n: string) => useSession.getState().setSa({ note: n as NoteName, cents: 0 });
  const setOctave = (o: number) => useSession.getState().setSa({ octave: o });
  const [bpm, setBpm] = useState(60);
  const [playing, setPlaying] = useState(false);
  const [playingIndex, setPlayingIndex] = useState(-1);
  const playTimeoutsRef = useRef<number[]>([]);

  const { items, unmatched } = useMemo(() => parseSargamPhrase(text), [text]);
  const tonicHz = noteNameToHz(note, octave);

  useEffect(() => {
    return () => {
      if (historyTimerRef.current) window.clearTimeout(historyTimerRef.current);
      playTimeoutsRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  useEffect(() => {
    const pending = getPendingPhrase();
    if (pending) setPendingName(pending.name ?? "a generated phrase");
  }, []);

  const loadPendingPhrase = () => {
    const pending = getPendingPhrase();
    if (!pending) return;
    stop();
    setSelectedId(null);
    setCreatedAt(null);
    setName(pending.name ?? "");
    setTagsInput("");
    resetEditor(pending.text);
    clearPendingPhrase();
    setPendingName(null);
  };

  const dismissPendingPhrase = () => {
    clearPendingPhrase();
    setPendingName(null);
  };

  const pushHistory = (value: string) => {
    setHistory((h) => {
      if (h.entries[h.index] === value) return h;
      const truncated = h.entries.slice(0, h.index + 1);
      const entries = [...truncated, value];
      return { entries, index: entries.length - 1 };
    });
  };

  const handleTextChange = (value: string) => {
    setText(value);
    if (historyTimerRef.current) window.clearTimeout(historyTimerRef.current);
    historyTimerRef.current = window.setTimeout(() => pushHistory(value), HISTORY_DEBOUNCE_MS);
  };

  const applyStructuralEdit = (next: string) => {
    if (historyTimerRef.current) window.clearTimeout(historyTimerRef.current);
    setText(next);
    pushHistory(next);
  };

  const undo = () => {
    if (history.index === 0) return;
    const index = history.index - 1;
    setText(history.entries[index]);
    setHistory({ entries: history.entries, index });
  };

  const redo = () => {
    if (history.index >= history.entries.length - 1) return;
    const index = history.index + 1;
    setText(history.entries[index]);
    setHistory({ entries: history.entries, index });
  };

  const resetEditor = (initialText: string) => {
    setText(initialText);
    setHistory({ entries: [initialText], index: 0 });
  };

  const stop = () => {
    setPlaying(false);
    setPlayingIndex(-1);
    playTimeoutsRef.current.forEach((id) => window.clearTimeout(id));
    playTimeoutsRef.current = [];
  };

  const auditionNote = async (item: PhraseItem) => {
    if (!item.short) return;
    const def = SWAR_SHORT_MAP[item.short];
    if (!def) return;
    const ctx = getAudioContext();
    const outputGain = ctx.createGain();
    outputGain.gain.value = 0.9;
    outputGain.connect(ctx.destination);
    const tone = createAmbientChain(ctx, outputGain, {
      bassBoostDb: 8,
      bassBoostFrequency: 180,
      airBoostDb: -1,
      reverbMix: 0.1,
      reverbDecaySeconds: 0.8,
    });
    const freq = tonicHz * Math.pow(2, (def.semitone + item.octave * 12) / 12);
    const resolved = resolveHarmoniumSample(freq);
    const buffer = await loadSample(ctx, resolved.file);
    playHarmoniumNote(ctx, tone.input, buffer, ctx.currentTime + 0.03, resolved.rate, 0.7, 0.6);
  };

  const playPhrase = async () => {
    if (items.length === 0) return;
    stop();
    const ctx = getAudioContext();
    const outputGain = ctx.createGain();
    outputGain.gain.value = 0.9;
    outputGain.connect(ctx.destination);
    const tone = createAmbientChain(ctx, outputGain, {
      bassBoostDb: 8,
      bassBoostFrequency: 180,
      airBoostDb: -1,
      reverbMix: 0.12,
      reverbDecaySeconds: 1.2,
    });

    const beatSeconds = 60 / bpm;
    const resolved = items.map((item) => {
      if (!item.short) return null;
      const def = SWAR_SHORT_MAP[item.short];
      if (!def) return null;
      const freq = tonicHz * Math.pow(2, (def.semitone + item.octave * 12) / 12);
      return resolveHarmoniumSample(freq);
    });
    const uniqueFiles = Array.from(new Set(resolved.filter((r): r is NonNullable<typeof r> => !!r).map((r) => r.file)));
    const buffers = new Map(await Promise.all(uniqueFiles.map(async (f) => [f, await loadSample(ctx, f)] as const)));

    setPlaying(true);
    let t = ctx.currentTime + 0.15;
    items.forEach((item, i) => {
      const duration = (1 + item.tiedExtra) * beatSeconds;
      const r = resolved[i];
      if (r) {
        const buffer = buffers.get(r.file);
        if (buffer) playHarmoniumNote(ctx, tone.input, buffer, t, r.rate, duration * 0.95, 0.55);
      }
      const delayMs = Math.max(0, t - ctx.currentTime) * 1000;
      playTimeoutsRef.current.push(window.setTimeout(() => setPlayingIndex(i), delayMs));
      t += duration;
    });
    playTimeoutsRef.current.push(
      window.setTimeout(() => {
        setPlaying(false);
        setPlayingIndex(-1);
      }, Math.max(0, t - ctx.currentTime) * 1000)
    );
  };

  const handleTranspose = (semitones: number) => {
    if (items.length === 0) return;
    applyStructuralEdit(serializePhrase(transposeNotes(items, semitones)));
  };

  const handleOctaveShift = (delta: number) => {
    if (items.length === 0) return;
    applyStructuralEdit(serializePhrase(shiftOctave(items, delta)));
  };

  const handleNew = () => {
    stop();
    setSelectedId(null);
    setCreatedAt(null);
    setName("");
    setTagsInput("");
    resetEditor("");
  };

  const handleLoad = (phrase: SavedPhrase) => {
    stop();
    setSelectedId(phrase.id);
    setCreatedAt(phrase.createdAt);
    setName(phrase.name);
    setTagsInput(phrase.tags.join(", "));
    resetEditor(phrase.text);
  };

  const handleSave = () => {
    if (!name.trim() || items.length === 0) return;
    const now = Date.now();
    const entry: SavedPhrase = {
      id: selectedId ?? crypto.randomUUID(),
      name: name.trim(),
      tags: tagsInput
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
      text,
      createdAt: createdAt ?? now,
      updatedAt: now,
    };
    setPhrases(savePhrase(entry));
    setSelectedId(entry.id);
    setCreatedAt(entry.createdAt);
  };

  const handleDuplicate = (id: string) => {
    setPhrases(duplicatePhrase(id));
  };

  const handleDelete = (id: string) => {
    setPhrases(deletePhrase(id));
    if (selectedId === id) {
      setSelectedId(null);
      setCreatedAt(null);
    }
  };

  return (
    <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-5">
      <h3 className="flex items-center gap-2 text-sm font-medium text-[var(--sarema-ivory)] mb-1">
        <Pencil size={15} className="text-[var(--sarema-gold)]" /> Phrase editor
      </h3>
      <p className="text-sm text-[var(--sarema-ivory-dim)] mb-3">Type a phrase, hear it, transpose it and save it to reuse.</p>
      <details className="mb-4 text-xs text-[var(--sarema-ivory-dim)]/80">
        <summary className="cursor-pointer text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]">How to write sargam</summary>
        <p className="mt-2 leading-relaxed">Capitals for shuddh notes, lowercase for komal and tivra: S r R g G M m P d D n N. A dot before a note is mandra (.N), after it is taar (S.). A comma or dash is a rest; ~ holds the note.</p>
      </details>

      {pendingName && (
        <div className="flex items-center justify-between gap-3 mb-4 rounded border border-[var(--sarema-gold)]/50 bg-[var(--sarema-gold)]/10 px-3 py-2 text-xs text-[var(--sarema-gold-soft)]">
          <span>Open {pendingName} here? This replaces what's in the editor now.</span>
          <div className="flex items-center gap-2">
            <button onClick={loadPendingPhrase} className="rounded bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] px-2 py-1 font-medium">
              Open
            </button>
            <button onClick={dismissPendingPhrase} className="rounded border border-[var(--sarema-border)] px-2 py-1">
              Dismiss
            </button>
          </div>
        </div>
      )}

      <div className="flex items-center gap-1.5 mb-2">
        <button
          onClick={undo}
          disabled={history.index === 0}
          title="Undo"
          className="p-1.5 rounded border border-[var(--sarema-border)] text-[var(--sarema-ivory-dim)] hover:border-[var(--sarema-gold)]/50 disabled:opacity-40"
        >
          <Undo2 size={14} />
        </button>
        <button
          onClick={redo}
          disabled={history.index >= history.entries.length - 1}
          title="Redo"
          className="p-1.5 rounded border border-[var(--sarema-border)] text-[var(--sarema-ivory-dim)] hover:border-[var(--sarema-gold)]/50 disabled:opacity-40"
        >
          <Redo2 size={14} />
        </button>
      </div>

      <textarea
        value={text}
        onChange={(e) => handleTextChange(e.target.value)}
        placeholder={PLACEHOLDER}
        rows={2}
        className="w-full rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2.5 py-2 text-sm text-[var(--sarema-ivory)] font-mono mb-2"
      />

      {unmatched.length > 0 && (
        <p className="text-[11px] text-[var(--sarema-danger)] mb-2">Couldn't recognize: {unmatched.join(", ")}.</p>
      )}

      <p className="text-[11px] text-[var(--sarema-ivory-dim)]/70 mb-1">How this was understood — click a note to hear it:</p>
      <div className="flex flex-wrap gap-1 p-2.5 rounded-lg bg-[var(--sarema-bg)]/40 border border-[var(--sarema-border)] mb-3 min-h-[2.5rem]">
        {items.length === 0 && <span className="text-xs text-[var(--sarema-ivory-dim)]/50 italic">Nothing typed yet.</span>}
        {items.map((it, i) => (
          <button
            key={i}
            type="button"
            onClick={() => auditionNote(it)}
            disabled={!it.short}
            title={it.short ? `Hear ${noteLabel(it)}` : "Rest"}
            className={`text-xs font-semibold font-mono rounded px-1.5 py-0.5 border transition-colors ${
              playing && playingIndex === i
                ? "bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] border-[var(--sarema-gold)]"
                : "border-[var(--sarema-border)] text-[var(--sarema-ivory)] hover:border-[var(--sarema-gold)]/50"
            } ${!it.short ? "opacity-50 cursor-default" : "cursor-pointer"}`}
          >
            {noteLabel(it)}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-end gap-3 mb-3">
        <div>
          <span className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Transpose</span>
          <div className="flex items-center gap-1 rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-1 py-1">
            <button onClick={() => handleTranspose(-1)} className="w-6 h-6 rounded text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-gold)]">
              −
            </button>
            <span className="w-16 text-center text-xs text-[var(--sarema-ivory)]">semitone</span>
            <button onClick={() => handleTranspose(1)} className="w-6 h-6 rounded text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-gold)]">
              +
            </button>
          </div>
        </div>
        <div>
          <span className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Octave</span>
          <div className="flex items-center gap-1 rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-1 py-1">
            <button onClick={() => handleOctaveShift(-1)} className="w-6 h-6 rounded text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-gold)]">
              −
            </button>
            <span className="w-16 text-center text-xs text-[var(--sarema-ivory)]">shift</span>
            <button onClick={() => handleOctaveShift(1)} className="w-6 h-6 rounded text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-gold)]">
              +
            </button>
          </div>
        </div>
        <div>
          <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Your Sa</label>
          <select
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1.5 text-sm text-[var(--sarema-ivory)]"
          >
            {NOTE_NAMES.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Octave</label>
          <select
            value={octave}
            onChange={(e) => setOctave(parseInt(e.target.value, 10))}
            className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1.5 text-sm text-[var(--sarema-ivory)]"
          >
            {[1, 2, 3, 4, 5].map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        </div>
        <div className="min-w-[10rem]">
          <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Tempo — {bpm}/min</label>
          <input
            type="range"
            min={30}
            max={160}
            step={1}
            value={bpm}
            onChange={(e) => setBpm(parseInt(e.target.value, 10))}
            className="w-full accent-[var(--sarema-gold)]"
          />
        </div>
        <button
          onClick={() => (playing ? stop() : playPhrase())}
          disabled={items.length === 0}
          className="flex items-center gap-2 rounded-full bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] px-4 py-2 text-sm font-medium hover:bg-[var(--sarema-gold-soft)] disabled:opacity-50"
        >
          <Play size={14} /> {playing ? "Stop" : "Play phrase"}
        </button>
      </div>

      <div className="flex flex-wrap items-end gap-2 mb-4 p-2.5 rounded border border-[var(--sarema-border)] bg-[var(--sarema-bg)]/30">
        <div>
          <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Name</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Bhairav aroh"
            className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1.5 text-sm text-[var(--sarema-ivory)]"
          />
        </div>
        <div>
          <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Tags (comma-separated)</label>
          <input
            value={tagsInput}
            onChange={(e) => setTagsInput(e.target.value)}
            placeholder="e.g. bhairav, aroh, practice"
            className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1.5 text-sm text-[var(--sarema-ivory)]"
          />
        </div>
        <button
          onClick={handleSave}
          disabled={!name.trim() || items.length === 0}
          className="flex items-center gap-2 rounded-full bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] px-4 py-2 text-sm font-medium hover:bg-[var(--sarema-gold-soft)] disabled:opacity-50"
        >
          <Save size={14} /> {selectedId ? "Update" : "Save"}
        </button>
        <button
          onClick={handleNew}
          className="rounded-full border border-[var(--sarema-border)] px-3 py-2 text-xs text-[var(--sarema-ivory-dim)] hover:border-[var(--sarema-gold)]/50"
        >
          New phrase
        </button>
      </div>

      {phrases.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-xs text-[var(--sarema-ivory-dim)]">Saved phrases</p>
          {phrases.map((p) => (
            <div
              key={p.id}
              className={`flex items-center justify-between gap-2 rounded border px-2.5 py-1.5 ${
                selectedId === p.id ? "border-[var(--sarema-gold)]" : "border-[var(--sarema-border)]"
              }`}
            >
              <button onClick={() => handleLoad(p)} className="flex-1 text-left">
                <span className="text-sm text-[var(--sarema-ivory)]">{p.name}</span>
                {p.tags.length > 0 && <span className="text-[11px] text-[var(--sarema-ivory-dim)]/70 ml-2">{p.tags.join(", ")}</span>}
              </button>
              <button onClick={() => handleDuplicate(p.id)} title="Duplicate" className="p-1 text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-gold)]">
                <Copy size={13} />
              </button>
              <button onClick={() => handleDelete(p.id)} title="Delete" className="p-1 text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-danger)]">
                <Trash2 size={13} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
