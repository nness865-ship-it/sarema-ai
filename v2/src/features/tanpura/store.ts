import { create } from "zustand";
import { useSession } from "@/core/session";
import { load, save } from "@/core/storage/persist";
import { tanpura } from "./tanpuraEngine";
import type { SecondString } from "./dsp";

interface Mix {
  second: SecondString;
  volume: number;
  guide: number;
  space: number;
}

interface TanpuraState extends Mix {
  playing: boolean;
  loading: boolean;
  error: string | null;
  toggle: () => Promise<void>;
  stop: () => void;
  set: (p: Partial<Mix>) => void;
  /** call after Sa changes so a playing drone retunes */
  retune: () => void;
}

const mix = load<Mix>("tanpura", { second: "Pa", volume: 0.8, guide: 0.35, space: 0.35 });

export const useTanpura = create<TanpuraState>((set, get) => {
  const startNow = async () => {
    const { sa } = useSession.getState();
    const { second, volume, guide, space } = get();
    set({ loading: true, error: null });
    try {
      await tanpura.start({ ...sa, second, volume, guide, space });
      set({ playing: true });
    } catch (e) {
      set({ error: e instanceof Error ? e.message : "Couldn't start the tanpura", playing: false });
    } finally {
      set({ loading: false });
    }
  };

  return {
    ...mix,
    playing: false,
    loading: false,
    error: null,
    toggle: async () => {
      if (get().playing) get().stop();
      else await startNow();
    },
    stop: () => {
      tanpura.stop();
      set({ playing: false });
    },
    set: (p) => {
      set(p);
      const { second, volume, guide, space } = get();
      save("tanpura", { second, volume, guide, space });
      if (!get().playing) return;
      if (p.second !== undefined) void startNow();
      else tanpura.update(p);
    },
    retune: () => {
      if (get().playing) void startNow();
    },
  };
});

// Retune automatically whenever Sa changes anywhere in the app.
useSession.subscribe((s, prev) => {
  if (s.sa !== prev.sa) useTanpura.getState().retune();
});
