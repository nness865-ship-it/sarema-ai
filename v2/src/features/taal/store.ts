import { create } from "zustand";
import { taalById, type Taal } from "@/core/music/taal";
import { load, save } from "@/core/storage/persist";
import { taalEngine, type Sound } from "./taalEngine";
import { audio } from "@/core/audio/engine";

interface Settings {
  taalId: string;
  bpm: number;
  sound: Sound;
  subdivision: number;
  volume: number;
}

interface TaalState extends Settings {
  taal: Taal;
  playing: boolean;
  matra: number;
  cycle: number;
  toggle: () => Promise<void>;
  stop: () => void;
  set: (p: Partial<Settings>) => void;
  tap: () => void;
}

const saved = load<Settings>("taal", { taalId: "teentaal", bpm: 120, sound: "tabla", subdivision: 1, volume: 0.9 });
let taps: number[] = [];

export const useTaal = create<TaalState>((set, get) => {
  taalEngine.onMatra = (matra, cycle) => set({ matra, cycle });

  return {
    ...saved,
    taal: taalById(saved.taalId),
    playing: false,
    matra: 0,
    cycle: 0,
    toggle: async () => {
      if (get().playing) return get().stop();
      const { taal, bpm, sound, subdivision, volume } = get();
      audio.setBusLevel("rhythm", volume);
      set({ playing: true });
      await taalEngine.start({ taal, bpm, sound, subdivision });
    },
    stop: () => {
      taalEngine.stop();
      set({ playing: false, matra: 0, cycle: 0 });
    },
    set: (p) => {
      const next = { ...p } as Partial<TaalState>;
      if (p.taalId) next.taal = taalById(p.taalId);
      if (p.bpm !== undefined) next.bpm = Math.max(10, Math.min(480, Math.round(p.bpm)));
      set(next);
      const s = get();
      save("taal", { taalId: s.taalId, bpm: s.bpm, sound: s.sound, subdivision: s.subdivision, volume: s.volume });
      if (p.volume !== undefined && s.playing) audio.setBusLevel("rhythm", p.volume);
      taalEngine.update({ taal: s.taal, bpm: s.bpm, sound: s.sound, subdivision: s.subdivision });
      if (p.taalId && s.playing) {
        // restart on sam of the new taal
        taalEngine.stop();
        set({ playing: true });
        void taalEngine.start({ taal: s.taal, bpm: s.bpm, sound: s.sound, subdivision: s.subdivision });
      }
    },
    tap: () => {
      const now = performance.now();
      taps = [...taps.filter((t) => now - t < 3000), now].slice(-6);
      if (taps.length >= 3) {
        const gaps = taps.slice(1).map((t, i) => t - taps[i]);
        const avg = gaps.reduce((a, b) => a + b, 0) / gaps.length;
        get().set({ bpm: 60000 / avg });
      }
    },
  };
});
