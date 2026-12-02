import { SARGAM_TOKEN_MAP } from "./swarShorts";
import type { MusicNote } from "./musicModel";

/** One parsed item from a typed sargam phrase, in order — the shared
 * MusicNote model (Ch.6), so this parser's output can be handed straight
 * to the rhythm engine or any other tool without translation. A rest comes
 * from an explicit "," (a breath/pause the singer actually wants to hear)
 * or a "-"; everything else recognized is a note, carrying its octave
 * relative to the singer's chosen Sa (0 = madhya saptak, i.e. where "Your
 * Sa" is set; +1 = taar saptak, -1 = mandra saptak, and so on). `tiedExtra`
 * counts a trailing run of "~" ties, each one holding this note (or rest)
 * for one more unit than an untied one — real duration, not a separate
 * note. Typed notation is always exact, so `source` is "user" and
 * `confidence` is 1 throughout; `ornament` stays null since Ch.7's
 * notation convention has no typed syntax for marking one yet. */
export type PhraseItem = MusicNote;

export interface ParsedPhrase {
  items: PhraseItem[];
  unmatched: string[];
}

/**
 * Parses Bhatkhande sargam notation — a letter or its full word, case
 * marking komal/shuddha/tivra exactly as a performer writes it (S/Sa, r/re
 * komal Re, R/Re shuddha Re, g/ga komal Ga, G/Ga shuddha Ga, M/Ma shuddha
 * Ma, m/ma tivra Ma, P/Pa, d/dha komal Dha, D/Dha shuddha Dha, n/ni komal
 * Ni, N/Ni shuddha Ni) — with a "." BEFORE a note for each octave down into
 * mandra saptak and a "." AFTER it for each octave up into taar saptak
 * (".Sa" one octave below the singer's Sa, "Sa." one octave above). "," and
 * "-" on their own are explicit rests; one or more "~" on their own ties
 * into (holds) the note or rest just before it, for that many extra units.
 * Tokens are separated by whitespace; a comma glued to a note ("P,") is
 * split off as its own rest token. Anything else (a stray word, an
 * unrecognized letter, a "~" with nothing before it) is reported in
 * `unmatched` rather than guessed at or silently dropped.
 */
export function parseSargamPhrase(text: string): ParsedPhrase {
  const items: PhraseItem[] = [];
  const unmatched: string[] = [];
  // Each comma is the learner's own phrase separator — everything up to
  // the next one shares a phraseGroup, independent of how it later gets
  // bucketed into matras.
  let phraseGroup = 0;

  const spaced = text.replace(/,/g, " , ");
  const tokens = spaced.split(/\s+/).filter(Boolean);

  for (const token of tokens) {
    if (/^~+$/.test(token)) {
      if (items.length === 0) {
        unmatched.push(token);
      } else {
        items[items.length - 1].tiedExtra += token.length;
      }
      continue;
    }
    if (token === "," || token === "-" || token === "—") {
      items.push({ short: null, octave: 0, tiedExtra: 0, ornament: null, phraseGroup, source: "user", confidence: 1 });
      if (token === ",") phraseGroup += 1;
      continue;
    }
    const match = token.match(/^(\.*)([A-Za-z]+)(\.*)$/);
    if (!match) {
      unmatched.push(token);
      continue;
    }
    const [, leadingDots, name, trailingDots] = match;
    const def = SARGAM_TOKEN_MAP[name];
    if (!def) {
      unmatched.push(token);
      continue;
    }
    items.push({
      short: def.short,
      octave: trailingDots.length - leadingDots.length,
      tiedExtra: 0,
      ornament: null,
      phraseGroup,
      source: "user",
      confidence: 1,
    });
  }

  return { items, unmatched };
}
