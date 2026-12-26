/**
 * The single shared representation of a musical idea (spec Ch.6): every
 * tool that reads or writes notes — the notation parser (sargamPhrase.ts),
 * the rhythm engine, and, as they come online, the phrase editor, bandish
 * maker, ear trainer and Guru — uses these same fields, so a phrase built
 * in one tool opens in another with no translation loss.
 *
 * Tempo/laya and which taal a phrase is set against are session-level
 * context (today: the bpm/taal/avartans state a tool like PaltaTaalPlayer
 * already keeps alongside its note list) rather than a property of each
 * individual note — forcing them onto every note would duplicate the same
 * value across a whole phrase for no benefit. A placed note's position
 * *within* that context (its tick onset/duration, and which matra it
 * falls on) is per-note, via `PlacedMusicNote` below.
 */

/** Who put this note here. Typed notation is always "user" (exact, not
 * inferred). "ai" is for a Guru-suggested or AI-generated note. "reference"
 * is for a note transcribed from an actual reference recording through the
 * real pitch-analysis pipeline — never a fabricated one. */
export type NoteSource = "user" | "ai" | "reference";

/** Named ornaments from the glossary (Ch.26) — never a guessed or invented
 * category. null means no ornament is marked, the default until a tool
 * actually detects or sets one (no typed-notation syntax for these exists
 * yet per Ch.7, so user-typed notes are always null here today). */
export type OrnamentType = "meend" | "gamak" | "murki" | "khatka" | null;

export interface MusicNote {
  /** The swara's short code (see swarShorts.ts), or null for a rest —
   * this note's swara identity. */
  short: string | null;
  /** Octave relative to the singer's chosen Sa: 0 = madhya saptak, +1 =
   * taar, -1 = mandra, and so on for multi-octave spans. */
  octave: number;
  /** Extra hold beyond one unit, from trailing "~" ties — the note's
   * duration before it's placed against a taal (1 + tiedExtra units). */
  tiedExtra: number;
  ornament: OrnamentType;
  /** Index of the comma-delimited clause this note belongs to within its
   * phrase, so a tool can group notes the way the learner actually typed
   * them rather than only by matra. */
  phraseGroup: number;
  source: NoteSource;
  /** 1.0 for anything typed or placed exactly; lower for anything derived
   * automatically (e.g. a future pitch-to-notation transcription). */
  confidence: number;
}

/** A rest with no ornament, at the start of its own phrase group, typed
 * exactly as the learner wrote it — the shared default for every "nothing
 * here" slot the rhythm engine needs to synthesize (e.g. a matra with no
 * note assigned to it). */
export function emptyRest(phraseGroup = 0): MusicNote {
  return { short: null, octave: 0, tiedExtra: 0, ornament: null, phraseGroup, source: "user", confidence: 1 };
}
