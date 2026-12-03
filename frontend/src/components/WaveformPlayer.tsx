import { useEffect, useRef, useState } from "react";
import WaveSurfer from "wavesurfer.js";
import { Pause, Play, Repeat } from "lucide-react";

export interface LoopRegion {
  start: number;
  end: number;
}

interface Props {
  audioUrl: string;
  seekToTime?: number | null;
  loopRegion?: LoopRegion | null;
  onReady?: (durationSeconds: number) => void;
  onTimeUpdate?: (time: number) => void;
}

const RATES = [0.25, 0.4, 0.5, 0.75, 1];

export default function WaveformPlayer({ audioUrl, seekToTime, loopRegion, onReady, onTimeUpdate }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const wsRef = useRef<WaveSurfer | null>(null);
  const loopRef = useRef<LoopRegion | null | undefined>(loopRegion);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [rate, setRate] = useState(1);

  useEffect(() => {
    loopRef.current = loopRegion;
  }, [loopRegion]);

  useEffect(() => {
    if (!containerRef.current) return;
    const ws = WaveSurfer.create({
      container: containerRef.current,
      waveColor: "#5c5440",
      progressColor: "#c9a24b",
      cursorColor: "#e3c878",
      height: 90,
      barWidth: 2,
      barGap: 1,
      url: audioUrl,
    });
    wsRef.current = ws;

    ws.on("ready", () => {
      const d = ws.getDuration();
      setDuration(d);
      onReady?.(d);
      ws.setPlaybackRate(rate);
    });
    ws.on("play", () => setIsPlaying(true));
    ws.on("pause", () => setIsPlaying(false));
    ws.on("finish", () => setIsPlaying(false));
    ws.on("timeupdate", (t) => {
      setCurrentTime(t);
      onTimeUpdate?.(t);
      const loop = loopRef.current;
      if (loop && t >= loop.end) {
        ws.setTime(loop.start);
        ws.play();
      }
    });

    return () => {
      ws.destroy();
      wsRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audioUrl]);

  useEffect(() => {
    if (seekToTime == null || !wsRef.current || duration <= 0) return;
    wsRef.current.seekTo(Math.min(1, Math.max(0, seekToTime / duration)));
    wsRef.current.play();
  }, [seekToTime, duration]);

  const setPlaybackRate = (r: number) => {
    setRate(r);
    wsRef.current?.setPlaybackRate(r);
  };

  return (
    <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-4">
      <div className="flex items-center gap-3 mb-3">
        <button
          onClick={() => wsRef.current?.playPause()}
          className="flex items-center justify-center w-9 h-9 rounded-full bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] hover:bg-[var(--sarema-gold-soft)] transition-colors"
          aria-label={isPlaying ? "Pause" : "Play"}
        >
          {isPlaying ? <Pause size={16} /> : <Play size={16} />}
        </button>
        <div className="text-sm text-[var(--sarema-ivory-dim)] tabular-nums">
          {formatTime(currentTime)} / {formatTime(duration)}
        </div>
        {loopRegion && (
          <span className="flex items-center gap-1 text-xs text-[var(--sarema-gold)] bg-[var(--sarema-gold)]/15 rounded-full px-2 py-0.5">
            <Repeat size={11} /> looping {formatTime(loopRegion.start)}–{formatTime(loopRegion.end)}
          </span>
        )}
        <div className="ml-auto flex items-center gap-1">
          <span className="text-xs text-[var(--sarema-ivory-dim)] mr-1">Speed</span>
          {RATES.map((r) => (
            <button
              key={r}
              onClick={() => setPlaybackRate(r)}
              className={`text-xs px-2 py-0.5 rounded ${
                rate === r
                  ? "bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)]"
                  : "bg-[var(--sarema-surface-2)] text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]"
              }`}
            >
              {r}×
            </button>
          ))}
        </div>
      </div>
      <div ref={containerRef} />
    </div>
  );
}

function formatTime(s: number): string {
  if (!Number.isFinite(s)) return "0:00";
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60)
    .toString()
    .padStart(2, "0");
  return `${m}:${sec}`;
}
