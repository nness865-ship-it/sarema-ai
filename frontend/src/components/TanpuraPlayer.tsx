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
import { getAudioContext, getDroneTap } from "../utils/riyazAudio";
import { loadSample, loopSample } from "../utils/sampleBank";
import { createAmbientChain, createPeakLimiter } from "../utils/ambience";
import {
  DRONE_TONE_HARMONICS,
  SECOND_STRING_BALANCE,
  droneToneGain,
  droneTones,
  wavePeak,
  makeSeamlessLoop,
  sampledRms,
} from "../utils/tanpuraDsp";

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

const MAX_CYCLE_SECONDS = 30; // the trimmed recordings are 30s long
// Fixed sound settings (these used to be sliders; the panel is kept minimal).
// Chosen by measurement: light bass so the low end doesn't bury Pa, a single
// layer (a second overlapping copy only smeared Sa and Pa), the longest
// seamless loop, and the natural (unfiltered) recording.
const BASS = 0.2;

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
  const [tones, setTones] = useState(0.8);
  const [playing, setPlaying] = useState(false);

  // Just informational — reflects the remembered Sa in Hz if one exists,
  // next to the actual note/octave controls that drive the real sample.
  const rememberedHz = initial;

  const loopRef = useRef<{ source: AudioBufferSourceNode; gainNode: GainNode } | null>(null);
  const toneGainRef = useRef<GainNode | null>(null);
  const toneOscsRef = useRef<OscillatorNode[]>([]);
  const tanpuraRmsRef = useRef(0.1);
  const outputGainRef = useRef<GainNode | null>(null);
  const playingRef = useRef(false);
  // Bumped on every start/stop so a slow sample load from an earlier start
  // can't begin playing after the user has already changed Sa again.
  const startTokenRef = useRef(0);

  const secondNotes = secondStringNotes(note, octave, second);
  const scaleInfo = SCALES[scale];
  const scaleNotes = scaleInfo.steps.map((s) => transposeNote(note, octave, s));

  useEffect(() => {
    if (outputGainRef.current) outputGainRef.current.gain.value = volume;
  }, [volume]);


  useEffect(() => {
    const g = toneGainRef.current;
    if (g) g.gain.setTargetAtTime(droneToneGain(tones, tanpuraRmsRef.current), g.context.currentTime, 0.08);
  }, [tones]);

  // Share the chosen Sa right away (not only on Play), so Live Sur Feedback
  // and the Tuner follow the tanpura's dropdowns.
  useEffect(() => {
    rememberSa(noteNameToHz(note, octave));
  }, [note, octave]);

  // A new Sa can mean a different source recording and different low-end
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
    const toneGain = toneGainRef.current;
    if (toneGain) {
      // short fade so the pure tones don't click off
      const now = toneGain.context.currentTime;
      toneGain.gain.cancelScheduledValues(now);
      toneGain.gain.setTargetAtTime(0, now, 0.03);
      toneOscsRef.current.forEach((o) => o.stop(now + 0.2));
    }
    toneGainRef.current = null;
    toneOscsRef.current = [];
  };

  const start = async () => {
    const token = ++startTokenRef.current;
    playingRef.current = true;
    rememberSa(noteNameToHz(note, octave));

    const ctx = getAudioContext();
    const { key, rate, targetMidi } = pickRecording(note, octave, second);
    const low = lowness(targetMidi);
    const buffer = await loadSample(ctx, sampleUrl(key, second));
    if (token !== startTokenRef.current) return; // stopped or restarted while loading

    const outputGain = ctx.createGain();
    outputGain.gain.value = volume;
    // Volume can go above 1.0, which happens AFTER the ambient chain's own
    // limiter — a second safety limiter catches whatever that pushes into
    // clipping range, instead of the speakers just clipping hard.
    outputGain.connect(createPeakLimiter(ctx, ctx.destination));
    // Let the pitch tools hear what the tanpura plays, to tell it apart from the voice.
    outputGain.connect(getDroneTap());
    outputGainRef.current = outputGain;

    const ambient = createAmbientChain(ctx, outputGain, {
      // Middle register keeps the original spacious mix; as Sa drops the
      // reverb gets shorter and quieter, the bass shelf moves below the
      // fundamental instead of sitting on it, and mud is cut / attack lifted.
      reverbMix: 0.3 - 0.2 * low,
      reverbDecaySeconds: 2.8 - 1.4 * low,
      bassBoostDb: BASS * 20 * (1 - 0.6 * low),
      bassBoostFrequency: 110 - 45 * low,
      airBoostDb: 6.5,
      lowCutHz: low > 0 ? 45 : 0,
      lowMidCutDb: -5 * low,
      presenceDb: 4 * low,
    });

    const input = ambient.input;

    // A gapless loop of the chosen cycle: the audio after the loop point is
    // crossfaded into its start, so the cycle never drops out or clicks.
    const loopBuffer = makeSeamlessLoop(ctx, buffer, MAX_CYCLE_SECONDS);
    const loop = loopSample(ctx, input, loopBuffer, rate, 1);
    loopRef.current = loop;

    // Steady Sa / Pa(Ma) tones with the recording, level-matched to it and
    // faded in. They go straight to the output — no reverb or EQ — so the
    // pitch is exact and never smeared: singing Sa or Pa in tune locks on.
    tanpuraRmsRef.current = sampledRms(loopBuffer.getChannelData(0)) || 0.1;
    const toneGain = ctx.createGain();
    toneGain.gain.value = 0;
    toneGain.gain.setTargetAtTime(droneToneGain(tones, tanpuraRmsRef.current), ctx.currentTime, 0.3);
    toneGain.connect(outputGain);
    // Warm but simple tones (see DRONE_TONE_HARMONICS): steady pitch to lock
    // onto, audible even on laptop speakers; the buzz comes from the tanpura.
    const corePeak = wavePeak(DRONE_TONE_HARMONICS);
    const coreImag = new Float32Array([0, ...DRONE_TONE_HARMONICS]);
    const coreWave = ctx.createPeriodicWave(new Float32Array(coreImag.length), coreImag, {
      disableNormalization: true,
    });
    // Pa/Ma level calibrated per recording so Sa and Pa/Ma sound equally loud.
    const secondWeight = SECOND_STRING_BALANCE[second][key] ?? 1.15;
    toneOscsRef.current = droneTones(noteNameToHz(note, octave), second, secondWeight).map((tone) => {
      const osc = ctx.createOscillator();
      osc.setPeriodicWave(coreWave);
      osc.frequency.value = tone.frequency;
      const g = ctx.createGain();
      g.gain.value = tone.weight / corePeak;
      osc.connect(g).connect(toneGain);
      osc.start();
      return osc;
    });
    toneGainRef.current = toneGain;

    setPlaying(true);
  };

  useEffect(() => stop, []);

  return (
    <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-5">
      <h3 className="flex items-center gap-2 text-sm font-medium text-[var(--sarema-ivory)] mb-1">
        <Music2 size={15} className="text-[var(--sarema-gold)]" /> Tanpura
      </h3>
      <p className="text-xs text-[var(--sarema-ivory-dim)]/70 mb-4">
        A real tanpura in your key, with a steady Sa and {second} underneath so you can always hear what to match.{" "}
        {rememberedHz != null && <>Your last Sa was ~{rememberedHz.toFixed(1)} Hz.</>}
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
        </div>
      </div>

      <details className="mb-4 rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-3 py-2">
        <summary className="cursor-pointer text-xs text-[var(--sarema-ivory)]">Notes for this key — scale &amp; Pa / Ma chart</summary>
        <div className="mt-3">
          <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Scale</label>
          <select
            value={scale}
            onChange={(e) => setScale(e.target.value as ScaleType)}
            className="w-full rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1.5 text-[var(--sarema-ivory)]"
          >
            <option value="major">Major — Bilawal thaat (all shuddh)</option>
            <option value="minor">Minor — Asavari thaat (komal Ga, Dha, Ni)</option>
          </select>
        </div>
      <div className="mb-4 mt-3">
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

      <div>
        <p className="text-xs text-[var(--sarema-ivory)] mt-2">Sa → Pa / Ma for every key (octave {octave})</p>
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
      </div>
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
          <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">
            Sa &amp; {second} guide — {tones === 0 ? "off, tanpura only" : `${Math.round(tones * 100)}%`}
          </label>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={tones}
            onChange={(e) => setTones(parseFloat(e.target.value))}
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
