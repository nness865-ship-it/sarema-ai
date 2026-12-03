import { useRef, useState } from "react";
import { Play, Square } from "lucide-react";
import { getAudioContext } from "../utils/riyazAudio";
import { loadSample, playSample } from "../utils/sampleBank";
import { REAL_BOL_FILES } from "../utils/tablaBols";

/**
 * Ch.41 rehearsal mode: a plain click count-in plus a fixed number of
 * looped "avartans" (here just evenly-spaced clicks, matras-per-cycle
 * clicks per loop) at the target tempo — a simple section-looping timer
 * for rehearsing one passage repeatedly, not a full taal performance.
 * For the real tabla theka sound, use the Taal Metronome in Riyaz Tools
 * alongside this; this widget is deliberately just a click click-track.
 */
export default function RehearsalCountIn({ tempoBpm, matrasPerCycle = 16 }: { tempoBpm: number; matrasPerCycle?: number }) {
  const [running, setRunning] = useState(false);
  const [loops, setLoops] = useState(2);
  const [currentLoop, setCurrentLoop] = useState(0);
  const stopRef = useRef(false);
  const timeoutsRef = useRef<number[]>([]);

  const stop = () => {
    stopRef.current = true;
    timeoutsRef.current.forEach((t) => window.clearTimeout(t));
    timeoutsRef.current = [];
    setRunning(false);
    setCurrentLoop(0);
  };

  const start = async () => {
    stopRef.current = false;
    setRunning(true);
    const ctx = getAudioContext();
    const [click, accent] = await Promise.all([
      loadSample(ctx, REAL_BOL_FILES.ta),
      loadSample(ctx, REAL_BOL_FILES.dha),
    ]);
    const secondsPerMatra = 60 / Math.max(tempoBpm, 1);
    let t = ctx.currentTime + 0.1;

    for (let c = 4; c >= 1; c--) {
      playSample(ctx, ctx.destination, click, t, 1, 0.5);
      const delay = (t - ctx.currentTime) * 1000;
      timeoutsRef.current.push(window.setTimeout(() => !stopRef.current && setCurrentLoop(0), delay));
      t += secondsPerMatra;
    }

    for (let loop = 0; loop < loops; loop++) {
      for (let m = 0; m < matrasPerCycle; m++) {
        const buffer = m === 0 ? accent : click;
        playSample(ctx, ctx.destination, buffer, t, 1, m === 0 ? 0.65 : 0.4);
        const delay = (t - ctx.currentTime) * 1000;
        const loopNumber = loop + 1;
        timeoutsRef.current.push(window.setTimeout(() => !stopRef.current && setCurrentLoop(loopNumber), delay));
        t += secondsPerMatra;
      }
    }
    const endDelay = (t - ctx.currentTime) * 1000;
    timeoutsRef.current.push(window.setTimeout(() => !stopRef.current && stop(), endDelay));
  };

  return (
    <div className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] p-3">
      <div className="flex flex-wrap items-center gap-3 mb-2">
        <label className="text-xs text-[var(--sarema-ivory-dim)]">
          Loop{" "}
          <input
            type="number"
            min={1}
            max={8}
            value={loops}
            disabled={running}
            onChange={(e) => setLoops(Math.max(1, parseInt(e.target.value, 10) || 1))}
            className="w-12 rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface)] px-1 py-0.5 text-[var(--sarema-ivory)] mx-1"
          />{" "}
          time(s), {matrasPerCycle} clicks each, at {tempoBpm} bpm
        </label>
        <button
          onClick={running ? stop : start}
          className={
            running
              ? "flex items-center gap-1 rounded bg-[var(--sarema-surface)] border border-[var(--sarema-border)] px-2.5 py-1 text-xs text-[var(--sarema-ivory)]"
              : "flex items-center gap-1 rounded bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] px-2.5 py-1 text-xs font-medium"
          }
        >
          {running ? (
            <>
              <Square size={12} /> Stop
            </>
          ) : (
            <>
              <Play size={12} /> 4-click count-in, then loop
            </>
          )}
        </button>
        {running && <span className="text-xs text-[var(--sarema-ivory-dim)]">loop {currentLoop || "—"} / {loops}</span>}
      </div>
      <p className="text-[11px] text-[var(--sarema-ivory-dim)]/70">
        Plain click track, not a full theka — pair it with the Taal Metronome in Riyaz Tools for the real tabla
        sound if you want both.
      </p>
    </div>
  );
}
