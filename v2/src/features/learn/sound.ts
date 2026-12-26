import { useCallback, useEffect } from "react";
import { audio } from "@/core/audio/engine";
import { saHz, useSession } from "@/core/session";
import { hzToMidi, playHarmonium, preloadHarmonium } from "@/features/harmonium/voice";

/** Plays swars (semitones from Sa) on the harmonium in the user's Sa. */
export function useNotes() {
  const sa = useSession((s) => s.sa);
  const hz = saHz(sa);
  useEffect(() => {
    void preloadHarmonium(Array.from({ length: 30 }, (_, i) => Math.round(hzToMidi(hz)) + i - 13));
  }, [hz]);

  /** One after another; resolves when the last note ends. onNote fires as each starts. */
  const play = useCallback(
    async (notes: number[], gap = 0.75, onNote?: (i: number) => void) => {
      const base = hzToMidi(hz);
      const t0 = audio.ctx.currentTime + 0.08;
      for (let i = 0; i < notes.length; i++) await playHarmonium(base + notes[i], t0 + i * gap, gap * 0.94, 0.55, audio.bus("melody"));
      const timers = notes.map((_, i) => window.setTimeout(() => onNote?.(i), (0.08 + i * gap) * 1000));
      await new Promise((r) => window.setTimeout(r, (0.1 + notes.length * gap) * 1000));
      timers.forEach(clearTimeout);
      onNote?.(-1);
    },
    [hz],
  );

  /** Notes sounding together (cents bends the last one). */
  const chord = useCallback(
    async (notes: number[], seconds = 2.2, cents = 0) => {
      const base = hzToMidi(hz);
      const t0 = audio.ctx.currentTime + 0.08;
      for (let i = 0; i < notes.length; i++) await playHarmonium(base + notes[i] + (i === notes.length - 1 ? cents / 100 : 0), t0, seconds, 0.42, audio.bus("melody"));
      await new Promise((r) => window.setTimeout(r, (0.1 + seconds) * 1000));
    },
    [hz],
  );

  /** Two notes one after the other, the second bent by cents. */
  const pair = useCallback(
    async (notes: number[], cents = 0, gap = 0.9) => {
      const base = hzToMidi(hz);
      const t0 = audio.ctx.currentTime + 0.08;
      for (let i = 0; i < notes.length; i++) await playHarmonium(base + notes[i] + (i === notes.length - 1 ? cents / 100 : 0), t0 + i * gap, gap * 0.92, 0.55, audio.bus("melody"));
      await new Promise((r) => window.setTimeout(r, (0.1 + notes.length * gap) * 1000));
    },
    [hz],
  );

  return { play, chord, pair };
}
