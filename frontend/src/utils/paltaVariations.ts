import type { MusicNote } from "./musicModel";

/**
 * The standard palta/alankar turn pattern (Ch.20/21): walk a note sequence
 * one step at a time, turning each 3-note window into a 4-note group
 * (i, i+1, i+2, i+1) — e.g. Sa Re Ga Re, Re Ga Ma Ga, Ga Ma Pa Ma. This is
 * the exact same algorithm backend/app/analysis/raga_phrases.py's
 * `_palta_run` uses to turn a raga's aroh/avroh into its generated alankar
 * pattern; reimplemented here (not called over the network) because this
 * one needs to run on whatever seed phrase a learner just typed into the
 * taan builder, not on a named raga's reference aroh/avroh.
 */
export function paltaRun(notes: MusicNote[]): MusicNote[] {
  const run: MusicNote[] = [];
  for (let i = 0; i < notes.length - 2; i++) {
    run.push(notes[i], notes[i + 1], notes[i + 2], notes[i + 1]);
  }
  return run;
}

/**
 * Builds a generated taan (Ch.21) from a learner's seed phrase: the palta
 * run forward over the seed, then the same run over it reversed — mirrors
 * generate_taan's ascending-then-descending shape. Rests are dropped first
 * since a palta turn is a melodic-note technique, not a rhythmic one; each
 * emitted note is re-tagged `source: "ai"` (algorithmically generated, not
 * typed by the learner) and `phraseGroup` renumbered as one continuous run,
 * with octave/ornament carried over from the seed note so a seed written
 * with a "." into another saptak still turns the right way.
 */
export function generateTaanFromSeed(seedNotes: MusicNote[]): MusicNote[] {
  const notes = seedNotes.filter((n) => n.short !== null);
  if (notes.length < 3) return [];
  const ascending = paltaRun(notes);
  const descending = paltaRun([...notes].reverse());
  return [...ascending, ...descending].map((n, i) => ({ ...n, phraseGroup: i, source: "ai" as const }));
}
