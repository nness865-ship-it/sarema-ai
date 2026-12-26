import { useEffect, useMemo, useRef, useState } from "react";
import { ClipboardPaste, Drum, Eraser, Pause, Play, Plus, Save, Sparkles, Trash2 } from "lucide-react";
import { parseBolText } from "../utils/parseBolText";
import { buildTaalFromDescription } from "../services/api";
import { clearPendingChatTaal, getPendingChatTaal } from "../utils/pendingChatTaal";
import { getAudioContext } from "../utils/riyazAudio";
import { createClarityChain } from "../utils/ambience";
import { loadSample, semitoneRatio } from "../utils/sampleBank";
import {
  BOL_LABELS,
  BOL_NAMES,
  BOL_STROKES,
  REAL_BOL_FILES,
  isCompositeBol,
  realBolsFor,
  playBol,
  type BolName,
  type RealBolName,
} from "../utils/tablaBols";
import {
  loadCustomTaals,
  saveCustomTaals,
  makeEmptyMatras,
  resizeMatras,
  setMatraDensity,
  MAX_DENSITY,
  type CustomTaal,
  type SlotRole,
  type TaalMatra,
} from "../utils/customTaals";

const MIN_MATRAS = 2;
const MAX_MATRAS = 128;
const MIN_BPM = 30;
const MAX_BPM = 480;
const BASE_BPM = 80;
const SPEED_PRESETS = [0.5, 1, 2, 3, 4, 8];
const ROLE_ORDER: SlotRole[] = ["none", "taali", "khali"];

function nextRole(role: SlotRole): SlotRole {
  const idx = ROLE_ORDER.indexOf(role);
  return ROLE_ORDER[(idx + 1) % ROLE_ORDER.length];
}

function roleStyles(role: SlotRole, isSam: boolean): string {
  if (isSam) return "border-[var(--sarema-gold)] text-[var(--sarema-gold)]";
  if (role === "taali") return "border-[var(--sarema-ivory-dim)] text-[var(--sarema-ivory)]";
  if (role === "khali") return "border-[var(--sarema-danger)]/60 text-[var(--sarema-danger)]";
  return "border-[var(--sarema-border)] text-[var(--sarema-ivory-dim)]";
}

function roleBadge(role: SlotRole, isSam: boolean): string {
  if (isSam) return "X";
  if (role === "taali") return "2";
  if (role === "khali") return "0";
  return "·";
}

type Tool = BolName | "erase" | null;

