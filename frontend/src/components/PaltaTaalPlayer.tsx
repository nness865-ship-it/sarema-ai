import { useEffect, useMemo, useRef, useState } from "react";
import { ListMusic, Pause, Play } from "lucide-react";
import { getTaals } from "../services/api";
import { getAudioContext } from "../utils/riyazAudio";
import { createAmbientChain, createClarityChain } from "../utils/ambience";
import { loadSample } from "../utils/sampleBank";
import { playHarmoniumNote, resolveHarmoniumSample } from "../utils/harmonium";
import { NOTE_NAMES, noteNameToHz } from "../utils/pitch";
import { SWAR_SHORT_MAP } from "../utils/swarShorts";
import { parseSargamPhrase, type PhraseItem } from "../utils/sargamPhrase";
import {
  TICKS_PER_MATRA,
  fitAutomatic,
  fitUniform,
  fitCustom,
  moveItem,
  matrasToFitResult,
  loadTemplates,
  saveTemplate,
  deleteTemplate,
  templateFromMatras,
  type FitResult,
  type RhythmMode,
  type CustomTemplate,
} from "../utils/rhythmEngine";
import { REAL_BOL_FILES, realBolsFor, playBol, type RealBolName } from "../utils/tablaBols";
import { bolForMatra, accentGain } from "../utils/tablaTheka";
import { loadPhrases, type SavedPhrase } from "../utils/phraseLibrary";
import { clearPendingPhrase, getPendingPhrase } from "../utils/pendingPhrase";
import type { TaalDef } from "../types/analysis";
import CycleTimeline from "./CycleTimeline";

const PLACEHOLDER = "G M P d P, G M r r S, d M r, G M P, M G r S";
const MIN_AVARTANS = 1;
const MAX_AVARTANS = 8;

const MODES: { value: RhythmMode; label: string; hint: string }[] = [
  { value: "automatic", label: "Automatic", hint: "The engine proposes an even, grid-aligned spread — review it below before playing." },
  { value: "uniform", label: "Uniform", hint: "Every note gets equal real time, ignoring the matra grid — notes may land off the beat." },
  { value: "manual", label: "Manual", hint: "Click a note, then click the matra you want it in, to place every note yourself." },
  { value: "custom", label: "Custom", hint: "Apply a saved shape, or save the current arrangement as a reusable template." },
];

function noteLabel(item: PhraseItem): string {
  if (!item.short) return "—";
  const def = SWAR_SHORT_MAP[item.short];
  const letter = def?.letter ?? "?";
  const base = item.octave > 0 ? letter + ".".repeat(item.octave) : item.octave < 0 ? ".".repeat(-item.octave) + letter : letter;
  return item.tiedExtra > 0 ? base + "~".repeat(item.tiedExtra) : base;
}

