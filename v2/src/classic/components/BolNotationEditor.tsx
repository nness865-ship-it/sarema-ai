import { useEffect, useMemo, useRef, useState } from "react";
import { Copy, Drum, Pause, Play, Save, Trash2 } from "lucide-react";
import { getTaals } from "../services/api";
import { getAudioContext } from "../utils/riyazAudio";
import { createClarityChain } from "../utils/ambience";
import { loadSample } from "../utils/sampleBank";
import { REAL_BOL_FILES, realBolsFor, playBol, BOL_LABELS, type BolName, type RealBolName } from "../utils/tablaBols";
import { parseBolPhrase, type BolPhraseItem } from "../utils/bolPhrase";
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
import { loadCompositions, saveComposition, deleteComposition, duplicateComposition, type SavedComposition } from "../utils/bolCompositionLibrary";
import type { TaalDef } from "../types/analysis";
import CycleTimeline from "./CycleTimeline";

const PLACEHOLDER = "Dha Dhin Dhin Dha, Dha Dhin Dhin Dha, Dha Tin Tin Ta, Ta Dhin Dhin Dha";
const MIN_AVARTANS = 1;
const MAX_AVARTANS = 8;

const MODES: { value: RhythmMode; label: string; hint: string }[] = [
  { value: "automatic", label: "Automatic", hint: "The engine proposes an even, grid-aligned spread — review it below before playing." },
  { value: "uniform", label: "Uniform", hint: "Every stroke gets equal real time, ignoring the matra grid — strokes may land off the beat." },
  { value: "manual", label: "Manual", hint: "Click a stroke, then click the matra you want it in, to place every stroke yourself." },
  { value: "custom", label: "Custom", hint: "Apply a saved shape, or save the current arrangement as a reusable template." },
];

function bolLabel(item: BolPhraseItem): string {
  if (!item.short) return "—";
  const label = BOL_LABELS[item.short as BolName] ?? item.short;
  return item.tiedExtra > 0 ? label + "~".repeat(item.tiedExtra) : label;
}

