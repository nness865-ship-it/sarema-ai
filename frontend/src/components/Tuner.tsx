import { useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";
import { SA_CHANGED_EVENT, getRememberedSa } from "../utils/myTonic";
import { hzToNoteOctave } from "../utils/pitch";
import { startMicPitch } from "../utils/micPitch";
import { MeterSmoother, ON_SUR_CENTS, SingingTracker, statusFor, type TrackedReading } from "../utils/singingTracker";

// A simple needle tuner on the same singer-friendly engine as Live Sur
// Feedback (utils/singingTracker): it runs in the browser and updates live,
// averages out vibrato, holds the swara steady through small wobbles, and
// follows the tanpura's Sa. (It used to send 600ms clips to the backend, so
// every reading arrived over half a second late.)

const UI_EVERY_N_FRAMES = 3; // ~20 updates/s — smooth to watch, cheap to render

export default function Tuner() {
  const [saHz, setSaHz] = useState<number>(() => getRememberedSa() ?? 130.81);
  const [listening, setListening] = useState(false);
  const [reading, setReading] = useState<TrackedReading | null>(null);
  const [hz, setHz] = useState<number | null>(null);
  const [meterCents, setMeterCents] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const trackerRef = useRef(new SingingTracker(saHz));
  const meterRef = useRef(new MeterSmoother());
  const stopMicRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const onSa = (e: Event) => {
      const next = (e as CustomEvent<{ hz: number }>).detail?.hz;
      if (next && next > 0) setSaHz(next);
    };
    window.addEventListener(SA_CHANGED_EVENT, onSa);
    return () => window.removeEventListener(SA_CHANGED_EVENT, onSa);
  }, []);

  useEffect(() => {
    trackerRef.current.setSa(saHz);
  }, [saHz]);

  useEffect(() => () => stopMicRef.current?.(), []);

  async function start() {
    setError(null);
    trackerRef.current.reset();
    let frame = 0;
    try {
      stopMicRef.current = await startMicPitch((est, now) => {
        const r = trackerRef.current.push(est?.hz ?? null, est?.clarity ?? 0, now);
        const meter = meterRef.current.push(r, now);
        if (++frame % UI_EVERY_N_FRAMES === 0) {
          setReading(r);
          setMeterCents(meter);
          setHz(r ? saHz * Math.pow(2, r.centsFromSa / 1200) : null);
        }
      });
      setListening(true);
    } catch {
      setError("Couldn't access the microphone — check your browser's permission for this site.");
    }
  }

  function stop() {
    stopMicRef.current?.();
    stopMicRef.current = null;
    setListening(false);
    setReading(null);
    setHz(null);
    setMeterCents(null);
  }

  const sa = hzToNoteOctave(saHz);
  // The needle and cents show a calmed value (utils/singingTracker MeterSmoother).
  const shownCents = meterCents ?? reading?.cents ?? 0;
  const needlePercent = reading ? 50 + (Math.max(-50, Math.min(50, shownCents)) / 50) * 50 : 50;
  const onSur = !!reading && statusFor(shownCents) === "on";

  return (
    <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-5">
      <h3 className="text-sm font-medium text-[var(--sarema-ivory-dim)] mb-1">Tuner</h3>
      <p className="text-xs text-[var(--sarema-ivory-dim)] mb-4">
        Hold a note and see which swara it is and how close you are, relative to your Sa ({sa.note}
        {sa.octave}, {saHz.toFixed(1)} Hz — follows the tanpura). Vibrato and small wobbles are averaged out; within{" "}
        {ON_SUR_CENTS} cents counts as in tune. A quiet room and a steady, sustained note give the best reading.
      </p>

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
            <Square size={14} /> Stop listening
          </>
        ) : (
          <>
            <Mic size={14} /> Start listening
          </>
        )}
      </button>

      {error && <p className="text-xs text-red-400 mt-3">{error}</p>}

      {listening && (
        <div className="mt-5">
          {reading ? (
            <>
              <div className="flex items-baseline gap-2 mb-2">
                <span className={`text-3xl font-semibold ${onSur ? "text-emerald-400" : "text-[var(--sarema-ivory)]"}`}>
                  {reading.name}
                </span>
                <span className="text-sm text-[var(--sarema-ivory-dim)]">{reading.saptak} saptak</span>
                <span className="text-xs text-[var(--sarema-ivory-dim)] ml-auto">
                  {hz != null && `${hz.toFixed(1)} Hz · `}
                  {shownCents > 0 ? "+" : ""}
                  {shownCents.toFixed(0)} cents
                </span>
              </div>
              <div className="relative h-3 rounded-full bg-[var(--sarema-surface-2)] border border-[var(--sarema-border)] overflow-hidden">
                <div
                  className="absolute top-0 bottom-0 bg-emerald-400/20"
                  style={{ left: `${50 - ON_SUR_CENTS}%`, width: `${ON_SUR_CENTS * 2}%` }}
                />
                <div className="absolute left-1/2 top-0 bottom-0 w-px bg-[var(--sarema-border)]" />
                <div
                  className={`absolute top-0 bottom-0 w-1.5 rounded-full transition-[left] duration-300 ease-out ${
                    onSur ? "bg-emerald-400" : "bg-[var(--sarema-gold)]"
                  }`}
                  style={{ left: `calc(${needlePercent}% - 3px)` }}
                />
              </div>
              <div className="flex justify-between text-[10px] text-[var(--sarema-ivory-dim)] mt-1">
                <span>flat</span>
                <span>in tune</span>
                <span>sharp</span>
              </div>
            </>
          ) : (
            <p className="text-sm text-[var(--sarema-ivory-dim)]">Listening… sing or play a sustained note.</p>
          )}
        </div>
      )}
    </div>
  );
}
