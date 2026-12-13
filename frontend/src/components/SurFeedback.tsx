import { useEffect, useRef, useState } from "react";
import { Headphones, Mic, RotateCcw, Square } from "lucide-react";
import { SA_CHANGED_EVENT, getRememberedSa } from "../utils/myTonic";
import { hzToNoteOctave } from "../utils/pitch";
import { SWARAS } from "../utils/livePitch";
import { startMicPitch } from "../utils/micPitch";
import { recordTestClip } from "../utils/testClip";
import {
  CLOSE_CENTS,
  ON_SUR_CENTS,
  MeterSmoother,
  SingingTracker,
  addHeld,
  emptyHeldStats,
  statusFor,
  type HeldStat,
  type SurStatus,
  type TrackedReading,
} from "../utils/singingTracker";

// Live sur feedback, tuned for a human voice (see utils/singingTracker):
// vibrato and small drift are averaged to the note you're centred on, the
// swara label doesn't flicker on a wobble, slides between notes aren't
// scored, and the tolerances match what a listener hears as in tune.

/** Seconds of pitch history shown in the scrolling trace. */
const TRACE_SECONDS = 8;
/** Trace's vertical range in cents from Sa: mandra Pa (-500) to taar Re (+1400). */
const TRACE_MIN_CENTS = -500;
const TRACE_MAX_CENTS = 1400;
/** Re-render the readout every Nth frame (~15/s) — the canvas still draws every frame. */
const UI_EVERY_N_FRAMES = 4;
/** Ignore swaras held for less than this many frames (~0.3s) in the summary. */
const MIN_FRAMES_FOR_SUMMARY = 18;

interface TracePoint {
  t: number;
  centsFromSa: number | null; // null = silence / unpitched gap
  status: SurStatus;
}

function cssVar(name: string, fallback: string): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

function saptakMark(cents: number): string {
  // Bhatkhande-style hint: a comma after mandra swaras, an apostrophe after taar.
  return cents < 0 ? "," : cents >= 1200 ? "'" : "";
}

function colorFor(status: SurStatus, gold: string): string {
  return status === "on" ? "#34d399" : status === "close" ? gold : "#f87171";
}

