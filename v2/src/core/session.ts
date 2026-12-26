import { create } from "zustand";
import { NOTE_NAMES, hzToMidi, noteToHz, type NoteName } from "./music/swar";
import { load, save } from "./storage/persist";
import { SA_CHANGED_EVENT, getRememberedSa, rememberSa } from "@/classic/utils/myTonic";

/**
 * Practice session state shared by every tool: the singer's Sa is set once
 * (usually on the tanpura) and every tool reads it from here. It is kept in
 * sync both ways with the v1 "my Sa" store, so a Sa corrected on a recording
 * in Analyse also retunes the tanpura, and vice versa.
 */
export interface SaSetting {
  note: NoteName;
  octave: number;
  /** fine tuning, −50..+50 cents */
  cents: number;
}

interface SessionState {
  sa: SaSetting;
  setSa: (sa: Partial<SaSetting>) => void;
}

export function saHz(sa: SaSetting): number {
  return noteToHz(sa.note, sa.octave) * Math.pow(2, sa.cents / 1200);
}

export function saFromHz(hz: number): SaSetting {
  const exact = hzToMidi(hz);
  const midi = Math.round(exact);
  return {
    note: NOTE_NAMES[((midi % 12) + 12) % 12],
    octave: Math.floor(midi / 12) - 1,
    cents: Math.round((exact - midi) * 100),
  };
}

const fallbackHz = getRememberedSa();
const initial = load<{ sa: SaSetting }>("session", {
  sa: fallbackHz ? saFromHz(fallbackHz) : { note: "C#", octave: 3, cents: 0 },
});

let echoing = false;

// Make the v1 tools (Sur Feedback, Analyse…) start from the same Sa.
if (typeof window !== "undefined" && (!fallbackHz || Math.abs(1200 * Math.log2(fallbackHz / saHz(initial.sa))) > 1)) {
  echoing = true;
  rememberSa(saHz(initial.sa));
  echoing = false;
}

export const useSession = create<SessionState>((set, get) => ({
  sa: initial.sa,
  setSa: (patch) => {
    const sa = { ...get().sa, ...patch };
    save("session", { sa });
    set({ sa });
    echoing = true;
    rememberSa(saHz(sa));
    echoing = false;
  },
}));

if (typeof window !== "undefined") {
  window.addEventListener(SA_CHANGED_EVENT, (e) => {
    if (echoing) return;
    const hz = (e as CustomEvent<{ hz: number }>).detail?.hz;
    if (!hz || !Number.isFinite(hz)) return;
    const sa = saFromHz(hz);
    save("session", { sa });
    useSession.setState({ sa });
  });
}
