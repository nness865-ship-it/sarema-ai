import { BOL_NAMES, type BolName } from "./tablaBols";

/** Tokens that mean "empty slot / rest / let the previous stroke ring" in the
 * compact notation people write taals in by hand. */
const REST_TOKENS = new Set(["-", "—", "–", "_", "."]);

// Longest name first, so a composite like "gadi" or "kita" is tried before
// peeling off a shorter bol from the front.
const BOLS_BY_LENGTH = [...BOL_NAMES].sort((a, b) => b.length - a.length);

export interface ParsedBolText {
  /** One entry per matra — each typed word becomes one matra, and a word
   * with several run-together bols ("DhaGe") becomes a multi-stroke matra
   * (density = how many bols shared that beat), matching how such
   * compositions are actually counted. A rest ("-"/"—") is its own
   * single-stroke, empty matra. */
  groups: (BolName | null)[][];
  /** Whole words that couldn't be fully segmented into known bols. */
  unmatched: string[];
}

/**
 * Segments one run-together word (already lowercased) into a sequence of
 * known bols, backtracking when a greedy longest-match choice leads to a
 * dead end — e.g. for "kata", trying "kat" (a real alias bol) first leaves
 * an unmatchable stray "a", so it backtracks to "ka" + "ta" instead, which
 * fully covers the word. Falls back to treating the whole remainder as an
 * abbreviation of exactly one known bol (e.g. "tirakit" -> "tirakita") only
 * when no exact decomposition exists at all. Returns null if the word can't
 * be fully segmented.
 */
function segmentWord(word: string): BolName[] | null {
  if (word.length === 0) return [];
  for (const bol of BOLS_BY_LENGTH) {
    if (word.startsWith(bol)) {
      const rest = segmentWord(word.slice(bol.length));
      if (rest !== null) return [bol as BolName, ...rest];
    }
  }
  if (word.length >= 4) {
    const candidates = BOL_NAMES.filter((b) => b.startsWith(word));
    if (candidates.length === 1) return [candidates[0]];
  }
  return null;
}

/**
 * Parses a chunk of text like "DhaGe TiTa KaTa GaDi" into one group of bols
 * per typed word — the way real tabla notation is written — with multiple
 * bols run together with no separator within a beat meaning they share that
 * beat ("DhaGe" = one matra, two strokes: Dha + Ge), words separated by
 * whitespace, "|" marking vibhag boundaries (treated as just another
 * separator here, not given any special meaning), and "-"/"—" marking a
 * rest or a held stroke.
 */
export function parseBolText(text: string): ParsedBolText {
  const groups: (BolName | null)[][] = [];
  const unmatched: string[] = [];

  const words = text
    .split(/[|\s]+/)
    .map((w) => w.trim())
    .filter(Boolean);

  for (const word of words) {
    if (REST_TOKENS.has(word)) {
      groups.push([null]);
      continue;
    }
    const segments = segmentWord(word.toLowerCase());
    if (segments) {
      groups.push(segments);
    } else {
      unmatched.push(word);
    }
  }

  return { groups, unmatched };
}