export default function SurFeedback() {
  const [saHz, setSaHz] = useState<number>(() => getRememberedSa() ?? 130.81);
  const [listening, setListening] = useState(false);
  const [reading, setReading] = useState<TrackedReading | null>(null);
  const [meterCents, setMeterCents] = useState<number | null>(null);
  const [stats, setStats] = useState<HeldStat[]>(emptyHeldStats);
  const [error, setError] = useState<string | null>(null);
  const [clipLeft, setClipLeft] = useState<number | null>(null); // seconds left while recording a test clip

  const trackerRef = useRef(new SingingTracker(saHz));
  const meterRef = useRef(new MeterSmoother());
  const stopMicRef = useRef<(() => void) | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const traceRef = useRef<TracePoint[]>([]);
  const statsRef = useRef<HeldStat[]>(emptyHeldStats());

  // Follow the Sa the tanpura / tuner are set to.
  useEffect(() => {
    const onSa = (e: Event) => {
      const hz = (e as CustomEvent<{ hz: number }>).detail?.hz;
      if (hz && hz > 0) setSaHz(hz);
    };
    window.addEventListener(SA_CHANGED_EVENT, onSa);
    return () => window.removeEventListener(SA_CHANGED_EVENT, onSa);
  }, []);

  useEffect(() => {
    trackerRef.current.setSa(saHz);
  }, [saHz]);

  useEffect(() => () => stop(), []); // eslint-disable-line react-hooks/exhaustive-deps

  function draw(now: number) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
      canvas.width = w * dpr;
      canvas.height = h * dpr;
    }
    const g = canvas.getContext("2d");
    if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);

    const gold = cssVar("--sarema-gold", "#d4a94e");
    const ivory = cssVar("--sarema-ivory-dim", "#a8a291");
    const labelW = 34;
    const y = (cents: number) => h - ((cents - TRACE_MIN_CENTS) / (TRACE_MAX_CENTS - TRACE_MIN_CENTS)) * h;

    // Swara grid: each semitone; shuddh swaras labelled, with a faint "on sur" band around each.
    g.font = "11px ui-sans-serif, system-ui, sans-serif";
    g.textBaseline = "middle";
    for (let c = Math.ceil(TRACE_MIN_CENTS / 100) * 100; c <= TRACE_MAX_CENTS; c += 100) {
      const idx = (((c / 100) % 12) + 12) % 12;
      const sw = SWARAS[idx];
      const shuddh = sw.short === sw.short.toUpperCase();
      const isSa = idx === 0;
      if (shuddh) {
        g.fillStyle = "#34d399";
        g.globalAlpha = 0.06;
        g.fillRect(labelW, y(c + ON_SUR_CENTS), w - labelW, y(c - ON_SUR_CENTS) - y(c + ON_SUR_CENTS));
      }
      g.strokeStyle = isSa ? gold : ivory;
      g.globalAlpha = isSa ? 0.6 : shuddh ? 0.25 : 0.1;
      g.setLineDash(shuddh ? [] : [3, 4]);
      g.beginPath();
      g.moveTo(labelW, y(c));
      g.lineTo(w, y(c));
      g.stroke();
      if (shuddh) {
        g.globalAlpha = isSa ? 0.95 : 0.7;
        g.fillStyle = isSa ? gold : ivory;
        g.fillText(sw.name + saptakMark(c), 4, y(c));
      }
    }
    g.setLineDash([]);
    g.globalAlpha = 1;

    // Your voice (with its natural vibrato), coloured by how the held pitch is graded.
    const pts = traceRef.current;
    const pxPerMs = (w - labelW) / (TRACE_SECONDS * 1000);
    g.lineWidth = 2.5;
    g.lineCap = "round";
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      if (a.centsFromSa == null || b.centsFromSa == null) continue;
      if (Math.abs(b.centsFromSa - a.centsFromSa) > 150) continue; // a jump, not a glide
      g.strokeStyle = colorFor(b.status, gold);
      g.beginPath();
      g.moveTo(w - (now - a.t) * pxPerMs, y(a.centsFromSa));
      g.lineTo(w - (now - b.t) * pxPerMs, y(b.centsFromSa));
      g.stroke();
    }
  }

  async function start() {
    setError(null);
    traceRef.current = [];
    trackerRef.current.reset();
    let frame = 0;
    try {
      stopMicRef.current = await startMicPitch((est, now) => {
        const r = trackerRef.current.push(est?.hz ?? null, est?.clarity ?? 0, now);
        statsRef.current = addHeld(statsRef.current, r);
        const meter = meterRef.current.push(r, now);
        const trace = traceRef.current;
        trace.push({ t: now, centsFromSa: r ? r.rawCentsFromSa : null, status: r ? r.status : "off" });
        while (trace.length && now - trace[0].t > TRACE_SECONDS * 1000) trace.shift();
        draw(now);
        if (++frame % UI_EVERY_N_FRAMES === 0) {
          setReading(r);
          setMeterCents(meter);
          setStats(statsRef.current);
        }
      });
      setListening(true);
    } catch {
      setError("Couldn't access the microphone — check your browser's permission for this site.");
      stop();
    }
  }

  function stop() {
    stopMicRef.current?.();
    stopMicRef.current = null;
    setListening(false);
    setReading(null);
    setMeterCents(null);
  }

  function resetStats() {
    statsRef.current = emptyHeldStats();
    setStats(statsRef.current);
  }

  const sa = hzToNoteOctave(saHz);
  const totalFrames = stats.reduce((n, s) => n + s.frames, 0);
  const totalOnSur = stats.reduce((n, s) => n + s.onSurFrames, 0);
  const onSurPct = totalFrames ? Math.round((totalOnSur / totalFrames) * 100) : null;
  const sung = stats.map((s, i) => ({ ...s, i })).filter((s) => s.frames >= MIN_FRAMES_FOR_SUMMARY);
  // The meter (needle, cents, verdict) shows the calmed value; scoring uses the tracker's own.
  const shownCents = meterCents ?? reading?.cents ?? 0;
  const shownStatus = reading ? statusFor(shownCents) : "off";
  const needle = reading ? 50 + (Math.max(-50, Math.min(50, shownCents)) / 50) * 50 : 50;
  const verdict = !reading
    ? ""
    : shownStatus === "on"
      ? "on sur"
      : shownCents > 0
        ? shownStatus === "close"
          ? "a little sharp"
          : "sharp"
        : shownStatus === "close"
          ? "a little flat"
          : "flat";

  return (
    <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-5">
      <h3 className="text-sm font-medium text-[var(--sarema-ivory)] mb-1">Live Sur Feedback</h3>
      <p className="text-xs text-[var(--sarema-ivory-dim)] mb-3">
        Start the tanpura, then sing. You'll see which swara you're on and how far off it you are. It listens the way
        a teacher does: your vibrato and small wobbles are averaged out, slides between notes aren't marked wrong, and
        only notes you actually hold are scored. Green is on sur (within {ON_SUR_CENTS} cents), gold is close (within{" "}
        {CLOSE_CENTS}), red is besura. Sa follows the tanpura: currently{" "}
        <span className="text-[var(--sarema-ivory)]">
          {sa.note}
          {sa.octave} ({saHz.toFixed(1)} Hz)
        </span>
        .
      </p>
      <p className="flex items-center gap-1.5 text-[11px] text-[var(--sarema-ivory-dim)]/80 mb-4">
        <Headphones size={12} /> Use headphones — through speakers the mic also hears the tanpura and can lock onto it.
      </p>

      <div className="flex items-center gap-2 mb-4">
        <button
          onClick={listening ? stop : start}
          className={
            listening
              ? "flex items-center gap-1.5 rounded bg-[var(--sarema-surface-2)] border border-[var(--sarema-border)] px-3 py-1.5 text-sm text-[var(--sarema-ivory)] hover:bg-[var(--sarema-border)]"
              : "flex items-center gap-1.5 rounded bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] px-3 py-1.5 text-sm font-medium hover:bg-[var(--sarema-gold-soft)]"
          }
        >
          {listening ? (
            <>
              <Square size={14} /> Stop
            </>
          ) : (
            <>
              <Mic size={14} /> Start singing
            </>
          )}
        </button>
        {totalFrames > 0 && (
          <button
            onClick={resetStats}
            className="flex items-center gap-1.5 rounded border border-[var(--sarema-border)] px-3 py-1.5 text-xs text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]"
          >
            <RotateCcw size={12} /> Reset session
          </button>
        )}
      </div>

      {error && <p className="text-xs text-red-400 mb-3">{error}</p>}

      <details className="mb-4 text-[11px] text-[var(--sarema-ivory-dim)]">
        <summary className="cursor-pointer hover:text-[var(--sarema-ivory)]">Not hearing you right? Record a test clip</summary>
        <div className="mt-2 space-y-2">
          <p>
            Saves 25 seconds of what the mic hears together with the tanpura, so the detection can be fixed for your
            room. With the tanpura playing the way you usually practise: stay silent for the first 5 seconds, then sing
            Sa, Re, Ga, Ma, Pa slowly (about 2 seconds each), then come down to mandra Pa and Sa.
          </p>
          <button
            disabled={clipLeft != null}
            onClick={async () => {
              if (listening) stop();
              setError(null);
              setClipLeft(25);
              try {
                await recordTestClip(25, { saHz, sa: `${sa.note}${sa.octave}` }, setClipLeft);
              } catch (e) {
                setError(e instanceof Error ? e.message : "Couldn't record the test clip.");
              } finally {
                setClipLeft(null);
              }
            }}
            className="flex items-center gap-1.5 rounded border border-[var(--sarema-border)] px-3 py-1.5 text-xs text-[var(--sarema-ivory)] hover:bg-[var(--sarema-surface-2)] disabled:opacity-60"
          >
            <Mic size={12} />
            {clipLeft == null
              ? "Record test clip (25 s)"
              : clipLeft > 20
                ? `Stay silent… ${clipLeft - 20}`
                : `Now sing: Sa Re Ga Ma Pa, then mandra Pa, Sa… ${clipLeft}`}
          </button>
        </div>
      </details>

      {listening && (
        <>
          <div className="flex items-baseline gap-3 mb-2 min-h-[2.5rem]">
            {reading ? (
              <>
                <span
                  className={`text-3xl font-semibold ${
                    shownStatus === "on" ? "text-emerald-400" : "text-[var(--sarema-ivory)]"
                  }`}
                >
                  {reading.name}
                </span>
                <span className="text-sm text-[var(--sarema-ivory-dim)]">{reading.saptak} saptak</span>
                <span className="text-sm text-[var(--sarema-ivory-dim)] ml-auto">
                  {shownCents > 0 ? "+" : ""}
                  {shownCents.toFixed(0)} cents · {verdict}
                </span>
              </>
            ) : (
              <span className="text-sm text-[var(--sarema-ivory-dim)]">Listening… hold a note.</span>
            )}
          </div>
          <div className="relative h-2.5 rounded-full bg-[var(--sarema-surface-2)] border border-[var(--sarema-border)] overflow-hidden mb-1">
            <div
              className="absolute top-0 bottom-0 bg-emerald-400/20"
              style={{ left: `${50 - ON_SUR_CENTS}%`, width: `${ON_SUR_CENTS * 2}%` }}
            />
            <div className="absolute left-1/2 top-0 bottom-0 w-px bg-[var(--sarema-border)]" />
            {reading && (
              <div
                className={`absolute top-0 bottom-0 w-1.5 rounded-full transition-[left] duration-300 ease-out ${
                  shownStatus === "on" ? "bg-emerald-400" : "bg-[var(--sarema-gold)]"
                }`}
                style={{ left: `calc(${needle}% - 3px)` }}
              />
            )}
          </div>
          <div className="flex justify-between text-[10px] text-[var(--sarema-ivory-dim)] mb-4">
            <span>flat</span>
            <span>on sur</span>
            <span>sharp</span>
          </div>
        </>
      )}

      <canvas
        ref={canvasRef}
        className={`w-full h-64 rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] ${
          listening ? "" : "hidden"
        }`}
      />

      {onSurPct != null && (
        <div className="mt-4">
          <p className="text-xs text-[var(--sarema-ivory-dim)] mb-2">
            This session (held notes only):{" "}
            <span className="text-[var(--sarema-ivory)] font-medium">{onSurPct}% on sur</span>
            {sung.length > 0 && " — per swara (all saptaks together):"}
          </p>
          {sung.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {sung.map((s) => {
                const pct = Math.round((s.onSurFrames / s.frames) * 100);
                const lean = s.centsSum / s.frames;
                return (
                  <div key={s.i} className="rounded border border-[var(--sarema-border)] px-2 py-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-[var(--sarema-ivory)]">{SWARAS[s.i].name}</span>
                      <span
                        className={
                          pct >= 70 ? "text-emerald-400" : pct >= 40 ? "text-[var(--sarema-gold)]" : "text-red-400"
                        }
                      >
                        {pct}%
                      </span>
                    </div>
                    <div className="text-[11px] text-[var(--sarema-ivory-dim)]">
                      {Math.abs(lean) < 8
                        ? "centred"
                        : lean > 0
                          ? `leans sharp (+${lean.toFixed(0)}c)`
                          : `leans flat (${lean.toFixed(0)}c)`}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