export default function PaltaTaalPlayer() {
  const [taals, setTaals] = useState<TaalDef[]>([]);
  const [taalName, setTaalName] = useState("");
  const [avartans, setAvartans] = useState(1);
  const [phrase, setPhrase] = useState("");
  const [savedPhrases] = useState<SavedPhrase[]>(() => loadPhrases());
  const [mode, setMode] = useState<RhythmMode>("automatic");
  const [pendingName, setPendingName] = useState<string | null>(null);

  const [unmatched, setUnmatched] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<FitResult | null>(null);
  const [items, setItems] = useState<PhraseItem[] | null>(null);

  const [selected, setSelected] = useState<{ matra: number; item: number } | null>(null);
  const [templates, setTemplates] = useState<CustomTemplate[]>(() => loadTemplates());
  const [templateName, setTemplateName] = useState("");
  const [selectedTemplate, setSelectedTemplate] = useState("");

  const [note, setNote] = useState("C");
  const [octave, setOctave] = useState(3);
  const [bpm, setBpm] = useState(60);
  const [tablaOn, setTablaOn] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [currentMatra, setCurrentMatra] = useState(-1);
  const playTimeoutsRef = useRef<number[]>([]);

  useEffect(() => {
    getTaals()
      .then((list) => {
        setTaals(list);
        const teentaal = list.find((t) => t.name === "Teentaal");
        setTaalName((teentaal ?? list[0])?.name ?? "");
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Couldn't load taals."));
  }, []);

  useEffect(() => {
    return () => {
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
    setPhrase(pending.text);
    clearPendingPhrase();
    setPendingName(null);
  };

  const dismissPendingPhrase = () => {
    clearPendingPhrase();
    setPendingName(null);
  };

  const taal = useMemo(() => taals.find((t) => t.name === taalName) ?? null, [taals, taalName]);
  const tonicHz = noteNameToHz(note, octave);
  const matraSeconds = useMemo(() => 60 / bpm, [bpm]);
  const templatesForTaal = useMemo(() => templates.filter((t) => t.taalName === taalName), [templates, taalName]);

  const stop = () => {
    setPlaying(false);
    setCurrentMatra(-1);
    playTimeoutsRef.current.forEach((id) => window.clearTimeout(id));
    playTimeoutsRef.current = [];
  };

  const fit = (overrideMode?: RhythmMode) => {
    stop();
    setError(null);
    setResult(null);
    setItems(null);
    setUnmatched([]);
    setSelected(null);
    const activeMode = overrideMode ?? mode;
    if (!taal) {
      setError("No taal selected.");
      return;
    }
    const { items: parsed, unmatched: bad } = parseSargamPhrase(phrase);
    setUnmatched(bad);
    if (parsed.length === 0) {
      setError("Nothing recognized — type a phrase using sargam (S r R g G M m P d D n N).");
      return;
    }
    setItems(parsed);

    if (activeMode === "custom") {
      const template = templatesForTaal.find((t) => t.name === selectedTemplate);
      if (!template) {
        setError("Pick a saved template to apply, or switch to Automatic/Uniform/Manual and save one from there.");
        return;
      }
      setResult(fitCustom(parsed, taal, avartans, template));
      return;
    }
    // Manual starts from the Automatic proposal — the learner then
    // overrides placements by clicking, rather than placing every note
    // from a blank grid.
    const base = activeMode === "uniform" ? fitUniform(parsed, taal, avartans) : fitAutomatic(parsed, taal, avartans);
    setResult(activeMode === "manual" ? { ...base, mode: "manual" } : base);
  };

  const handleModeChange = (next: RhythmMode) => {
    setMode(next);
    if (items && taal) fit(next);
  };

  const onMatraClick = (matraIndex: number) => {
    if (mode !== "manual" || !result || !taal) return;
    if (selected === null) return;
    if (selected.matra === matraIndex) {
      setSelected(null);
      return;
    }
    const nextMatras = moveItem(result.matras, selected.matra, selected.item, matraIndex);
    setResult(matrasToFitResult(nextMatras, taal.matras));
    setSelected(null);
  };

  const onItemClick = (matraIndex: number, itemIndex: number, e: React.MouseEvent) => {
    if (mode !== "manual") return;
    e.stopPropagation();
    if (selected && selected.matra === matraIndex && selected.item === itemIndex) {
      setSelected(null);
      return;
    }
    setSelected({ matra: matraIndex, item: itemIndex });
  };

  const handleSaveTemplate = () => {
    if (!result || !taal || !templateName.trim()) return;
    const template = templateFromMatras(templateName.trim(), taal.name, result.matras);
    setTemplates(saveTemplate(template));
    setSelectedTemplate(template.name);
    setTemplateName("");
  };

  const handleDeleteTemplate = (name: string) => {
    setTemplates(deleteTemplate(name));
    if (selectedTemplate === name) setSelectedTemplate("");
  };

  const play = async () => {
    if (!result || !taal) return;
    stop();
    const ctx = getAudioContext();
    const outputGain = ctx.createGain();
    outputGain.gain.value = 0.9;
    outputGain.connect(ctx.destination);

    const harmoniumTone = createAmbientChain(ctx, outputGain, {
      bassBoostDb: 8,
      bassBoostFrequency: 180,
      airBoostDb: -1,
      reverbMix: 0.12,
      reverbDecaySeconds: 1.2,
    });

    const resolvedNotes = result.notes.map((placed) => {
      const def = placed.item.short ? SWAR_SHORT_MAP[placed.item.short] : null;
      if (!def) return null;
      const freq = tonicHz * Math.pow(2, (def.semitone + placed.item.octave * 12) / 12);
      return resolveHarmoniumSample(freq);
    });
    const uniqueFiles = Array.from(new Set(resolvedNotes.filter((r): r is NonNullable<typeof r> => !!r).map((r) => r.file)));
    const harmoniumBuffers = new Map(await Promise.all(uniqueFiles.map(async (f) => [f, await loadSample(ctx, f)] as const)));

    // The taal's own bol for each matra (by position within the avartan),
    // played on real tabla samples alongside the harmonium — a palta
    // practiced against silence isn't the same as one practiced in taal.
    const tablaClarity = tablaOn ? createClarityChain(ctx, outputGain, 4) : null;
    const tablaMaster = ctx.createGain();
    tablaMaster.gain.value = 0.75;
    if (tablaClarity) tablaMaster.connect(tablaClarity.input);

    const bolPerMatra = result.matras.map((_, mi) => bolForMatra(taal, (mi % taal.matras) + 1));
    let tablaBuffers: Partial<Record<RealBolName, AudioBuffer>> = {};
    if (tablaOn) {
      const realNeeded = Array.from(new Set(bolPerMatra.flatMap((b) => realBolsFor(b))));
      tablaBuffers = Object.fromEntries(
        await Promise.all(realNeeded.map(async (r) => [r, await loadSample(ctx, REAL_BOL_FILES[r])] as const))
      );
    }

    const secondsPerTick = matraSeconds / TICKS_PER_MATRA;
    setPlaying(true);
    const startTime = ctx.currentTime + 0.15;

    result.notes.forEach((placed, ni) => {
      const resolved = resolvedNotes[ni];
      if (resolved) {
        const buffer = harmoniumBuffers.get(resolved.file);
        const onsetTime = startTime + placed.tickStart * secondsPerTick;
        const durationSeconds = Math.max(placed.tickDuration, 1) * secondsPerTick;
        if (buffer) playHarmoniumNote(ctx, harmoniumTone.input, buffer, onsetTime, resolved.rate, durationSeconds * 0.95, 0.55);
      }
    });

    result.matras.forEach((_, mi) => {
      const onsetTime = startTime + mi * TICKS_PER_MATRA * secondsPerTick;
      if (tablaOn) {
        const matraNumber = (mi % taal.matras) + 1;
        playBol(ctx, tablaMaster, tablaBuffers, bolPerMatra[mi], onsetTime, 1, accentGain(taal, matraNumber));
      }
      const delayMs = Math.max(0, onsetTime - ctx.currentTime) * 1000;
      playTimeoutsRef.current.push(window.setTimeout(() => setCurrentMatra(mi), delayMs));
    });

    const endTime = startTime + result.matras.length * TICKS_PER_MATRA * secondsPerTick;
    playTimeoutsRef.current.push(
      window.setTimeout(() => {
        setPlaying(false);
        setCurrentMatra(-1);
      }, Math.max(0, endTime - ctx.currentTime) * 1000)
    );
  };

  return (
    <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-5">
      <h3 className="flex items-center gap-2 text-sm font-medium text-[var(--sarema-ivory)] mb-1">
        <ListMusic size={15} className="text-[var(--sarema-gold)]" /> Fit a Phrase to a Taal
      </h3>
      <p className="text-xs text-[var(--sarema-ivory-dim)]/70 mb-4">
        Type a palta or alaap phrase in sargam — CAPS for shuddha notes, lowercase for the komal/tivra ("black key")
        ones: S r R g G M m P d D n N. A "." before a note drops it into mandra saptak, one octave below your Sa
        (".S" is one octave down); a "." after it lifts it into taar saptak, one octave up ("S." is one octave up).
        "," or "-" is a deliberate rest, and one or more "~" right after a note or rest holds it that many extra
        units. Pick a taal and a rhythm mode below, then it plays on a real harmonium together with the taal's own
        tabla theka, sam/taali/khali exactly where the taal says they are. No AI, no guessing: pure calculation from
        what you typed.
      </p>

      {pendingName && (
        <div className="flex items-center justify-between gap-3 mb-2 rounded border border-[var(--sarema-gold)]/50 bg-[var(--sarema-gold)]/10 px-3 py-2 text-xs text-[var(--sarema-gold-soft)]">
          <span>Open {pendingName} here? This replaces the phrase below.</span>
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

      {savedPhrases.length > 0 && (
        <div className="mb-2">
          <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Or load a phrase saved in the editor above</label>
          <select
            value=""
            onChange={(e) => {
              const found = savedPhrases.find((p) => p.id === e.target.value);
              if (found) setPhrase(found.text);
            }}
            className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1.5 text-sm text-[var(--sarema-ivory)]"
          >
            <option value="">Choose a saved phrase…</option>
            {savedPhrases.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <textarea
        value={phrase}
        onChange={(e) => setPhrase(e.target.value)}
        placeholder={PLACEHOLDER}
        rows={3}
        className="w-full rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2.5 py-2 text-sm text-[var(--sarema-ivory)] font-mono mb-3"
      />

      <div className="flex flex-wrap gap-1.5 mb-3">
        {MODES.map((m) => (
          <button
            key={m.value}
            onClick={() => handleModeChange(m.value)}
            className={`px-2.5 py-1 rounded-full border text-xs font-medium transition-colors ${
              mode === m.value
                ? "border-[var(--sarema-gold)] bg-[var(--sarema-gold)]/15 text-[var(--sarema-gold)]"
                : "border-[var(--sarema-border)] text-[var(--sarema-ivory-dim)] hover:border-[var(--sarema-gold)]/50"
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>
      <p className="text-[11px] text-[var(--sarema-ivory-dim)]/70 mb-3">{MODES.find((m) => m.value === mode)?.hint}</p>

      {mode === "custom" && (
        <div className="flex flex-wrap items-end gap-2 mb-3 p-2.5 rounded border border-[var(--sarema-border)] bg-[var(--sarema-bg)]/30">
          <div>
            <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Saved shape</label>
            <select
              value={selectedTemplate}
              onChange={(e) => setSelectedTemplate(e.target.value)}
              className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1.5 text-sm text-[var(--sarema-ivory)]"
            >
              <option value="">Choose…</option>
              {templatesForTaal.map((t) => (
                <option key={t.name} value={t.name}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          {selectedTemplate && (
            <button
              onClick={() => handleDeleteTemplate(selectedTemplate)}
              className="text-xs text-[var(--sarema-danger)] hover:underline px-1 py-1.5"
            >
              Delete
            </button>
          )}
          {templatesForTaal.length === 0 && (
            <p className="text-[11px] text-[var(--sarema-ivory-dim)]/70">
              No shapes saved for {taal?.name ?? "this taal"} yet — fit a phrase in Automatic/Uniform/Manual, then save it below.
            </p>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-end gap-3 mb-4">
        <div>
          <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Taal</label>
          <select
            value={taalName}
            onChange={(e) => setTaalName(e.target.value)}
            className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1.5 text-sm text-[var(--sarema-ivory)]"
          >
            {taals.map((t) => (
              <option key={t.name} value={t.name}>
                {t.name} ({t.matras} matras)
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Avartans</label>
          <div className="flex items-center gap-1 rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-1 py-1">
            <button
              onClick={() => setAvartans((v) => Math.max(MIN_AVARTANS, v - 1))}
              className="w-6 h-6 rounded text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-gold)]"
            >
              −
            </button>
            <span className="w-6 text-center text-sm text-[var(--sarema-ivory)] tabular-nums">{avartans}</span>
            <button
              onClick={() => setAvartans((v) => Math.min(MAX_AVARTANS, v + 1))}
              className="w-6 h-6 rounded text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-gold)]"
            >
              +
            </button>
          </div>
        </div>
        <button
          onClick={() => fit()}
          disabled={!phrase.trim() || !taal}
          className="flex items-center gap-2 rounded-full bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] px-4 py-2 text-sm font-medium hover:bg-[var(--sarema-gold-soft)] disabled:opacity-50"
        >
          <ListMusic size={14} /> Fit to Taal
        </button>
      </div>

      {error && <p className="text-[11px] text-[var(--sarema-danger)] mb-3">{error}</p>}
      {unmatched.length > 0 && (
        <p className="text-[11px] text-[var(--sarema-danger)] mb-3">Couldn't recognize: {unmatched.join(", ")}.</p>
      )}
      {result?.warnings.map((w, i) => (
        <p key={i} className="text-[11px] text-[var(--sarema-gold-soft)]/90 mb-2">
          {w}
        </p>
      ))}

      {result && (
        <div className="space-y-4">
          {mode === "manual" && (
            <p className="text-[11px] text-[var(--sarema-ivory-dim)]/70">
              {selected ? "Now click the matra you want that note moved into." : "Click a note, then click its destination matra."}
            </p>
          )}
          <CycleTimeline
            taal={taal!}
            totalMatras={result.matras.length}
            currentIndex={playing ? currentMatra : null}
            selectedIndex={mode === "manual" ? (selected?.matra ?? null) : null}
            onMatraClick={mode === "manual" ? onMatraClick : undefined}
            className="p-3 rounded-lg bg-[var(--sarema-bg)]/40 border border-[var(--sarema-border)]"
            renderContent={(mi) =>
              result.matras[mi].items.map((it, ii) => {
                const isSelected = mode === "manual" && selected?.matra === mi && selected?.item === ii;
                return mode === "manual" ? (
                  <button
                    key={ii}
                    type="button"
                    onClick={(e) => onItemClick(mi, ii, e)}
                    className={`text-xs font-semibold font-mono text-[var(--sarema-ivory)] rounded px-0.5 ${
                      isSelected ? "bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)]" : ""
                    }`}
                  >
                    {noteLabel(it)}
                  </button>
                ) : (
                  <span key={ii} className="text-xs font-semibold font-mono text-[var(--sarema-ivory)]">
                    {noteLabel(it)}
                  </span>
                );
              })
            }
          />

          {(mode === "manual" || mode === "custom") && (
            <div className="flex flex-wrap items-end gap-2">
              <div>
                <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Save this arrangement as</label>
                <input
                  value={templateName}
                  onChange={(e) => setTemplateName(e.target.value)}
                  placeholder="e.g. my-rupak-shape"
                  className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1.5 text-sm text-[var(--sarema-ivory)]"
                />
              </div>
              <button
                onClick={handleSaveTemplate}
                disabled={!templateName.trim()}
                className="rounded-full border border-[var(--sarema-border)] px-3 py-1.5 text-xs text-[var(--sarema-ivory-dim)] hover:border-[var(--sarema-gold)]/50 disabled:opacity-50"
              >
                Save as template
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-end gap-3">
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
                {[2, 3, 4].map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </div>
            <div className="min-w-[10rem]">
              <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Tempo — {bpm} matras/min</label>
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
            <label className="flex items-center gap-1.5 text-xs text-[var(--sarema-ivory-dim)]">
              <input type="checkbox" checked={tablaOn} onChange={(e) => setTablaOn(e.target.checked)} className="accent-[var(--sarema-gold)]" />
              Tabla
            </label>
            <button
              onClick={() => (playing ? stop() : play())}
              className="flex items-center gap-2 rounded-full bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] px-4 py-2 text-sm font-medium hover:bg-[var(--sarema-gold-soft)]"
            >
              {playing ? <Pause size={14} /> : <Play size={14} />} {playing ? "Stop" : "Play"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
