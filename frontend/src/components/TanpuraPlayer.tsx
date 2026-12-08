import { useEffect, useRef, useState } from "react";
import { Music2, Pause, Play } from "lucide-react";
import {
  HARMONIUM_KEY_NAMES,
  NOTE_NAMES,
  SCALES,
  SEMITONES_FROM_SA,
  type ScaleType,
  noteNameToHz,
  transposeNote,
} from "../utils/pitch";
import { getRememberedSa, rememberSa } from "../utils/myTonic";
import { getAudioContext } from "../utils/riyazAudio";
import { loadSample, loopSample } from "../utils/sampleBank";
import { applyLoopFade, createAmbientChain, createPeakLimiter } from "../utils/ambience";

// Real per-key tanpura recordings (Sa-Pa and Sa-Ma tuned), sourced from
// ragajunglism.org — each file is the tanpura's own natural playing cycle
// (e.g. Pa-Sa-Sa-Sa), where each pluck's decay rings into the next pluck's
// attack. That overlap IS the ambience; nothing here layers or alternates
// artificial notes on top of it. Files are trimmed 30s loops of the
// originals. Measured (FFT of each file): c, db, d, eb, e, f are pitched with
// Sa in octave 3 (c = C3 ≈ 130.8Hz), but gb, g, ab, a, bb, b are an octave
// LOWER, Sa in octave 2 (a = A2 = 110Hz) — the set runs F#2 up to F3, like a
// real male tanpura range. See RECORDED_MIDI. Other pitches are reached by playback-rate
// shift from the NEAREST recording (see pickRecording), not always from the
// same letter name — slowing A3 down a whole octave to get A2 halves the
// pluck speed and smears every decay into the next, which is what made low
// Sa sound echoey; C3 shifted down 3 semitones keeps it crisp.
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

const fmt = (n: { note: string; octave: number }) => `${n.note}${n.octave}`;

const RECORDED_C_MIDI = (RECORDED_OCTAVE + 1) * 12; // C3 = MIDI 48

/** Actual Sa pitch (MIDI) of each recording: C..F in octave 3, F#..B in octave 2. */
function recordedMidi(noteIndex: number): number {
  return noteIndex <= 5 ? RECORDED_C_MIDI + noteIndex : RECORDED_C_MIDI - 12 + noteIndex;
}

/**
 * Picks the recording closest in pitch to the wanted Sa, plus the playback
 * rate that lands it exactly there. Every recording is a whole tanpura
 * (Sa + Pa/Ma together), so shifting it keeps the Sa-Pa interval intact.
 * Smaller shifts = pluck timing and decay closer to the real instrument.
 */
function pickRecording(note: string, octave: number, second: SecondString) {
  const targetMidi = (octave + 1) * 12 + NOTE_NAMES.indexOf(note);
  let best = { key: NOTE_TO_KEY[note], shift: 0, distance: Infinity };
  NOTE_NAMES.forEach((name, i) => {
    const key = NOTE_TO_KEY[name];
    if (second === "Ma" && !SAMA_AVAILABLE.has(key)) return;
    const shift = targetMidi - recordedMidi(i);
    if (Math.abs(shift) < best.distance) best = { key, shift, distance: Math.abs(shift) };
  });
  return { key: best.key, rate: Math.pow(2, best.shift / 12), targetMidi };
}

/**
 * How much clean-up a low Sa needs: 0 at C3 and above, rising to 1 at C2
 * and below. Low drones pile up reverb tail, room boom and bass-shelf energy
 * right on their own fundamental, so the mix gets drier and tighter as Sa
 * drops instead of using one setting tuned for the middle register.
 */
function lowness(targetMidi: number): number {
  return Math.min(1, Math.max(0, (RECORDED_C_MIDI - targetMidi) / 12));
}

/**
 * Where the second string's swara lands for a given Sa: the one just above
 * Sa (what you sing in the middle octave) and the one just below it (the
 * mandra string the tanpura itself plucks first in its Pa-Sa-Sa-Sa cycle).
 */
function secondStringNotes(note: string, octave: number, second: SecondString) {
  const up = SEMITONES_FROM_SA[second];
  return {
    above: transposeNote(note, octave, up),
    below: transposeNote(note, octave, up - 12),
  };
}

