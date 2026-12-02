import { SWAR_SHORT_DEFS, SWAR_SHORT_MAP } from "./swarShorts";
import type { PhraseItem } from "./sargamPhrase";

/** Turns parsed items back into the plain-text notation a learner typed —
 * the reverse of parseSargamPhrase. Needed so a structural edit (transpose,
 * octave shift) can show its result as text the learner can read and keep
 * editing, rather than only changing an invisible internal structure (Ch.6:
 * never let one representation change without the learner seeing it). Rest
 * items round-trip as "," if they were the item right before a phraseGroup
 * boundary, "-" otherwise — the same rule the parser used to tell them
 * apart when it read the original text. */
export function serializePhrase(items: PhraseItem[]): string {
  const tokens: string[] = [];
  items.forEach((item, i) => {
    if (item.short === null) {
      const next = items[i + 1];
      tokens.push(next && next.phraseGroup > item.phraseGroup ? "," : "-");
    } else {
      const def = SWAR_SHORT_MAP[item.short];
      const letter = def?.letter ?? "?";
      tokens.push(item.octave > 0 ? letter + ".".repeat(item.octave) : item.octave < 0 ? ".".repeat(-item.octave) + letter : letter);
    }
    if (item.tiedExtra > 0) tokens.push("~".repeat(item.tiedExtra));
  });
  return tokens.join(" ");
}

/** Shifts every note by a fixed number of semitones, carrying any octave
 * crossed into the note's own octave field — rests are untouched. Sa is
 * movable (Ch.6): this moves notes relative to the learner's own Sa, never
 * to any fixed Western pitch. */
export function transposeNotes(items: PhraseItem[], semitones: number): PhraseItem[] {
  if (semitones === 0) return items;
  return items.map((item) => {
    if (item.short === null) return item;
    const def = SWAR_SHORT_MAP[item.short];
    if (!def) return item;
    const absolute = def.semitone + semitones;
    const octaveDelta = Math.floor(absolute / 12);
    const newSemitone = ((absolute % 12) + 12) % 12;
    const newDef = SWAR_SHORT_DEFS.find((d) => d.semitone === newSemitone);
    if (!newDef) return item;
    return { ...item, short: newDef.short, octave: item.octave + octaveDelta };
  });
}

/** Shifts every note's octave by a fixed amount — rests are untouched. */
export function shiftOctave(items: PhraseItem[], delta: number): PhraseItem[] {
  if (delta === 0) return items;
  return items.map((item) => (item.short === null ? item : { ...item, octave: item.octave + delta }));
}
