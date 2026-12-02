/**
 * Mirrors backend/app/analysis/music_theory.py's SWAR_DEFS — the twelve
 * swar short-codes the bandish resetter and raga tools use, with the
 * sargam label and semitone offset needed to render and play them.
 */
export interface SwarShortDef {
  short: string;
  sargam: string;
  /** Single-letter Bhatkhande notation (e.g. "r" komal Re, "R" shuddha Re) —
   * the case convention a performer actually writes a phrase in. */
  letter: string;
  display: string;
  semitone: number;
}

export const SWAR_SHORT_DEFS: SwarShortDef[] = [
  { short: "Sa", sargam: "Sa", letter: "S", display: "Sa", semitone: 0 },
  { short: "Re_komal", sargam: "re", letter: "r", display: "Komal Re", semitone: 1 },
  { short: "Re", sargam: "Re", letter: "R", display: "Shuddha Re", semitone: 2 },
  { short: "Ga_komal", sargam: "ga", letter: "g", display: "Komal Ga", semitone: 3 },
  { short: "Ga", sargam: "Ga", letter: "G", display: "Shuddha Ga", semitone: 4 },
  { short: "Ma", sargam: "Ma", letter: "M", display: "Shuddha Ma", semitone: 5 },
  { short: "Ma_tivra", sargam: "ma", letter: "m", display: "Tivra Ma", semitone: 6 },
  { short: "Pa", sargam: "Pa", letter: "P", display: "Pa", semitone: 7 },
  { short: "Dha_komal", sargam: "dha", letter: "d", display: "Komal Dha", semitone: 8 },
  { short: "Dha", sargam: "Dha", letter: "D", display: "Shuddha Dha", semitone: 9 },
  { short: "Ni_komal", sargam: "ni", letter: "n", display: "Komal Ni", semitone: 10 },
  { short: "Ni", sargam: "Ni", letter: "N", display: "Shuddha Ni", semitone: 11 },
];

export const SWAR_SHORT_MAP: Record<string, SwarShortDef> = Object.fromEntries(
  SWAR_SHORT_DEFS.map((s) => [s.short, s])
);

/** Recognizes a note by either its single-letter form ("G") or its full
 * sargam word ("Ga") — same case convention either way, so "ga" and "g"
 * both mean komal Ga. */
export const SARGAM_TOKEN_MAP: Record<string, SwarShortDef> = Object.fromEntries(
  SWAR_SHORT_DEFS.flatMap((s) => [[s.letter, s], [s.sargam, s]])
);
