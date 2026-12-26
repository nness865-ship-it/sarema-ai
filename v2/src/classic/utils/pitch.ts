export const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

/**
 * Harmonium-style key names ("Safed 1" = C, "Kali 1" = C#, ...), the way
 * many Indian singers name their Sa — white keys counted 1-7 from C, black
 * keys counted 1-5 from C#.
 */
export const HARMONIUM_KEY_NAMES: Record<string, string> = {
  C: "Safed 1", "C#": "Kali 1", D: "Safed 2", "D#": "Kali 2", E: "Safed 3",
  F: "Safed 4", "F#": "Kali 3", G: "Safed 5", "G#": "Kali 4", A: "Safed 6",
  "A#": "Kali 5", B: "Safed 7",
};

/** Semitone distance from Sa for the swaras a tanpura's second string is tuned to. */
export const SEMITONES_FROM_SA = { Ma: 5, Pa: 7 } as const;

export type ScaleType = "major" | "minor";

/**
 * Western major / natural-minor scales in Hindustani terms. Major is Bilawal
 * thaat (all shuddh swaras); natural minor is Asavari thaat (komal Ga, Dha,
 * Ni). Sa, Re, Ma and Pa are identical in both — only Ga, Dha, Ni move.
 */
export const SCALES: Record<
  ScaleType,
  { label: string; thaat: string; steps: number[]; swaras: string[] }
> = {
  major: {
    label: "Major",
    thaat: "Bilawal thaat",
    steps: [0, 2, 4, 5, 7, 9, 11],
    swaras: ["Sa", "Re", "Ga", "Ma", "Pa", "Dha", "Ni"],
  },
  minor: {
    label: "Minor",
    thaat: "Asavari thaat",
    steps: [0, 2, 3, 5, 7, 8, 10],
    swaras: ["Sa", "Re", "Ga (komal)", "Ma", "Pa", "Dha (komal)", "Ni (komal)"],
  },
};

/**
 * Moves a note up (positive) or down (negative) by a number of semitones,
 * carrying the octave across B→C, e.g. ("A", 2, +7) → { note: "E", octave: 3 }.
 */
export function transposeNote(
  note: string,
  octave: number,
  semitones: number,
): { note: string; octave: number } {
  const index = NOTE_NAMES.indexOf(note);
  if (index < 0) return { note: "—", octave: 0 };
  const absolute = (octave + 1) * 12 + index + semitones;
  return { note: NOTE_NAMES[((absolute % 12) + 12) % 12], octave: Math.floor(absolute / 12) - 1 };
}

/** Converts a note name + octave (e.g. "C#", 3) to Hz, A4 = 440Hz — inverse of hzToNoteName. */
export function noteNameToHz(note: string, octave: number): number {
  const index = NOTE_NAMES.indexOf(note);
  if (index < 0) return 0;
  const midi = (octave + 1) * 12 + index;
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Absolute saptak number for display, e.g. "Ni3": madhya saptak (relative
 * octave 0) is numbered 3, so taar (+1) is 4, mandra (-1) is 2, and so on —
 * matching the ati-mandra(1)..madhya(3)..ati-taar(5) numbering performers
 * already use when they say things like "taar Sa, octave 4".
 */
export function octaveNumber(relativeOctave: number): number {
  return 3 + relativeOctave;
}

/** Converts a frequency in Hz to scientific pitch notation (e.g. "G2", "C#3"), A4 = 440Hz. */
export function hzToNoteName(hz: number): string {
  const { note, octave } = hzToNoteOctave(hz);
  return note === "—" ? note : `${note}${octave}`;
}

/** Same conversion as hzToNoteName, but split into note name and octave number separately. */
export function hzToNoteOctave(hz: number): { note: string; octave: number } {
  if (!Number.isFinite(hz) || hz <= 0) return { note: "—", octave: 0 };
  const midi = Math.round(69 + 12 * Math.log2(hz / 440));
  const note = NOTE_NAMES[((midi % 12) + 12) % 12];
  const octave = Math.floor(midi / 12) - 1;
  return { note, octave };
}
