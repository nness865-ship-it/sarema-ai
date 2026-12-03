import { useEffect, useRef, useState } from "react";
import { Music2, Pause, Play } from "lucide-react";
import { NOTE_NAMES, noteNameToHz } from "../utils/pitch";
import { getRememberedSa, rememberSa } from "../utils/myTonic";
import { getAudioContext } from "../utils/riyazAudio";
import { loadSample, loopSample } from "../utils/sampleBank";
import { applyLoopFade, createAmbientChain, createPeakLimiter } from "../utils/ambience";

// Real per-key tanpura recordings (Sa-Pa and Sa-Ma tuned), sourced from
// ragajunglism.org — each file is the tanpura's own natural playing cycle
// (e.g. Pa-Sa-Sa-Sa), where each pluck's decay rings into the next pluck's
// attack. That overlap IS the ambience; nothing here layers or alternates
// artificial notes on top of it. Files are trimmed 30s loops of the
// originals, already tuned so that octave 3 matches the labeled note
// (e.g. "c" = C3 ≈ 130.8Hz) — only octave changes need a playback-rate shift.
const NOTE_TO_KEY: Record<string, string> = {
  C: "c", "C#": "db", D: "d", "D#": "eb", E: "e", F: "f",
  "F#": "gb", G: "g", "G#": "ab", A: "a", "A#": "bb", B: "b",
};

// The Sa-Ma set doesn't have an F recording on the source site.
const SAMA_AVAILABLE = new Set(["c", "db", "d", "eb", "e", "gb", "g", "ab", "a", "bb", "b"]);

type SecondString = "Pa" | "Ma";
const OCTAVES = [1, 2, 3, 4, 5];
const RECORDED_OCTAVE = 3;

function sampleUrl(key: string, second: SecondString): string {
  return second === "Pa" ? `/samples/tanpura_keys/${key}.mp3` : `/samples/tanpura_keys_sama/${key}.mp3`;
}

// How far apart (seconds) the two overlapping layers start — small enough
// that a pluck from one layer rings into the other's attack, which is the
// whole point; not so large that they just sound like two separate loops.
const OVERLAP_DELAY_SECONDS = 0.35;
const MIN_CYCLE_SECONDS = 3;
const MAX_CYCLE_SECONDS = 30; // the trimmed recordings are 30s long

