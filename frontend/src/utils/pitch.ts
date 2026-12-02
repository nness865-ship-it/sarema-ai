export const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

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
