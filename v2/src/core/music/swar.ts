/**
 * Swar and pitch fundamentals. Pure functions only, so every tool
 * (tanpura, tuner, sur feedback, analysis view) agrees on the same maths.
 */

export const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const;
export type NoteName = (typeof NOTE_NAMES)[number];

/** Harmonium-style key names many Indian singers use for their Sa. */
export const HARMONIUM_KEY: Record<NoteName, string> = {
  C: "Safed 1", "C#": "Kali 1", D: "Safed 2", "D#": "Kali 2", E: "Safed 3", F: "Safed 4",
  "F#": "Kali 3", G: "Safed 5", "G#": "Kali 4", A: "Safed 6", "A#": "Kali 5", B: "Safed 7",
};

/** The 12 swar positions by semitone above Sa. Lowercase short = komal, M = tivra Ma. */
export const SWARAS = [
  { short: "S", name: "Sa", label: "Sa" },
  { short: "r", name: "komal Re", label: "re" },
  { short: "R", name: "Re", label: "Re" },
  { short: "g", name: "komal Ga", label: "ga" },
  { short: "G", name: "Ga", label: "Ga" },
  { short: "m", name: "Ma", label: "Ma" },
  { short: "M", name: "tivra Ma", label: "Ma'" },
  { short: "P", name: "Pa", label: "Pa" },
  { short: "d", name: "komal Dha", label: "dha" },
  { short: "D", name: "Dha", label: "Dha" },
  { short: "n", name: "komal Ni", label: "ni" },
  { short: "N", name: "Ni", label: "Ni" },
] as const;

export type Saptak = "mandra" | "madhya" | "taar";

export const A4 = 440;

export function midiToHz(midi: number, a4 = A4): number {
  return a4 * Math.pow(2, (midi - 69) / 12);
}

export function hzToMidi(hz: number, a4 = A4): number {
  return 69 + 12 * Math.log2(hz / a4);
}

/** "C#", 3 → 138.59 Hz (scientific pitch, A4 = 440). */
export function noteToHz(note: NoteName, octave: number, a4 = A4): number {
  return midiToHz((octave + 1) * 12 + NOTE_NAMES.indexOf(note), a4);
}

export function hzToNote(hz: number, a4 = A4): { note: NoteName; octave: number; cents: number } | null {
  if (!Number.isFinite(hz) || hz <= 0) return null;
  const exact = hzToMidi(hz, a4);
  const midi = Math.round(exact);
  return {
    note: NOTE_NAMES[((midi % 12) + 12) % 12],
    octave: Math.floor(midi / 12) - 1,
    cents: (exact - midi) * 100,
  };
}

export function centsBetween(hz: number, refHz: number): number {
  return 1200 * Math.log2(hz / refHz);
}

export interface SwarReading {
  /** 0..11 index into SWARAS */
  index: number;
  short: string;
  name: string;
  saptak: Saptak;
  /** Octaves above madhya (−1 mandra, 0 madhya, +1 taar, ±2 ati-) */
  octave: number;
  /** Signed cents off the nearest swar position, −50..+50. Positive = sharp. */
  cents: number;
  /** Continuous cents above madhya Sa. */
  centsFromSa: number;
}

/** Nearest swar to a sung frequency, relative to the singer's Sa. */
export function swarFromHz(hz: number, saHz: number): SwarReading {
  const centsFromSa = centsBetween(hz, saHz);
  const nearest = Math.round(centsFromSa / 100);
  const index = ((nearest % 12) + 12) % 12;
  const octave = Math.floor(nearest / 12);
  const s = SWARAS[index];
  return {
    index,
    short: s.short,
    name: s.name,
    octave,
    saptak: octave < 0 ? "mandra" : octave > 0 ? "taar" : "madhya",
    cents: centsFromSa - nearest * 100,
    centsFromSa,
  };
}

/** Frequency of a swar index (0..11) in a given octave above Sa (equal temperament). */
export function swarHz(saHz: number, index: number, octave = 0): number {
  return saHz * Math.pow(2, (index + 12 * octave) / 12);
}

/** Within this many cents counts as "sur" (in tune). */
export const ON_SUR_CENTS = 15;

export function median(values: number[]): number {
  if (values.length === 0) return NaN;
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}
