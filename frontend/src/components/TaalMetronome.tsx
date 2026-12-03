import { useEffect, useRef, useState } from "react";
import { BookmarkPlus, Drum, Pause, Play } from "lucide-react";
import type { TaalDef } from "../types/analysis";
import { getTaals } from "../services/api";
import { getAudioContext } from "../utils/riyazAudio";
import { createClarityChain } from "../utils/ambience";
import { loadSample, semitoneRatio } from "../utils/sampleBank";
import { REAL_BOL_FILES, realBolsFor, playBol, type BolName, type RealBolName } from "../utils/tablaBols";
import { FALLBACK_BOLS, accentGain, bolForMatra } from "../utils/tablaTheka";
import { addSrsItem, loadSrsItems } from "../utils/spacedRepetition";
import CycleTimeline from "./CycleTimeline";

const MIN_BPM = 30;
const MAX_BPM = 480;
const BASE_BPM = 80;
const SPEED_PRESETS = [0.5, 1, 2, 3, 4, 8];

export default function TaalMetronome() {
  const [taals, setTaals] = useState<TaalDef[]>([]);
  const [taalName, setTaalName] = useState<string>("");
  const [thekaQueued, setThekaQueued] = useState<Set<string>>(() => new Set(loadSrsItems().map((i) => i.id)));
  const [bpm, setBpm] = useState(80);
  const [pitchSemitones, setPitchSemitones] = useState(0);
  const [volume, setVolume] = useState(0.8);
  const [playing, setPlaying] = useState(false);
  const [currentMatra, setCurrentMatra] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);

  const schedulerRef = useRef<number | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);
  const nextClickTimeRef = useRef(0);
  const matraRef = useRef(1);
  const bpmRef = useRef(bpm);
  bpmRef.current = bpm;
  const pitchRef = useRef(pitchSemitones);
  pitchRef.current = pitchSemitones;

  useEffect(() => {
    if (masterGainRef.current) masterGainRef.current.gain.value = volume;
  }, [volume]);

  useEffect(() => {
    getTaals()
      .then((list) => {
        setTaals(list);
        if (list.length > 0) setTaalName(list[0].name);
      })
      .catch((e) => setLoadError(e instanceof Error ? e.message : "Couldn't load taals."));
  }, []);

  const taal = taals.find((t) => t.name === taalName) ?? null;
  const theka = taal?.bols ?? undefined;

  const stop = () => {
    setPlaying(false);
    setCurrentMatra(0);
    if (schedulerRef.current) {
      window.clearInterval(schedulerRef.current);
      schedulerRef.current = null;
    }
  };

  const start = async () => {
    if (!taal) return;
    const ctx = getAudioContext();

    // Volume sits AFTER the clarity/limiter chain, same reasoning as the
    // tanpura: a gain change applied before a limiter gets partly absorbed
    // by it instead of actually changing the output level.
    const outputGain = ctx.createGain();
    outputGain.gain.value = volume;
    outputGain.connect(ctx.destination);
    masterGainRef.current = outputGain;

    const clarity = createClarityChain(ctx, outputGain, 4);
    const master = ctx.createGain();
    master.gain.value = 1;
    master.connect(clarity.input);

    // Preload whichever real strokes this taal needs — a composite bol
    // (if one is ever used in a theka) needs more than one real sample.
    const bolKeys: BolName[] = theka ? Array.from(new Set(theka as BolName[])) : Object.values(FALLBACK_BOLS);
    const realNeeded = Array.from(new Set(bolKeys.flatMap((b) => realBolsFor(b))));
    const bolBuffers: Partial<Record<RealBolName, AudioBuffer>> = {};
    for (const real of realNeeded) {
      bolBuffers[real] = await loadSample(ctx, REAL_BOL_FILES[real]);
    }

    matraRef.current = 1;
    nextClickTimeRef.current = ctx.currentTime + 0.1;
    setPlaying(true);

    const scheduleAhead = 0.3;
    schedulerRef.current = window.setInterval(() => {
      const matraSeconds = 60 / bpmRef.current;
      while (nextClickTimeRef.current < ctx.currentTime + scheduleAhead) {
        const matra = matraRef.current;
        const key: BolName = bolForMatra(taal, matra);
        const rate = semitoneRatio(pitchRef.current);
        playBol(ctx, master, bolBuffers, key, nextClickTimeRef.current, rate, accentGain(taal, matra));
        const delay = Math.max(0, nextClickTimeRef.current - ctx.currentTime) * 1000;
        setTimeout(() => setCurrentMatra(matra), delay);
        matraRef.current = matra >= taal.matras ? 1 : matra + 1;
        nextClickTimeRef.current += matraSeconds;
      }
    }, 50);
  };

  useEffect(() => stop, []);
  useEffect(() => {
    if (playing) stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taalName]);

  return (
    <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-5">
      <h3 className="flex items-center gap-2 text-sm font-medium text-[var(--sarema-ivory)] mb-1">
        <Drum size={15} className="text-[var(--sarema-gold)]" /> Taal Metronome
      </h3>
      <p className="text-xs text-[var(--sarema-ivory-dim)]/70 mb-1">
Real tabla stroke recordings, brightened a touch for a more open, present sound. Teentaal, Rupak, Dadra, Keharwa
        and Jhaptaal play their actual verified theka (bol-by-bol); other taals here don't have a verified theka yet,
        so they fall back to generic sam/taali/khali/matra accent clicks instead of guessing the bol sequence.
      </p>
      {loadError && (
        <div className="rounded-lg border border-[var(--sarema-danger)]/50 bg-[var(--sarema-danger)]/10 p-3 mb-3 text-xs text-[var(--sarema-danger)]">
          {loadError}
        </div>
      )}
      {theka && (
        <>
          <p className="text-xs text-[var(--sarema-gold-soft)]/80 mb-2">
            "dhi", "tu" and "ka" use the closest available stroke (Dhin/Tun/Ke) as a stand-in — those exact bol
            recordings weren't in the sample set.
          </p>
          <button
            disabled={thekaQueued.has(`theka:${taalName}`)}
            onClick={() => {
              addSrsItem("theka", taalName, `${taalName} theka`, `What's the theka for ${taalName}?`, theka.join(" "));
              setThekaQueued((s) => new Set(s).add(`theka:${taalName}`));
            }}
            className="flex items-center gap-1 text-xs rounded border border-[var(--sarema-border)] px-2 py-1 text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)] disabled:opacity-40 mb-4"
          >
            <BookmarkPlus size={12} /> {thekaQueued.has(`theka:${taalName}`) ? "In review queue" : "Add theka to review"}
          </button>
        </>
      )}
      {!theka && <div className="mb-4" />}

      <div className="grid grid-cols-2 gap-4 mb-4">
        <div>
          <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Taal</label>
          <select
            value={taalName}
            onChange={(e) => setTaalName(e.target.value)}
            className="w-full rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1.5 text-[var(--sarema-ivory)]"
          >
            {taals.map((t) => (
              <option key={t.name} value={t.name}>
                {t.name} ({t.matras} matras){t.bols ? "" : " — generic clicks"}
              </option>
            ))}
          </select>
        </div>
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
      </div>

      <div className="flex flex-wrap items-center gap-1.5 mb-4">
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

      <div className="grid grid-cols-2 gap-4 mb-4">
        <div>
          <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">
            Pitch — {pitchSemitones > 0 ? `+${pitchSemitones}` : pitchSemitones} semitones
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
            max={1.8}
            step={0.05}
            value={volume}
            onChange={(e) => setVolume(parseFloat(e.target.value))}
            className="w-full accent-[var(--sarema-gold)]"
          />
        </div>
      </div>

      {taal && (
        <div className="mb-5">
          <CycleTimeline
            taal={taal}
            currentIndex={playing ? currentMatra - 1 : null}
            labelForMatra={(matraNumber) => theka?.[matraNumber - 1]}
          />
        </div>
      )}

      <button
        disabled={!taal}
        onClick={() => (playing ? stop() : start())}
        className="flex items-center gap-2 rounded-full bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] px-5 py-2 text-sm font-medium hover:bg-[var(--sarema-gold-soft)] disabled:opacity-50"
      >
        {playing ? <Pause size={16} /> : <Play size={16} />} {playing ? "Stop" : "Play"}
      </button>
    </div>
  );
}