export default function CustomTaalBuilder() {
  const [matras, setMatras] = useState<TaalMatra[]>(() => makeEmptyMatras(8));
  const [taalName, setTaalName] = useState("My Taal");
  const [tool, setTool] = useState<Tool>("dha");
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);

  const [saved, setSaved] = useState<CustomTaal[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const [bpm, setBpm] = useState(80);
  const [pitchSemitones, setPitchSemitones] = useState(0);
  const [volume, setVolume] = useState(1.4);
  const [playing, setPlaying] = useState(false);
  const [currentMatra, setCurrentMatra] = useState(-1);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [pasteResult, setPasteResult] = useState<{ count: number; unmatched: string[] } | null>(null);

  const [aiOpen, setAiOpen] = useState(false);
  const [aiDescription, setAiDescription] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResultCount, setAiResultCount] = useState<number | null>(null);

  const [pendingTaalBeats, setPendingTaalBeats] = useState<number | null>(null);

  const schedulerRef = useRef<number | null>(null);
  const nextTimeRef = useRef(0);
  const matraIndexRef = useRef(0);
  const bpmRef = useRef(bpm);
  bpmRef.current = bpm;
  const pitchRef = useRef(pitchSemitones);
  pitchRef.current = pitchSemitones;
  const matrasRef = useRef(matras);
  matrasRef.current = matras;
  const outputGainRef = useRef<GainNode | null>(null);

  useEffect(() => {
    if (outputGainRef.current) outputGainRef.current.gain.value = volume;
  }, [volume]);

  useEffect(() => {
    setSaved(loadCustomTaals());
    const pending = getPendingChatTaal();
    if (pending) setPendingTaalBeats(pending.matras.length);
  }, []);

  const loadPendingChatTaal = () => {
    const pending = getPendingChatTaal();
    if (!pending) return;
    stop();
    setActiveId(null);
    setTaalName("From Guru chat");
    setMatras(pending.matras.map((m) => ({ role: m.role, strokes: m.bols.map((b) => ({ bol: b as BolName | null })) })));
    clearPendingChatTaal();
    setPendingTaalBeats(null);
  };

  const dismissPendingChatTaal = () => {
    clearPendingChatTaal();
    setPendingTaalBeats(null);
  };

  const matraCount = matras.length;

  // Functional update, keyed off the PREVIOUS array rather than a captured
  // count value — rapid clicks on +/- would otherwise each read the same
  // stale count from the render they were attached to and all resize to the
  // same target, instead of incrementing each time.
  const adjustMatraCount = (delta: number) => {
    setMatras((prev) => {
      const clamped = Math.max(MIN_MATRAS, Math.min(MAX_MATRAS, prev.length + delta));
      return resizeMatras(prev, clamped);
    });
  };

  const fillFromPastedText = () => {
    const { groups, unmatched } = parseBolText(pasteText);
    if (groups.length === 0) {
      setPasteResult({ count: 0, unmatched });
      return;
    }
    const clamped = groups.slice(0, MAX_MATRAS);
    stop();
    setActiveId(null);
    setMatras(clamped.map((group, i) => ({ role: i === 0 ? "sam" : "none", strokes: group.map((bol) => ({ bol })) })));
    setPasteResult({ count: clamped.length, unmatched });
  };

  const fillFromAIDescription = async () => {
    if (!aiDescription.trim()) return;
    setAiLoading(true);
    setAiError(null);
    setAiResultCount(null);
    try {
      const built = await buildTaalFromDescription(aiDescription);
      if (built.length === 0) {
        setAiError("The guru didn't produce any matras — try rephrasing with more detail.");
        return;
      }
      const clamped = built.slice(0, MAX_MATRAS);
      stop();
      setActiveId(null);
      setMatras(
        clamped.map((m) => ({
          role: m.role,
          strokes: m.bols.map((b) => ({ bol: b as BolName | null })),
        }))
      );
      setAiResultCount(clamped.length);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Couldn't reach the local model.");
    } finally {
      setAiLoading(false);
    }
  };

  const applyToolToStroke = (matraIndex: number, strokeIndex: number) => {
    if (tool === null) return;
    setMatras((prev) =>
      prev.map((m, i) =>
        i !== matraIndex
          ? m
          : { ...m, strokes: m.strokes.map((s, si) => (si === strokeIndex ? { bol: tool === "erase" ? null : tool } : s)) }
      )
    );
  };

  const cycleRole = (matraIndex: number) => {
    if (matraIndex === 0) return; // sam is always matra 1, not user-togglable
    setMatras((prev) => prev.map((m, i) => (i === matraIndex ? { ...m, role: nextRole(m.role) } : m)));
  };

  const cycleDensity = (matraIndex: number, e: React.MouseEvent) => {
    e.stopPropagation();
    setMatras((prev) =>
      prev.map((m, i) => (i === matraIndex ? setMatraDensity(m, m.strokes.length >= MAX_DENSITY ? 1 : m.strokes.length + 1) : m))
    );
  };

  const handleDropOnStroke = (matraIndex: number, strokeIndex: number, e: React.DragEvent) => {
    e.preventDefault();
    setDragOverKey(null);
    const data = e.dataTransfer.getData("text/plain");
    if (!data) return;
    setMatras((prev) =>
      prev.map((m, i) =>
        i !== matraIndex
          ? m
          : { ...m, strokes: m.strokes.map((s, si) => (si === strokeIndex ? { bol: data === "erase" ? null : (data as BolName) } : s)) }
      )
    );
  };

  const newTaal = () => {
    stop();
    setActiveId(null);
    setConfirmingDelete(false);
    setTaalName("My Taal");
    setMatras(makeEmptyMatras(8));
  };

  const saveTaal = () => {
    const id = activeId ?? `t_${Date.now()}`;
    const entry: CustomTaal = { id, name: taalName.trim() || "Untitled", matras };
    const next = saved.some((t) => t.id === id) ? saved.map((t) => (t.id === id ? entry : t)) : [...saved, entry];
    setSaved(next);
    saveCustomTaals(next);
    setActiveId(id);
  };

  const loadTaal = (id: string) => {
    const found = saved.find((t) => t.id === id);
    if (!found) return;
    stop();
    setActiveId(found.id);
    setConfirmingDelete(false);
    setTaalName(found.name);
    setMatras(found.matras);
  };

  const deleteTaal = () => {
    if (!activeId) return;
    const next = saved.filter((t) => t.id !== activeId);
    setSaved(next);
    saveCustomTaals(next);
    setActiveId(null);
    setConfirmingDelete(false);
  };

  const stop = () => {
    setPlaying(false);
    setCurrentMatra(-1);
    if (schedulerRef.current) {
      window.clearInterval(schedulerRef.current);
      schedulerRef.current = null;
    }
    outputGainRef.current = null;
  };

  const start = async () => {
    setLoadError(null);
    const ctx = getAudioContext();
    const outputGain = ctx.createGain();
    outputGain.gain.value = volume;
    outputGain.connect(ctx.destination);
    outputGainRef.current = outputGain;

    const clarity = createClarityChain(ctx, outputGain, 4);
    const master = ctx.createGain();
    master.gain.value = 1;
    master.connect(clarity.input);

    // Preload every real stroke needed by the bols actually used in the
    // pattern (a composite bol needs several).
    const usedBols = Array.from(
      new Set(matrasRef.current.flatMap((m) => m.strokes.map((s) => s.bol)).filter(Boolean))
    ) as BolName[];
    const realNeeded = Array.from(new Set(usedBols.flatMap((b) => realBolsFor(b))));
    const buffers: Partial<Record<RealBolName, AudioBuffer>> = {};
    try {
      for (const real of realNeeded) {
        buffers[real] = await loadSample(ctx, REAL_BOL_FILES[real]);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Couldn't load one of the tabla samples.");
      outputGainRef.current = null;
      return;
    }

    matraIndexRef.current = 0;
    nextTimeRef.current = ctx.currentTime + 0.1;
    setPlaying(true);

    const scheduleAhead = 0.4;
    schedulerRef.current = window.setInterval(() => {
      const currentMatras = matrasRef.current;
      const matraSeconds = 60 / bpmRef.current;
      while (nextTimeRef.current < ctx.currentTime + scheduleAhead) {
        const idx = matraIndexRef.current % currentMatras.length;
        const matra = currentMatras[idx];
        const gain = idx === 0 ? 1.0 : matra.role === "taali" ? 0.85 : matra.role === "khali" ? 0.55 : 0.75;
        const strokeSeconds = matraSeconds / matra.strokes.length;
        matra.strokes.forEach((stroke, si) => {
          if (stroke.bol) {
            playBol(ctx, master, buffers, stroke.bol, nextTimeRef.current + si * strokeSeconds, semitoneRatio(pitchRef.current), gain);
          }
        });
        const delay = Math.max(0, nextTimeRef.current - ctx.currentTime) * 1000;
        setTimeout(() => setCurrentMatra(idx), delay);
        matraIndexRef.current += 1;
        nextTimeRef.current += matraSeconds;
      }
    }, 50);
  };

  useEffect(() => stop, []);

  const filledCount = useMemo(() => matras.filter((m) => m.strokes.some((s) => s.bol)).length, [matras]);
  const basicBols = useMemo(() => BOL_NAMES.filter((b) => !isCompositeBol(b)), []);
  const compositeBols = useMemo(() => BOL_NAMES.filter((b) => isCompositeBol(b)), []);

  return (
    <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-5">
      <h3 className="flex items-center gap-2 text-sm font-medium text-[var(--sarema-ivory)] mb-1">
        <Drum size={15} className="text-[var(--sarema-gold)]" /> Build Your Own Taal
      </h3>
      <p className="text-xs text-[var(--sarema-ivory-dim)]/70 mb-4">
        Pick a bol below, then click (or drag) it onto a beat — same real tabla strokes as the metronome. Click a
        beat's small role badge to mark it taali (2) or khali (0); matra 1 is always sam (X). Click the number badge
        on the right to pack more than one stroke into that beat (laykari/tuplets).
      </p>

      {pendingTaalBeats !== null && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-[var(--sarema-gold)]/40 bg-[var(--sarema-gold)]/10 px-4 py-2.5">
          <p className="text-xs text-[var(--sarema-gold)]">
            The Guru built a {pendingTaalBeats}-beat taal from your chat — load it here?
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={loadPendingChatTaal}
              className="text-xs px-3 py-1 rounded-full bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] font-medium hover:bg-[var(--sarema-gold-soft)]"
            >
              Load
            </button>
            <button
              onClick={dismissPendingChatTaal}
              className="text-xs px-3 py-1 rounded-full border border-[var(--sarema-border)] text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Name + beat count + saved-taal management */}
      <div className="flex flex-wrap items-end gap-3 mb-4">
        <div>
          <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Name</label>
          <input
            type="text"
            value={taalName}
            onChange={(e) => setTaalName(e.target.value)}
            className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1.5 text-sm text-[var(--sarema-ivory)] w-32"
          />
        </div>
        <div>
          <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Beats</label>
          <div className="flex items-center gap-1 rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-1 py-1">
            <button
              onClick={() => adjustMatraCount(-1)}
              className="w-6 h-6 rounded text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-gold)]"
            >
              −
            </button>
            <span className="w-8 text-center text-sm text-[var(--sarema-ivory)] tabular-nums">{matraCount}</span>
            <button
              onClick={() => adjustMatraCount(1)}
              className="w-6 h-6 rounded text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-gold)]"
            >
              +
            </button>
          </div>
        </div>
        <div>
          <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Saved taals</label>
          <select
            value={activeId ?? ""}
            onChange={(e) => (e.target.value ? loadTaal(e.target.value) : newTaal())}
            className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1.5 text-sm text-[var(--sarema-ivory)]"
          >
            <option value="">— unsaved —</option>
            {saved.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
        <button
          onClick={newTaal}
          title="Start a new blank taal"
          className="flex items-center gap-1 text-xs px-2.5 py-1.5 rounded border border-[var(--sarema-border)] text-[var(--sarema-ivory-dim)] hover:border-[var(--sarema-gold)] hover:text-[var(--sarema-gold)]"
        >
          <Plus size={13} /> New
        </button>
        <button
          onClick={saveTaal}
          title="Save this taal"
          className="flex items-center gap-1 text-xs px-2.5 py-1.5 rounded border border-[var(--sarema-gold)]/50 bg-[var(--sarema-gold)]/10 text-[var(--sarema-gold)] hover:bg-[var(--sarema-gold)]/20"
        >
          <Save size={13} /> Save
        </button>
        {activeId && !confirmingDelete && (
          <button
            onClick={() => setConfirmingDelete(true)}
            title="Delete this saved taal"
            className="flex items-center gap-1 text-xs px-2.5 py-1.5 rounded border border-[var(--sarema-danger)]/40 text-[var(--sarema-danger)] hover:bg-[var(--sarema-danger)]/10"
          >
            <Trash2 size={13} /> Delete
          </button>
        )}
        {activeId && confirmingDelete && (
          <span className="flex items-center gap-1.5 text-xs text-[var(--sarema-danger)]">
            Delete this taal?
            <button
              onClick={deleteTaal}
              className="rounded border border-[var(--sarema-danger)]/50 bg-[var(--sarema-danger)]/10 px-2 py-1 font-medium hover:bg-[var(--sarema-danger)]/20"
            >
              Yes, delete
            </button>
            <button
              onClick={() => setConfirmingDelete(false)}
              className="rounded border border-[var(--sarema-border)] px-2 py-1 text-[var(--sarema-ivory-dim)]"
            >
              Cancel
            </button>
          </span>
        )}
        <button
          onClick={() => {
            setPasteOpen((v) => !v);
            setAiOpen(false);
          }}
          title="Paste a whole taal/kaida as text and fill all the beats at once"
          className={`flex items-center gap-1 text-xs px-2.5 py-1.5 rounded border transition-colors ${
            pasteOpen
              ? "border-[var(--sarema-gold)] bg-[var(--sarema-gold)]/10 text-[var(--sarema-gold)]"
              : "border-[var(--sarema-border)] text-[var(--sarema-ivory-dim)] hover:border-[var(--sarema-gold)] hover:text-[var(--sarema-gold)]"
          }`}
        >
          <ClipboardPaste size={13} /> Paste bols
        </button>
        <button
          onClick={() => {
            setAiOpen((v) => !v);
            setPasteOpen(false);
          }}
          title="Describe the taal/kaida in your own words and let the local Guru build it"
          className={`flex items-center gap-1 text-xs px-2.5 py-1.5 rounded border transition-colors ${
            aiOpen
              ? "border-[var(--sarema-gold)] bg-[var(--sarema-gold)]/10 text-[var(--sarema-gold)]"
              : "border-[var(--sarema-border)] text-[var(--sarema-ivory-dim)] hover:border-[var(--sarema-gold)] hover:text-[var(--sarema-gold)]"
          }`}
        >
          <Sparkles size={13} /> Describe to Guru
        </button>
      </div>

      {pasteOpen && (
        <div className="mb-4 p-3 rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-bg)]/40">
          <p className="text-[11px] text-[var(--sarema-ivory-dim)]/70 mb-2">
            Paste bols run together per beat (e.g. "DhaGe TiTa KaTa") — each run becomes one beat, with as many
            strokes as it has bols. Separate beats with spaces or "|". Use "-" or "—" for a rest. This replaces the
            current beats.
          </p>
          <textarea
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder={"DhaGe TiTa KaTa GaDi GaNa | DhaTi DhaGe NaDha Tirakita"}
            rows={4}
            className="w-full rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2.5 py-2 text-sm text-[var(--sarema-ivory)] font-mono"
          />
          <div className="flex items-center gap-3 mt-2">
            <button
              onClick={fillFromPastedText}
              disabled={!pasteText.trim()}
              className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] font-medium hover:bg-[var(--sarema-gold-soft)] disabled:opacity-50"
            >
              <ClipboardPaste size={12} /> Fill beats
            </button>
            {pasteResult && (
              <p className="text-[11px] text-[var(--sarema-ivory-dim)]">
                {pasteResult.count > 0 ? `Filled ${pasteResult.count} beats.` : "Nothing recognized."}
                {pasteResult.unmatched.length > 0 && (
                  <span className="text-[var(--sarema-danger)]"> Couldn't recognize: {pasteResult.unmatched.join(", ")}.</span>
                )}
              </p>
            )}
          </div>
        </div>
      )}

      {aiOpen && (
        <div className="mb-4 p-3 rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-bg)]/40">
          <p className="text-[11px] text-[var(--sarema-ivory-dim)]/70 mb-2">
            Describe the taal or kaida in your own words — name the taal, how many avartans, and how many strokes
            per beat if it varies — and the local Guru model will build the beat structure, including stuffing extra
            strokes into a beat when you describe a kaida's increasing density. This runs a local model and can take
            a while; it's best-effort, so check the result and fix anything off by hand.
          </p>
          <textarea
            value={aiDescription}
            onChange={(e) => setAiDescription(e.target.value)}
            placeholder={
              "Teentaal kaida, 4 avartans of 16 matras. Avartan 1: 1 bol per matra, Dha Ge Ti Ta Ka Ta Ga Di Ga Na Dha Ti Dha Ge Na Dha. Avartan 2: the same bols but 2 per matra..."
            }
            rows={4}
            className="w-full rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2.5 py-2 text-sm text-[var(--sarema-ivory)]"
          />
          <div className="flex items-center gap-3 mt-2">
            <button
              onClick={fillFromAIDescription}
              disabled={!aiDescription.trim() || aiLoading}
              className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] font-medium hover:bg-[var(--sarema-gold-soft)] disabled:opacity-50"
            >
              <Sparkles size={12} /> {aiLoading ? "Thinking…" : "Build with Guru"}
            </button>
            {aiResultCount !== null && <p className="text-[11px] text-[var(--sarema-ivory-dim)]">Filled {aiResultCount} beats.</p>}
            {aiError && <p className="text-[11px] text-[var(--sarema-danger)]">{aiError}</p>}
          </div>
        </div>
      )}

      {/* Bol palette */}
      <div className="mb-1.5">
        <p className="text-[10px] uppercase tracking-wide text-[var(--sarema-ivory-dim)]/60 mb-1">Strokes</p>
        <div className="flex flex-wrap gap-1.5">
          {basicBols.map((bol) => (
            <button
              key={bol}
              draggable
              onDragStart={(e) => e.dataTransfer.setData("text/plain", bol)}
              onClick={() => setTool(bol)}
              className={`px-3 py-1.5 rounded-lg border text-sm font-medium cursor-grab active:cursor-grabbing transition-colors ${
                tool === bol
                  ? "border-[var(--sarema-gold)] bg-[var(--sarema-gold)]/15 text-[var(--sarema-gold)]"
                  : "border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] text-[var(--sarema-ivory)] hover:border-[var(--sarema-gold)]/50"
              }`}
            >
              {BOL_LABELS[bol]}
            </button>
          ))}
          <button
            draggable
            onDragStart={(e) => e.dataTransfer.setData("text/plain", "erase")}
            onClick={() => setTool("erase")}
            title="Eraser — click or drag onto a beat to clear it"
            className={`flex items-center gap-1 px-3 py-1.5 rounded-lg border text-sm font-medium cursor-grab active:cursor-grabbing transition-colors ${
              tool === "erase"
                ? "border-[var(--sarema-danger)] bg-[var(--sarema-danger)]/15 text-[var(--sarema-danger)]"
                : "border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] text-[var(--sarema-ivory-dim)] hover:border-[var(--sarema-danger)]/50"
            }`}
          >
            <Eraser size={13} /> Erase
          </button>
        </div>
      </div>
      <div className="mb-4">
        <p className="text-[10px] uppercase tracking-wide text-[var(--sarema-ivory-dim)]/60 mb-1">
          Compound bols — built from the strokes above, played as one combined stroke
        </p>
        <div className="flex flex-wrap gap-1.5">
          {compositeBols.map((bol) => (
            <button
              key={bol}
              draggable
              onDragStart={(e) => e.dataTransfer.setData("text/plain", bol)}
              onClick={() => setTool(bol)}
              title={BOL_STROKES[bol].map((s) => BOL_LABELS[s.real]).join("+")}
              className={`px-3 py-1.5 rounded-lg border text-sm font-medium cursor-grab active:cursor-grabbing transition-colors ${
                tool === bol
                  ? "border-[var(--sarema-gold)] bg-[var(--sarema-gold)]/15 text-[var(--sarema-gold)]"
                  : "border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] text-[var(--sarema-ivory)] hover:border-[var(--sarema-gold)]/50"
              }`}
            >
              {BOL_LABELS[bol]}
            </button>
          ))}
        </div>
      </div>

      {/* Matra grid */}
      <div className="flex flex-wrap gap-1.5 mb-5 p-3 rounded-lg bg-[var(--sarema-bg)]/40 border border-[var(--sarema-border)]">
        {matras.map((matra, mi) => {
          const isSam = mi === 0;
          const isCurrent = playing && currentMatra === mi;
          const density = matra.strokes.length;
          return (
            <div
              key={mi}
              title={`Matra ${mi + 1} — ${density} stroke${density === 1 ? "" : "s"}`}
              className={`relative flex flex-col items-center justify-center rounded-lg border-2 select-none transition-all p-1 ${roleStyles(
                matra.role,
                isSam
              )} ${isCurrent ? "bg-[var(--sarema-gold)]/20 border-[var(--sarema-gold)] scale-105" : "bg-[var(--sarema-surface-2)]"}`}
              style={{ minWidth: density > 1 ? "3.5rem" : "3.5rem", minHeight: "4rem" }}
            >
              <button
                onClick={() => cycleRole(mi)}
                disabled={isSam}
                className={`absolute -top-1.5 -left-1.5 w-4 h-4 rounded-full text-[9px] font-bold flex items-center justify-center border z-10 ${
                  isCurrent
                    ? "bg-[#15130f] text-[var(--sarema-gold)] border-[var(--sarema-gold)]"
                    : "bg-[var(--sarema-surface)] border-[var(--sarema-border)] text-[var(--sarema-ivory-dim)]"
                } ${isSam ? "cursor-default" : "cursor-pointer hover:border-[var(--sarema-gold)]"}`}
              >
                {roleBadge(matra.role, isSam)}
              </button>
              <button
                onClick={(e) => cycleDensity(mi, e)}
                title="Click to change how many strokes share this beat"
                className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full text-[9px] font-bold flex items-center justify-center border z-10 bg-[var(--sarema-surface)] border-[var(--sarema-border)] text-[var(--sarema-ivory-dim)] hover:border-[var(--sarema-gold)] cursor-pointer"
              >
                {density}
              </button>
              <span className="text-[10px] opacity-70 tabular-nums mb-0.5">{mi + 1}</span>
              <div className="flex flex-wrap items-center justify-center gap-0.5 max-w-[4.5rem]">
                {matra.strokes.map((stroke, si) => {
                  const key = `${mi}-${si}`;
                  return (
                    <div
                      key={si}
                      onClick={() => applyToolToStroke(mi, si)}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragOverKey(key);
                      }}
                      onDragLeave={() => setDragOverKey((cur) => (cur === key ? null : cur))}
                      onDrop={(e) => handleDropOnStroke(mi, si, e)}
                      className={`cursor-pointer rounded px-1 ${density === 1 ? "text-xs font-semibold py-1" : "text-[9px] py-0.5"} ${
                        dragOverKey === key ? "ring-1 ring-[var(--sarema-gold)]" : ""
                      } ${stroke.bol ? "text-[var(--sarema-ivory)]" : "text-[var(--sarema-ivory-dim)]/50"} hover:bg-[var(--sarema-gold)]/10`}
                    >
                      {stroke.bol ? BOL_LABELS[stroke.bol] : "—"}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Playback controls */}
      <div className="grid grid-cols-3 gap-4 mb-3">
        <div>
          <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Tempo — {bpm} BPM</label>
          <input
            type="range"
            min={MIN_BPM}
            max={MAX_BPM}
            step={1}
            value={bpm}
            onChange={(e) => setBpm(parseInt(e.target.value, 10))}
            className="w-full accent-[var(--sarema-gold)]"
          />
        </div>
        <div>
          <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">
            Pitch — {pitchSemitones > 0 ? `+${pitchSemitones}` : pitchSemitones} st
          </label>
          <input
            type="range"
            min={-12}
            max={12}
            step={1}
            value={pitchSemitones}
            onChange={(e) => setPitchSemitones(parseInt(e.target.value, 10))}
            className="w-full accent-[var(--sarema-gold)]"
          />
        </div>
        <div>
          <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Volume</label>
          <input
            type="range"
            min={0}
            max={2}
            step={0.05}
            value={volume}
            onChange={(e) => setVolume(parseFloat(e.target.value))}
            className="w-full accent-[var(--sarema-gold)]"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 mb-5">
        <span className="text-xs text-[var(--sarema-ivory-dim)] mr-1">Speed</span>
        {SPEED_PRESETS.map((mult) => {
          const presetBpm = Math.max(MIN_BPM, Math.min(MAX_BPM, Math.round(BASE_BPM * mult)));
          const isActive = bpm === presetBpm;
          return (
            <button
              key={mult}
              onClick={() => setBpm(presetBpm)}
              className={`px-2.5 py-1 rounded-full border text-xs font-medium transition-colors ${
                isActive
                  ? "border-[var(--sarema-gold)] bg-[var(--sarema-gold)]/15 text-[var(--sarema-gold)]"
                  : "border-[var(--sarema-border)] text-[var(--sarema-ivory-dim)] hover:border-[var(--sarema-gold)]/50"
              }`}
            >
              {mult}x
            </button>
          );
        })}
      </div>

      <button
        disabled={filledCount === 0}
        onClick={() => (playing ? stop() : start())}
        className="flex items-center gap-2 rounded-full bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] px-5 py-2 text-sm font-medium hover:bg-[var(--sarema-gold-soft)] disabled:opacity-50"
      >
        {playing ? <Pause size={16} /> : <Play size={16} />} {playing ? "Stop" : "Play"}
      </button>
      {filledCount === 0 && <p className="text-[11px] text-[var(--sarema-ivory-dim)]/60 mt-2">Place at least one bol to play.</p>}
      {loadError && <p className="text-[11px] text-[var(--sarema-danger)] mt-2">{loadError}</p>}
    </div>
  );
}