export default function TanpuraPlayer() {
  const initial = getRememberedSa();
  const [note, setNote] = useState<string>("C");
  const [octave, setOctave] = useState<number>(RECORDED_OCTAVE);
  const [second, setSecond] = useState<SecondString>("Pa");
  // Display-only: which scale's swaras to list for the chosen Sa. The
  // tanpura itself sounds the same either way (Sa and Pa/Ma don't change
  // between major and minor).
  const [scale, setScale] = useState<ScaleType>("major");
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
  const playingRef = useRef(false);
  // Bumped on every start/stop so a slow sample load from an earlier start
  // can't begin playing after the user has already changed Sa again.
  const startTokenRef = useRef(0);
  // Bass and overlap are scaled down for low Sa (see lowness); kept here so
  // the live slider effects apply the same scaling as start() did.
  const bassScaleRef = useRef(1);
  const overlapScaleRef = useRef(1);

  const secondNotes = secondStringNotes(note, octave, second);
  const scaleInfo = SCALES[scale];
  const scaleNotes = scaleInfo.steps.map((s) => transposeNote(note, octave, s));

  useEffect(() => {
    if (outputGainRef.current) outputGainRef.current.gain.value = volume;
  }, [volume]);

  useEffect(() => {
    if (bassShelfRef.current) bassShelfRef.current.gain.value = bass * 20 * bassScaleRef.current;
  }, [bass]);

  useEffect(() => {
    if (overlapRef.current) overlapRef.current.gainNode.gain.value = overlap * overlapScaleRef.current;
  }, [overlap]);

  useEffect(() => {
    const clamped = Math.min(cycleSeconds, MAX_CYCLE_SECONDS);
    if (loopRef.current) loopRef.current.source.loopEnd = clamped;
    if (overlapRef.current) overlapRef.current.source.loopEnd = clamped;
  }, [cycleSeconds]);

  // A new Sa can mean a different source recording and different clarity
  // settings, so restart rather than just nudging the playback rate.
  useEffect(() => {
    if (!playingRef.current) return;
    stop();
    void start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [note, octave, second]);

  const stop = () => {
    startTokenRef.current += 1;
    playingRef.current = false;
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
    const token = ++startTokenRef.current;
    playingRef.current = true;
    rememberSa(noteNameToHz(note, octave));

    const ctx = getAudioContext();
    const { key, rate, targetMidi } = pickRecording(note, octave, second);
    const low = lowness(targetMidi);
    bassScaleRef.current = 1 - 0.6 * low;
    overlapScaleRef.current = 1 - 0.5 * low;
    const buffer = await loadSample(ctx, sampleUrl(key, second));
    if (token !== startTokenRef.current) return; // stopped or restarted while loading
    applyLoopFade(buffer, 0.12);

    const outputGain = ctx.createGain();
    outputGain.gain.value = volume;
    // Volume can go above 1.0, which happens AFTER the ambient chain's own
    // limiter — a second safety limiter catches whatever that pushes into
    // clipping range, instead of the speakers just clipping hard.
    outputGain.connect(createPeakLimiter(ctx, ctx.destination));
    outputGainRef.current = outputGain;

    const ambient = createAmbientChain(ctx, outputGain, {
      // Middle register keeps the original spacious mix; as Sa drops the
      // reverb gets shorter and quieter, the bass shelf moves below the
      // fundamental instead of sitting on it, and mud is cut / attack lifted.
      reverbMix: 0.3 - 0.2 * low,
      reverbDecaySeconds: 2.8 - 1.4 * low,
      bassBoostDb: bass * 20 * bassScaleRef.current,
      bassBoostFrequency: 110 - 45 * low,
      airBoostDb: 6.5,
      lowCutHz: low > 0 ? 45 : 0,
      lowMidCutDb: -5 * low,
      presenceDb: 4 * low,
    });
    bassShelfRef.current = ambient.bassShelf;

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
    overlapGain.gain.value = overlap * overlapScaleRef.current;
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
          <p className="text-xs text-[var(--sarema-ivory-dim)] mt-2">
            Sa = <span className="text-[var(--sarema-ivory)]">{note}{octave}</span> ({HARMONIUM_KEY_NAMES[note]}) →{" "}
            {second} ={" "}
            <span className="text-[var(--sarema-gold)] font-medium">{fmt(secondNotes.above)}</span> (
            {HARMONIUM_KEY_NAMES[secondNotes.above.note]})
            <span className="block text-[11px] text-[var(--sarema-ivory-dim)]/70">
              Lower {second} (the tanpura's own first string): {fmt(secondNotes.below)}
            </span>
          </p>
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
          <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1 mt-3">Scale</label>
          <select
            value={scale}
            onChange={(e) => setScale(e.target.value as ScaleType)}
            className="w-full rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1.5 text-[var(--sarema-ivory)]"
          >
            <option value="major">Major — Bilawal thaat (all shuddh)</option>
            <option value="minor">Minor — Asavari thaat (komal Ga, Dha, Ni)</option>
          </select>
        </div>
      </div>

      <div className="mb-4">
        <p className="text-xs text-[var(--sarema-ivory-dim)] mb-2">
          {scaleInfo.label} scale on {note}
          {octave} — the tanpura sounds the same for major and minor; this shows which keys to sing.
        </p>
        <div className="flex flex-wrap gap-2">
          {scaleNotes.map((n, i) => {
            const swara = scaleInfo.swaras[i];
            const komal = swara.includes("komal");
            return (
              <div
                key={swara}
                className={`rounded border px-2 py-1 text-center text-xs ${
                  komal
                    ? "border-[var(--sarema-gold)] text-[var(--sarema-gold)]"
                    : "border-[var(--sarema-border)] text-[var(--sarema-ivory)]"
                }`}
              >
                <div className="font-medium">{swara}</div>
                <div className="text-[11px] text-[var(--sarema-ivory-dim)]">
                  {fmt(n)} · {HARMONIUM_KEY_NAMES[n.note]}
                </div>
              </div>
            );
          })}
          <div className="rounded border border-[var(--sarema-border)] px-2 py-1 text-center text-xs text-[var(--sarema-ivory)]">
            <div className="font-medium">Sa'</div>
            <div className="text-[11px] text-[var(--sarema-ivory-dim)]">
              {note}
              {octave + 1} · {HARMONIUM_KEY_NAMES[note]}
            </div>
          </div>
        </div>
      </div>

      <details className="mb-4 rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-3 py-2">
        <summary className="cursor-pointer text-xs text-[var(--sarema-ivory)]">
          Sa → Pa / Ma chart for every key (octave {octave})
        </summary>
        <p className="text-[11px] text-[var(--sarema-ivory-dim)]/70 mt-2 mb-2">
          Pa is always 7 semitones (keys, counting black ones) above Sa; Ma is 5 — same in major and minor.
          The last column lists the {scaleInfo.label.toLowerCase()} scale ({scaleInfo.thaat}). Click a row to
          use that Sa.
        </p>
        <table className="w-full text-xs text-[var(--sarema-ivory-dim)]">
          <thead>
            <tr className="text-left text-[var(--sarema-ivory)]">
              <th className="py-1 font-medium">Sa</th>
              <th className="py-1 font-medium">Harmonium key</th>
              <th className="py-1 font-medium">Pa</th>
              <th className="py-1 font-medium">Ma</th>
              <th className="py-1 font-medium">{scaleInfo.label} scale</th>
            </tr>
          </thead>
          <tbody>
            {NOTE_NAMES.map((n) => {
              const pa = transposeNote(n, octave, SEMITONES_FROM_SA.Pa);
              const ma = transposeNote(n, octave, SEMITONES_FROM_SA.Ma);
              const selected = n === note;
              return (
                <tr
                  key={n}
                  onClick={() => setNote(n)}
                  className={`cursor-pointer border-t border-[var(--sarema-border)] hover:text-[var(--sarema-ivory)] ${
                    selected ? "text-[var(--sarema-gold)]" : ""
                  }`}
                >
                  <td className="py-1">{n}{octave}</td>
                  <td className="py-1">{HARMONIUM_KEY_NAMES[n]}</td>
                  <td className="py-1">
                    {fmt(pa)} ({HARMONIUM_KEY_NAMES[pa.note]})
                  </td>
                  <td className="py-1">
                    {fmt(ma)} ({HARMONIUM_KEY_NAMES[ma.note]})
                  </td>
                  <td className="py-1">
                    {scaleInfo.steps.map((s) => transposeNote(n, octave, s).note).join(" ")}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </details>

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
        onClick={() => (playing ? stop() : start())}
        className="flex items-center gap-2 rounded-full bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] px-5 py-2 text-sm font-medium hover:bg-[var(--sarema-gold-soft)] disabled:opacity-50"
      >
        {playing ? <Pause size={16} /> : <Play size={16} />} {playing ? "Stop" : "Play"}
      </button>
    </div>
  );
}
