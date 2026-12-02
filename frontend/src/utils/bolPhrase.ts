import { BOL_NAMES, BOL_LABELS, type BolName } from "./tablaBols";
import type { MusicNote } from "./musicModel";

/** Ch.19: "a bol sequence is rhythmically the same kind of object as a
 * swara phrase, just with a different vocabulary." This parser mirrors
 * parseSargamPhrase exactly — same token grammar (whitespace-separated,
 * "," or "-" for a rest, trailing "~" runs for ties, comma = phrase-group
 * boundary) — so its output (the shared MusicNote model) flows straight
 * into the same rhythm engine (fitAutomatic/fitUniform/fitCustom/...)
 * Chapter 9 already provides for swara phrases. `octave` stays 0 always:
 * bols have no octave. */
export type BolPhraseItem = MusicNote;

export interface ParsedBolPhrase {
  items: BolPhraseItem[];
  unmatched: string[];
}

const BOL_LOOKUP: Record<string, BolName> = Object.fromEntries(BOL_NAMES.map((b) => [b.toLowerCase(), b]));

export function parseBolPhrase(text: string): ParsedBolPhrase {
  const items: BolPhraseItem[] = [];
  const unmatched: string[] = [];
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
    const bol = BOL_LOOKUP[token.toLowerCase()];
    if (!bol) {
      unmatched.push(token);
      continue;
    }
    items.push({ short: bol, octave: 0, tiedExtra: 0, ornament: null, phraseGroup, source: "user", confidence: 1 });
  }

  return { items, unmatched };
}

/** Reverses parseBolPhrase, the same way serializePhrase reverses
 * parseSargamPhrase — needed so a learner always sees the plain text that
 * matches whatever the engine or a saved shape produced (Ch.6). */
export function serializeBolPhrase(items: BolPhraseItem[]): string {
  const tokens: string[] = [];
  items.forEach((item, i) => {
    if (item.short === null) {
      const next = items[i + 1];
      tokens.push(next && next.phraseGroup > item.phraseGroup ? "," : "-");
    } else {
      tokens.push(BOL_LABELS[item.short as BolName] ?? item.short);
    }
    if (item.tiedExtra > 0) tokens.push("~".repeat(item.tiedExtra));
  });
  return tokens.join(" ");
}
