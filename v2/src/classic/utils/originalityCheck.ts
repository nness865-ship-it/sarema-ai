import type { MusicNote } from "./musicModel";
import { SWAR_SHORT_MAP } from "./swarShorts";

/**
 * Ch.34: "originality checker" — honestly, this app has no corpus of real
 * recorded performances to check against, so there is no way to make a
 * genuine plagiarism/copyright claim. What it CAN do truthfully is compare
 * the composed line against the handful of reference phrases this app
 * already has for the chosen raga (its aroh/avroh/pakad/taan) and report
 * where a long run of notes matches one of those closely — useful as "this
 * stretch leans heavily on the textbook pakad" feedback, not an originality
 * verdict. Always surfaced as advisory text, same as ragaGrammar.ts.
 */
export interface CorpusPhrase {
  label: string;
  shorts: string[];
}

export interface SimilarityMatch {
  label: string;
  runLength: number;
  matchedDisplay: string[];
}

const MIN_RUN = 4;

function longestCommonRun(a: string[], b: string[]): { length: number; shorts: string[] } {
  if (a.length === 0 || b.length === 0) return { length: 0, shorts: [] };
  const table: number[][] = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  let best = 0;
  let bestEnd = 0;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      if (a[i - 1] === b[j - 1]) {
        table[i][j] = table[i - 1][j - 1] + 1;
        if (table[i][j] > best) {
          best = table[i][j];
          bestEnd = i;
        }
      }
    }
  }
  return { length: best, shorts: a.slice(bestEnd - best, bestEnd) };
}

export function findSimilarPhrases(items: MusicNote[], corpus: CorpusPhrase[]): SimilarityMatch[] {
  const shorts = items.map((n) => n.short).filter((s): s is string => !!s);
  if (shorts.length === 0) return [];
  const matches: SimilarityMatch[] = [];
  for (const phrase of corpus) {
    const { length, shorts: matchedShorts } = longestCommonRun(shorts, phrase.shorts);
    if (length >= MIN_RUN) {
      matches.push({
        label: phrase.label,
        runLength: length,
        matchedDisplay: matchedShorts.map((s) => SWAR_SHORT_MAP[s]?.display ?? s),
      });
    }
  }
  return matches.sort((a, b) => b.runLength - a.runLength);
}