export default function TanpuraPlayer() {
  const initial = getRememberedSa();
  const [note, setNote] = useState<string>("C");
  const [octave, setOctave] = useState<number>(RECORDED_OCTAVE);
  const [second, setSecond] = useState<SecondString>("Pa");
  const [volume, setVolume] = useState(2.0);
  const [bass, setBass] = useState(0.5);
  // 0 = just the single clean loop; higher = a second copy of the same real
  // recording, started slightly later, mixed in louder — thickening the
  // natural pluck-decay overlap instead of adding anything synthetic.
  const [overlap, setOverlap] = useState(0.4);
  // How much of the 30s recording plays before it loops back — shorter
  // means you hear the loop point (and the next pluck transition) sooner;
  // this is a loop-window change, not a playback-rate change, so pitch
  // stays exactly correct regardless of setting.
  const [cycleSeconds, setCycleSeconds] = useState(12);
  const [playing, setPlaying] = useState(false);

  // Just informational — reflects the remembered Sa in Hz if one exists,
  // next to the actual note/octave controls that drive the real sample.
  const rememberedHz = initial;

  const loopRef = useRef<{ source: AudioBufferSourceNode; gainNode: GainNode } | null>(null);
  const overlapRef = useRef<{ source: AudioBufferSourceNode; gainNode: GainNode } | null>(null);
  const bassShelfRef = useRef<BiquadFilterNode | null>(null);
  const outputGainRef = useRef<GainNode | null>(null);

  const key = NOTE_TO_KEY[note];
  const samaMissing = second === "Ma" && !SAMA_AVAILABLE.has(key);

  useEffect(() => {
    if (outputGainRef.current) outputGainRef.current.gain.value = volume;
  }, [volume]);

  useEffect(() => {
    if (bassShelfRef.current) bassShelfRef.current.gain.value = bass * 20;
  }, [bass]);

  useEffect(() => {
    if (overlapRef.current) overlapRef.current.gainNode.gain.value = overlap;
  }, [overlap]);

  useEffect(() => {
    const clamped = Math.min(cycleSeconds, MAX_CYCLE_SECONDS);
    if (loopRef.current) loopRef.current.source.loopEnd = clamped;
    if (overlapRef.current) overlapRef.current.source.loopEnd = clamped;
  }, [cycleSeconds]);

  useEffect(() => {
    const rate = Math.pow(2, octave - RECORDED_OCTAVE);
    if (loopRef.current) loopRef.current.source.playbackRate.value = rate;
    if (overlapRef.current) overlapRef.current.source.playbackRate.value = rate;
  }, [octave]);

  const stop = () => {
    setPlaying(false);
    if (loopRef.current) {
      loopRef.current.source.stop();
      loopRef.current = null;
    }
    if (overlapRef.current) {
      overlapRef.current.source.stop();
      overlapRef.current = null;
    }
    bassShelfRef.current = null;
    outputGainRef.current = null;
  };

  const start = async () => {
    if (samaMissing) return;
    rememberSa(noteNameToHz(note, octave));

    const ctx = getAudioContext();
    const url = sampleUrl(key, second);
    const buffer = await loadSample(ctx, url);
    applyLoopFade(buffer, 0.12);

    const outputGain = ctx.createGain();
    outputGain.gain.value = volume;
    // Volume can go above 1.0, which happens AFTER the ambient chain's own
    // limiter — a second safety limiter catches whatever that pushes into
    // clipping range, instead of the speakers just clipping hard.
    outputGain.connect(createPeakLimiter(ctx, ctx.destination));
    outputGainRef.current = outputGain;

    const ambient = createAmbientChain(ctx, outputGain, {
      reverbMix: 0.3,
      reverbDecaySeconds: 2.8,
      bassBoostDb: bass * 20,
      bassBoostFrequency: 110,
      airBoostDb: 6.5,
    });
    bassShelfRef.current = ambient.bassShelf;

    const rate = Math.pow(2, octave - RECORDED_OCTAVE);
    const clampedCycle = Math.min(cycleSeconds, MAX_CYCLE_SECONDS, buffer.duration);

    const loop = loopSample(ctx, ambient.input, buffer, rate, 1);
    loop.source.loopStart = 0;
    loop.source.loopEnd = clampedCycle;
    loopRef.current = loop;

    // Second copy of the exact same real recording, same pitch, started a
    // beat later — the overlap this creates is between two instances of
    // real audio, not a synthesized layer.
    const overlapSrc = ctx.createBufferSource();
    overlapSrc.buffer = buffer;
    overlapSrc.loop = true;
    overlapSrc.loopStart = 0;
    overlapSrc.loopEnd = clampedCycle;
    overlapSrc.playbackRate.value = rate;
    const overlapGain = ctx.createGain();
    overlapGain.gain.value = overlap;
    overlapSrc.connect(overlapGain).connect(ambient.input);
    overlapSrc.start(ctx.currentTime + OVERLAP_DELAY_SECONDS);
    overlapRef.current = { source: overlapSrc, gainNode: overlapGain };

    setPlaying(true);
  };

  useEffect(() => stop, []);

  return (
    <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-5">
      <h3 className="flex items-center gap-2 text-sm font-medium text-[var(--sarema-ivory)] mb-1">
        <Music2 size={15} className="text-[var(--sarema-gold)]" /> Tanpura
      </h3>
      <p className="text-xs text-[var(--sarema-ivory-dim)]/70 mb-4">
A real tanpura recording, tuned per-key. Sa and {second} are the instrument's own strings, plucked in its natural
        cycle — that's the base ambience. Overlap adds a second copy of the same real recording, started a beat
        later, so you control how thick that overlap gets; Cycle length controls how much of the recording plays
        before looping back (no pitch change either way).{" "}
        {rememberedHz != null && <>Your last Sa was ~{rememberedHz.toFixed(1)} Hz — pick the closest note below.</>}
      </p>

      <div className="grid grid-cols-2 gap-4 mb-4">
        <div>
          <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Sa</label>
          <div className="flex items-center gap-2">
            <select
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1.5 text-[var(--sarema-ivory)]"
            >
              {NOTE_NAMES.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
            <select
              value={octave}
              onChange={(e) => setOctave(parseInt(e.target.value, 10))}
              className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1.5 text-[var(--sarema-ivory)]"
            >
              {OCTAVES.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
            <span className="text-xs text-[var(--sarema-ivory-dim)]">{noteNameToHz(note, octave).toFixed(1)} Hz</span>
          </div>
        </div>
        <div>
          <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Second string</label>
          <select
            value={second}
            onChange={(e) => setSecond(e.target.value as SecondString)}
            className="w-full rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1.5 text-[var(--sarema-ivory)]"
          >
            <option value="Pa">Pa (most ragas)</option>
            <option value="Ma">Ma (ragas that drop Pa, e.g. Marwa, Puriya Kalyan)</option>
          </select>
          {samaMissing && (
            <p className="text-[11px] text-[var(--sarema-danger)] mt-1">
              No real Sa-Ma recording exists for {note} — pick a different note, or use Pa.
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 mb-5">
        <div>
          <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Volume</label>
          <input
            type="range"
            min={0}
            max={2.5}
            step={0.05}
            value={volume}
            onChange={(e) => setVolume(parseFloat(e.target.value))}
            className="w-full accent-[var(--sarema-gold)]"
          />
        </div>
        <div>
          <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Bass</label>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={bass}
            onChange={(e) => setBass(parseFloat(e.target.value))}
            className="w-full accent-[var(--sarema-gold)]"
          />
        </div>
        <div>
          <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">
            Overlap — {overlap === 0 ? "off, single layer" : `second layer at ${Math.round(overlap * 100)}%`}
          </label>
          <input
            type="range"
            min={0}
            max={1.2}
            step={0.05}
            value={overlap}
            onChange={(e) => setOverlap(parseFloat(e.target.value))}
            className="w-full accent-[var(--sarema-gold)]"
          />
        </div>
        <div>
          <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">
            Cycle length — {cycleSeconds.toFixed(0)}s before it loops back
          </label>
          <input
            type="range"
            min={MIN_CYCLE_SECONDS}
            max={MAX_CYCLE_SECONDS}
            step={1}
            value={cycleSeconds}
            onChange={(e) => setCycleSeconds(parseFloat(e.target.value))}
            className="w-full accent-[var(--sarema-gold)]"
          />
        </div>
      </div>

      <button
        disabled={samaMissing}
        onClick={() => (playing ? stop() : start())}
        className="flex items-center gap-2 rounded-full bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] px-5 py-2 text-sm font-medium hover:bg-[var(--sarema-gold-soft)] disabled:opacity-50"
      >
        {playing ? <Pause size={16} /> : <Play size={16} />} {playing ? "Stop" : "Play"}
      </button>
    </div>
  );
}