export default function BolNotationEditor() {
  const [taals, setTaals] = useState<TaalDef[]>([]);
  const [taalName, setTaalName] = useState("");
  const [avartans, setAvartans] = useState(1);
  const [phrase, setPhrase] = useState("");
  const [mode, setMode] = useState<RhythmMode>("automatic");

  const [unmatched, setUnmatched] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<FitResult | null>(null);
  const [items, setItems] = useState<BolPhraseItem[] | null>(null);

  const [selected, setSelected] = useState<{ matra: number; item: number } | null>(null);
  const [templates, setTemplates] = useState<CustomTemplate[]>(() => loadTemplates());
  const [templateName, setTemplateName] = useState("");
  const [selectedTemplate, setSelectedTemplate] = useState("");

  const [name, setName] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [selectedCompositionId, setSelectedCompositionId] = useState<string | null>(null);
  const [compositions, setCompositions] = useState<SavedComposition[]>(() => loadCompositions());

  const [bpm, setBpm] = useState(80);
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

  const taal = useMemo(() => taals.find((t) => t.name === taalName) ?? null, [taals, taalName]);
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
    const { items: parsed, unmatched: bad } = parseBolPhrase(phrase);
    setUnmatched(bad);
    if (parsed.length === 0) {
      setError("Nothing recognized — type a sequence of bols (Dha, Dhin, Ta, Tin, Ge, Ka, ...).");
      return;
    }
    setItems(parsed);

    if (activeMode === "custom") {
      const template = templatesForTaal.find((t) => t.name === selectedTemplate);
      if (!template) {
        setError("Pick a saved shape to apply, or switch to Automatic/Uniform/Manual and save one from there.");
        return;
      }
      setResult(fitCustom(parsed, taal, avartans, template));
      return;
    }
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

  const handleSaveComposition = () => {
    if (!name.trim() || !phrase.trim()) return;
    const now = Date.now();
    const entry: SavedComposition = {
      id: selectedCompositionId ?? crypto.randomUUID(),
      name: name.trim(),
      tags: tagsInput.split(",").map((t) => t.trim()).filter(Boolean),
      text: phrase,
      createdAt: now,
      updatedAt: now,
    };
    setCompositions(saveComposition(entry));
    setSelectedCompositionId(entry.id);
  };

  const handleLoadComposition = (c: SavedComposition) => {
    setSelectedCompositionId(c.id);
    setName(c.name);
    setTagsInput(c.tags.join(", "));
    setPhrase(c.text);
  };

  const handleDuplicateComposition = (id: string) => setCompositions(duplicateComposition(id));

  const handleDeleteComposition = (id: string) => {
    setCompositions(deleteComposition(id));
    if (selectedCompositionId === id) setSelectedCompositionId(null);
  };

  const play = async () => {
    if (!result || !taal) return;
    stop();
    const ctx = getAudioContext();
    const outputGain = ctx.createGain();
    outputGain.gain.value = 0.9;
    outputGain.connect(ctx.destination);
    const clarity = createClarityChain(ctx, outputGain, 4);
    const master = ctx.createGain();
    master.gain.value = 1;
    master.connect(clarity.input);

    const bolsNeeded = Array.from(new Set(result.notes.map((n) => n.item.short).filter((s): s is string => !!s))) as BolName[];
    const realNeeded = Array.from(new Set(bolsNeeded.flatMap((b) => realBolsFor(b))));
    const buffers: Partial<Record<RealBolName, AudioBuffer>> = Object.fromEntries(
      await Promise.all(realNeeded.map(async (r) => [r, await loadSample(ctx, REAL_BOL_FILES[r])] as const))
    );

    const secondsPerTick = matraSeconds / TICKS_PER_MATRA;
    setPlaying(true);
    const startTime = ctx.currentTime + 0.15;

    result.notes.forEach((placed) => {
      if (!placed.item.short) return;
      const onsetTime = startTime + placed.tickStart * secondsPerTick;
      playBol(ctx, master, buffers, placed.item.short as BolName, onsetTime, 1, 0.9);
    });

    result.matras.forEach((_, mi) => {
      const onsetTime = startTime + mi * TICKS_PER_MATRA * secondsPerTick;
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
        <Drum size={15} className="text-[var(--sarema-gold)]" /> Bol Notation Editor
      </h3>
      <p className="text-xs text-[var(--sarema-ivory-dim)]/70 mb-4">
        Type a tabla composition — a kayda, rela, or tukda — as a sequence of bols (Dha, Dhin, Ta, Tin, Ge, Ka, Tete,
        Tirakita, ...). Same grammar as the sargam editor: "," or "-" for a rest, "~" to hold a stroke. Pick a taal
        and rhythm mode to fit it to the cycle, then hear it played back on real tabla samples — this is the same
        rhythm engine used for swara phrases, just a different vocabulary.
      </p>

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
            <button onClick={() => handleDeleteTemplate(selectedTemplate)} className="text-xs text-[var(--sarema-danger)] hover:underline px-1 py-1.5">
              Delete
            </button>
          )}
          {templatesForTaal.length === 0 && (
            <p className="text-[11px] text-[var(--sarema-ivory-dim)]/70">
              No shapes saved for {taal?.name ?? "this taal"} yet — fit a sequence in Automatic/Uniform/Manual, then save it below.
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
            <button onClick={() => setAvartans((v) => Math.max(MIN_AVARTANS, v - 1))} className="w-6 h-6 rounded text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-gold)]">
              −
            </button>
            <span className="w-6 text-center text-sm text-[var(--sarema-ivory)] tabular-nums">{avartans}</span>
            <button onClick={() => setAvartans((v) => Math.min(MAX_AVARTANS, v + 1))} className="w-6 h-6 rounded text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-gold)]">
              +
            </button>
          </div>
        </div>
        <button
          onClick={() => fit()}
          disabled={!phrase.trim() || !taal}
          className="flex items-center gap-2 rounded-full bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] px-4 py-2 text-sm font-medium hover:bg-[var(--sarema-gold-soft)] disabled:opacity-50"
        >
          <Drum size={14} /> Fit to Taal
        </button>
      </div>

      {error && <p className="text-[11px] text-[var(--sarema-danger)] mb-3">{error}</p>}
      {unmatched.length > 0 && <p className="text-[11px] text-[var(--sarema-danger)] mb-3">Couldn't recognize: {unmatched.join(", ")}.</p>}
      {result?.warnings.map((w, i) => (
        <p key={i} className="text-[11px] text-[var(--sarema-gold-soft)]/90 mb-2">
          {w}
        </p>
      ))}

      {result && taal && (
        <div className="space-y-4">
          {mode === "manual" && (
            <p className="text-[11px] text-[var(--sarema-ivory-dim)]/70">
              {selected ? "Now click the matra you want that stroke moved into." : "Click a stroke, then click its destination matra."}
            </p>
          )}
          <CycleTimeline
            taal={taal}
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
                    className={`text-[11px] font-semibold font-mono text-[var(--sarema-ivory)] rounded px-0.5 ${
                      isSelected ? "bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)]" : ""
                    }`}
                  >
                    {bolLabel(it)}
                  </button>
                ) : (
                  <span key={ii} className="text-[11px] font-semibold font-mono text-[var(--sarema-ivory)]">
                    {bolLabel(it)}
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
                  placeholder="e.g. my-kayda-shape"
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
            <div className="min-w-[10rem]">
              <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Tempo — {bpm} matras/min</label>
              <input type="range" min={30} max={200} step={1} value={bpm} onChange={(e) => setBpm(parseInt(e.target.value, 10))} className="w-full accent-[var(--sarema-gold)]" />
            </div>
            <button
              onClick={() => (playing ? stop() : play())}
              className="flex items-center gap-2 rounded-full bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] px-4 py-2 text-sm font-medium hover:bg-[var(--sarema-gold-soft)]"
            >
              {playing ? <Pause size={14} /> : <Play size={14} />} {playing ? "Stop" : "Play"}
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-end gap-2 mt-4 p-2.5 rounded border border-[var(--sarema-border)] bg-[var(--sarema-bg)]/30">
        <div>
          <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Name</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Teentaal kayda #1"
            className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1.5 text-sm text-[var(--sarema-ivory)]"
          />
        </div>
        <div>
          <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Tags (comma-separated)</label>
          <input
            value={tagsInput}
            onChange={(e) => setTagsInput(e.target.value)}
            placeholder="e.g. kayda, teentaal"
            className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1.5 text-sm text-[var(--sarema-ivory)]"
          />
        </div>
        <button
          onClick={handleSaveComposition}
          disabled={!name.trim() || !phrase.trim()}
          className="flex items-center gap-2 rounded-full bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] px-4 py-2 text-sm font-medium hover:bg-[var(--sarema-gold-soft)] disabled:opacity-50"
        >
          <Save size={14} /> {selectedCompositionId ? "Update" : "Save"}
        </button>
      </div>

      {compositions.length > 0 && (
        <div className="space-y-1.5 mt-3">
          <p className="text-xs text-[var(--sarema-ivory-dim)]">Saved compositions</p>
          {compositions.map((c) => (
            <div
              key={c.id}
              className={`flex items-center justify-between gap-2 rounded border px-2.5 py-1.5 ${
                selectedCompositionId === c.id ? "border-[var(--sarema-gold)]" : "border-[var(--sarema-border)]"
              }`}
            >
              <button onClick={() => handleLoadComposition(c)} className="flex-1 text-left">
                <span className="text-sm text-[var(--sarema-ivory)]">{c.name}</span>
                {c.tags.length > 0 && <span className="text-[11px] text-[var(--sarema-ivory-dim)]/70 ml-2">{c.tags.join(", ")}</span>}
              </button>
              <button onClick={() => handleDuplicateComposition(c.id)} title="Duplicate" className="p-1 text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-gold)]">
                <Copy size={13} />
              </button>
              <button onClick={() => handleDeleteComposition(c.id)} title="Delete" className="p-1 text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-danger)]">
                <Trash2 size={13} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
