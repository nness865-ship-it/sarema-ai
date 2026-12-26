/**
 * Riyaz exercises, generated from a raga's own rules so every palta,
 * alankar and taan only uses the notes the raga allows in that direction.
 *
 * A Token is a note (semitones from madhya Sa) or null = hold the previous
 * note one more slot. One slot = one note at the chosen laya.
 */
import { ladder, type Raga } from "./ragas";

export type Token = number | null | "rest";

export const REST = "rest" as const;

export type Group = "long" | "raga" | "aalap" | "taan" | "alankar" | "laya" | "drill" | "custom";

export interface Exercise {
  id: string;
  group: Group;
  title: string;
  desc: string;
  /** units: a pattern instance, never split across lines */
  up: Token[][];
  down: Token[][];
  /** suggested notes per beat */
  laya?: 1 | 2 | 4;
  /** must start on sam to land right (tihai) */
  onSam?: boolean;
}

export type Range = "1" | "1.5" | "2";

export function rangeBounds(raga: Raga, range: Range): [number, number] {
  const low = Math.min(0, raga.aroh[0]);
  if (range === "1") return [low, 12];
  if (range === "1.5") return [Math.min(low, -5), 12];
  return [Math.min(low, -5), 19];
}

/** Applies an offset pattern along the raga's ladder, up then down. */
export function paltaUnits(raga: Raga, lo: number, hi: number, pattern: number[]): { up: Token[][]; down: Token[][] } {
  const span = Math.max(...pattern);
  const asc = ladder(raga, lo, hi, "up");
  const desc = ladder(raga, lo, hi, "down");
  const up: Token[][] = [];
  for (let k = 0; k + span < asc.length; k++) up.push(pattern.map((o) => asc[k + o]));
  const down: Token[][] = [];
  for (let k = 0; k + span < desc.length; k++) down.push(pattern.map((o) => desc[k + o]));
  return { up, down };
}

const held = (n: number, slots: number): Token[] => [n, ...Array<Token>(slots - 1).fill(null)];

/** The general alankars, as offset patterns along the ladder. */
export const ALANKARS: { id: string; title: string; pattern: number[]; family: string }[] = [
  { id: "a-steps", title: "Sa Re Ga Ma", pattern: [0], family: "Steps" },
  { id: "a-twice", title: "Sa Sa Re Re", pattern: [0, 0], family: "Steps" },
  { id: "a-ssr", title: "Sa Sa Re · Re Re Ga", pattern: [0, 0, 1], family: "Steps" },
  { id: "a-srs", title: "Sa Re Sa · Re Ga Re", pattern: [0, 1, 0], family: "Pairs" },
  { id: "a-sg", title: "Sa Ga · Re Ma", pattern: [0, 2], family: "Pairs" },
  { id: "a-sm", title: "Sa Ma · Re Pa", pattern: [0, 3], family: "Pairs" },
  { id: "a-sgp", title: "Sa Ga Pa · Re Ma Dha", pattern: [0, 2, 4], family: "Pairs" },
  { id: "a-srgrs", title: "Sa Re Ga Re Sa", pattern: [0, 1, 2, 1, 0], family: "Triplets" },
  { id: "a-sgr", title: "Sa Ga Re · Re Ma Ga", pattern: [0, 2, 1], family: "Triplets" },
  { id: "a-srgs", title: "Sa Re Ga Sa · Re Ga Ma Re", pattern: [0, 1, 2, 0], family: "Triplets" },
  { id: "a-sgrs", title: "Sa Ga Re Sa", pattern: [0, 2, 1, 0], family: "Triplets" },
  { id: "a-srsrg", title: "Sa Re Sa Re Ga", pattern: [0, 1, 0, 1, 2], family: "Triplets" },
  { id: "a-srsr", title: "Sa Re Sa Re · Re Ga Re Ga", pattern: [0, 1, 0, 1], family: "Fours" },
  { id: "a-sgrm", title: "Sa Ga Re Ma", pattern: [0, 2, 1, 3], family: "Fours" },
  { id: "a-smgr", title: "Sa Ma Ga Re", pattern: [0, 3, 2, 1], family: "Fours" },
  { id: "a-srgmgr", title: "Sa Re Ga Ma Ga Re", pattern: [0, 1, 2, 3, 2, 1], family: "Fours" },
  { id: "a-srgmgrs", title: "Sa Re Ga Ma Ga Re Sa", pattern: [0, 1, 2, 3, 2, 1, 0], family: "Fours" },
  { id: "a-five", title: "Sa Re Ga Ma Pa", pattern: [0, 1, 2, 3, 4], family: "Longer" },
  { id: "a-fivefold", title: "Sa Re Ga Ma Pa Ma Ga Re", pattern: [0, 1, 2, 3, 4, 3, 2, 1], family: "Longer" },
  { id: "a-six", title: "Sa Re Ga Ma Pa Dha", pattern: [0, 1, 2, 3, 4, 5], family: "Longer" },
];

/** All orderings of a list (merukhand). */
export function permutations<T>(xs: T[]): T[][] {
  if (xs.length <= 1) return [xs];
  return xs.flatMap((x, i) => permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map((p) => [x, ...p]));
}

/**
 * A tihai: a phrase said three times so its last note lands on the sam of
 * the next cycle. Leading rests line it up; it starts on sam.
 */
export function tihai(phrase: number[], matras: number, laya: number): Token[] | null {
  const T = matras * laya;
  for (let p = Math.min(phrase.length, 6); p >= 2; p--) {
    const unit = phrase.slice(0, p);
    for (const gap of [laya, 1, 0]) {
      const body = 3 * p + 2 * gap;
      const lead = T + 1 - body;
      if (lead >= 0) {
        const g: Token[] = Array(gap).fill(REST);
        return [...Array<Token>(lead).fill(REST), ...unit, ...g, ...unit, ...g, ...unit];
      }
    }
  }
  return null;
}

/** Small seeded random generator, so a set of drill phrases can be reproduced. */
export function rng(seed: number) {
  let a = seed >>> 0 || 1;
  return () => {
    a ^= a << 13;
    a ^= a >>> 17;
    a ^= a << 5;
    return ((a >>> 0) % 100000) / 100000;
  };
}

/** Fresh raga-correct phrases: rising steps use the aroha's notes, falling steps the avaroha's. */
export function drillPhrases(raga: Raga, lo: number, hi: number, seed: number, count = 8): Token[][] {
  const up = ladder(raga, lo, hi, "up");
  const down = ladder(raga, lo, hi, "down");
  const all = [...new Set([...up, ...down])].sort((a, b) => a - b);
  const r = rng(seed);
  const out: Token[][] = [];
  for (let k = 0; k < count; k++) {
    const len = 3 + Math.floor(r() * 3);
    let cur = all[Math.floor(r() * all.length)];
    const ph: Token[] = [cur];
    for (let i = 1; i < len; i++) {
      const goUp = r() < 0.5;
      const lad = goUp ? up : down;
      const at = lad.indexOf(cur);
      const step = 1 + (r() < 0.25 ? 1 : 0);
      const nxt = at >= 0 ? lad[at + step] : undefined;
      if (nxt === undefined) continue;
      cur = nxt;
      ph.push(cur);
    }
    ph.push(null); // hold the last note
    out.push(ph);
  }
  return out;
}

export interface Context {
  /** matras in the chosen taal (for tihais) */
  matras: number;
  /** changes the drill phrases */
  seed: number;
}

/** Every exercise for a raga at a given range. */
export function exercisesFor(raga: Raga, range: Range, ctx: Context = { matras: 16, seed: 1 }): Exercise[] {
  const [lo, hi] = rangeBounds(raga, range);
  const ex: Exercise[] = [];

  // Long notes (kharaj and swar sadhana): each held for two beats' worth.
  const longNotes: [string, number, string][] = [
    ["Sa", 0, "your Sa, steady and centred"],
    ["Mandra Pa", -5, "five keys below Sa, soft and full"],
    ["Mandra Sa", -12, "an octave down: kharaj"],
    ["Taar Sa", 12, "the upper Sa, without strain"],
  ];
  const allowed = (n: number) => raga.upSet.has(((n % 12) + 12) % 12) || raga.downSet.has(((n % 12) + 12) % 12);
  for (const [title, n, desc] of longNotes)
    if (allowed(n)) ex.push({ id: `long-${n}`, group: "long", title, desc, up: [held(n, 8)], down: [], laya: 1 });

  // Kharaj: reach one note lower each line, holding it long (Sa → mandra Pa, or mandra Sa at 2 octaves).
  {
    const floor = range === "2" ? -12 : -5;
    const down = ladder(raga, floor, 0, "down");
    const lines: Token[][] = [];
    for (let k = 1; k < down.length; k++) lines.push([0, ...down.slice(1, k).map((n) => n), ...held(down[k], 8), ...held(0, 4)]);
    if (lines.length) ex.push({ id: "kharaj-descent", group: "long", title: "Kharaj descent", desc: "One note lower each line, held for eight beats, back to Sa", up: lines, down: [], laya: 1 });
    const upNotes = ladder(raga, 0, 12, "up");
    ex.push({ id: "long-ladder", group: "long", title: "Every note, long", desc: "Each note of the aroha held for six beats", up: upNotes.map((n) => held(n, 6)), down: [], laya: 1 });
  }

  // The raga's own lines.
  ex.push({ id: "aroh", group: "raga", title: "Aroha and avaroha", desc: "The raga's line up, then down", up: [raga.aroh], down: [raga.avroh], laya: 1 });
  ex.push({ id: "pakad", group: "raga", title: "Pakad", desc: "The phrase that names the raga", up: [raga.pakad], down: [], laya: 1 });
  const raga_patterns: [string, string, number[], string][] = [
    ["pairs", "Pairs", [0, 1], "Two notes at a time along the raga"],
    ["triplets", "Triplets", [0, 1, 2], "Three at a time"],
    ["fours", "Fours", [0, 1, 2, 3], "Four at a time"],
    ["turns", "Turns", [0, 1, 2, 1], "Three up and one back"],
    ["wide", "Leaps", [0, 2], "Skip a note: builds accuracy"],
  ];
  for (const [id, title, pattern, desc] of raga_patterns) ex.push({ id, group: "raga", title, desc, ...paltaUnits(raga, lo, hi, pattern), laya: 2 });

  // Aalap: slow, held notes, the raga's phrases.
  const slow = (notes: number[], beats: number) => notes.flatMap((n) => held(n, beats));
  ex.push({ id: "aalap-pakad", group: "aalap", title: "Pakad, slowly", desc: "Each note held for two beats: let it settle", up: [slow(raga.pakad, 2)], down: [], laya: 1 });
  ex.push({
    id: "aalap-vadi",
    group: "aalap",
    title: "Around the vadi",
    desc: "Rest on the vadi and samvadi, the raga's strongest notes",
    up: [slow([0, raga.vadi > 7 ? raga.vadi - 12 : raga.vadi, raga.samvadi > 7 ? raga.samvadi - 12 : raga.samvadi, 0], 3)],
    down: [],
    laya: 1,
  });
  ex.push({ id: "aalap-aroh", group: "aalap", title: "Aroha in long notes", desc: "Up the raga, two beats a note", up: [slow(raga.aroh, 2)], down: [slow(raga.avroh, 2)], laya: 1 });

  // Badhat: the aalap grows one note at a time from Sa.
  {
    const up = ladder(raga, 0, 12, "up");
    const lines: Token[][] = [];
    for (let k = 1; k < up.length; k++) {
      const top = up[k];
      const back = ladder(raga, 0, top, "down").slice(1);
      lines.push([...up.slice(0, k + 1).flatMap((n, i) => (i === k ? held(n, 3) : [n])), ...back.flatMap((n, i) => (i === back.length - 1 ? held(n, 2) : [n]))]);
    }
    ex.push({ id: "aalap-badhat", group: "aalap", title: "Badhat", desc: "Each line goes one note further from Sa, rests there, and comes home", up: lines, down: [], laya: 1 });
  }
  // Nyas: rest on each note.
  {
    const up = ladder(raga, 0, 12, "up").slice(1);
    ex.push({ id: "aalap-nyas", group: "aalap", title: "Nyas on every note", desc: "From Sa, rest on each note for three beats", up: up.map((n) => [0, ...held(n, 3)]), down: [], laya: 1 });
  }

  // Taan: fast runs.
  const full = ladder(raga, lo, hi, "up");
  const fullDown = ladder(raga, lo, hi, "down");
  ex.push({ id: "taan-sapaat", group: "taan", title: "Sapaat taan", desc: "Straight up and straight down, fast", up: [full], down: [fullDown], laya: 4 });
  ex.push({ id: "taan-koot", group: "taan", title: "Koot taan", desc: "Three up, one back, at speed", ...paltaUnits(raga, lo, hi, [0, 1, 2, 1]), laya: 4 });
  ex.push({ id: "taan-chhoot", group: "taan", title: "Chhoot taan", desc: "Leap up, then run down", up: [[full[0], full[full.length - 1]]], down: [fullDown], laya: 4 });
  ex.push({ id: "taan-alankarik", group: "taan", title: "Alankarik taan", desc: "Sa Re Ga Re · Re Ga Ma Ga… in fours", ...paltaUnits(raga, lo, hi, [0, 1, 2, 1, 2, 3, 2, 1].slice(0, 4)), laya: 4 });

  ex.push({ id: "taan-gamak", group: "taan", title: "Gamak taan", desc: "Each note twice, fast: SS RR GG…", ...paltaUnits(raga, lo, hi, [0, 0, 1, 1]), laya: 4 });
  ex.push({ id: "taan-mishra", group: "taan", title: "Mishra taan", desc: "Straight up, then koot (zigzag) down", up: [full], down: paltaUnits(raga, lo, hi, [0, 1, 2, 1]).down, laya: 4 });
  ex.push({ id: "taan-vakra", group: "taan", title: "Vakra taan", desc: "Zigzag: two up, one back, along the raga (Jaipur-style turns)", ...paltaUnits(raga, lo, hi, [0, 2, 1, 3]), laya: 4 });
  ex.push({ id: "gamak-prep", group: "taan", title: "Gamak preparation", desc: "Each note three times, evenly", ...paltaUnits(raga, lo, hi, [0, 0, 0]), laya: 2 });

  // Merukhand: every ordering of a few notes.
  {
    const asc = ladder(raga, 0, 12, "up");
    ex.push({ id: "meru-3", group: "alankar", title: "Merukhand of three", desc: "Merukhand", up: permutations(asc.slice(0, 3)), down: [], laya: 2 });
    ex.push({ id: "meru-4", group: "alankar", title: "Merukhand of four", desc: "Merukhand", up: permutations(asc.slice(0, 4)), down: [], laya: 2 });
  }

  // Laya: the same line at growing speeds, and tihais.
  {
    const up = ladder(raga, 0, 12, "up");
    const at = (k: number) => up.flatMap((n) => held(n, k));
    ex.push({ id: "laya-ladder", group: "laya", title: "Laykari ladder", desc: "Aroha in ekgun, then dugun, then chaugun, one line", up: [at(4), at(2), at(1)], down: [], laya: 4 });
    ex.push({ id: "laya-dugun", group: "laya", title: "Ekgun to dugun", desc: "Aroha once slow, once at double speed", up: [at(2), at(1)], down: [], laya: 2 });
    const t1 = tihai(raga.pakad, ctx.matras, 2);
    const t2 = tihai(ladder(raga, 0, 12, "up").slice(0, 4), ctx.matras, 2);
    const t3 = tihai([...ladder(raga, 0, 12, "down").slice(0, 3)], ctx.matras, 4);
    if (t1) ex.push({ id: "tihai-pakad", group: "laya", title: "Tihai on the pakad", desc: "Three times, landing on sam", up: [t1], down: [], laya: 2, onSam: true });
    if (t2) ex.push({ id: "tihai-aroh", group: "laya", title: "Tihai rising", desc: "The first notes of the aroha, three times to sam", up: [t2], down: [], laya: 2, onSam: true });
    if (t3) ex.push({ id: "tihai-fast", group: "laya", title: "Fast tihai", desc: "Falling, in chaugun, onto sam", up: [t3], down: [], laya: 4, onSam: true });
  }

  // Phrase drill: new raga-correct phrases each time.
  ex.push({ id: "drill", group: "drill", title: "Phrase drill", desc: "Fresh phrases in the raga's own moves, different every time", up: drillPhrases(raga, lo, hi, ctx.seed), down: [], laya: 1 });
  ex.push({ id: "drill-fast", group: "drill", title: "Quick phrases", desc: "Same idea, in dugun", up: drillPhrases(raga, lo, hi, ctx.seed + 7), down: [], laya: 2 });

  // General alankars, in this raga's notes.
  for (const a of ALANKARS) ex.push({ id: a.id, group: "alankar", title: a.title, desc: a.family, ...paltaUnits(raga, lo, hi, a.pattern), laya: a.pattern.length > 3 ? 2 : 1 });

  return ex.filter((e) => e.up.length + e.down.length > 0);
}

/**
 * Splits an exercise into lines for call-and-response: whole halves, or
 * about `max` notes a line, never splitting a pattern unit.
 */
export function toLines(ex: Exercise, max: number | "whole"): Token[][] {
  const lines: Token[][] = [];
  for (const half of [ex.up, ex.down]) {
    if (!half.length) continue;
    if (max === "whole") {
      lines.push(half.flat());
      continue;
    }
    let cur: Token[] = [];
    for (const unit of half) {
      if (cur.length && cur.length + unit.length > max) {
        lines.push(cur);
        cur = [];
      }
      cur.push(...unit);
    }
    if (cur.length) lines.push(cur);
  }
  return lines;
}

// ------------------------------------------------------------- your own

const CODE: Record<string, number> = { S: 0, r: 1, R: 2, g: 3, G: 4, M: 5, m: 6, P: 7, d: 8, D: 9, n: 10, N: 11 };

/**
 * Parses typed sargam (the app's convention): S r R g G M m P d D n N —
 * lowercase = komal, except m = tivra Ma;
 * "." after a note = mandra, "'" after = taar (repeat for two octaves),
 * "-" = hold, spaces/commas/bars separate. Returns tokens, or an error.
 */
export function parseSargam(text: string): { tokens: Token[]; error?: string } {
  const tokens: Token[] = [];
  const src = text.replace(/[|,]/g, " ");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === " " || c === "\n" || c === "\t") continue;
    if (c === "-") {
      if (!tokens.length) return { tokens, error: "A hold (-) needs a note before it." };
      tokens.push(null);
      continue;
    }
    if (!(c in CODE)) return { tokens, error: `“${c}” isn't a swar. Use S r R g G M m P d D n N (m = tivra Ma).` };
    let n = CODE[c];
    while (src[i + 1] === "." || src[i + 1] === "'") {
      n += src[i + 1] === "." ? -12 : 12;
      i++;
    }
    tokens.push(n);
  }
  if (!tokens.some((t) => t !== null)) return { tokens, error: "Type at least one swar." };
  return { tokens };
}

/**
 * "Tap the first few notes and it fills in the rest": treats a short seed
 * (e.g. S R G or S G R M) as a pattern on the raga's ladder and runs it up
 * and back down.
 */
export function extendSeed(raga: Raga, seed: number[], lo: number, hi: number): { up: Token[][]; down: Token[][] } | null {
  const asc = ladder(raga, lo, hi, "up");
  const idx = seed.map((n) => asc.indexOf(n));
  if (idx.some((i) => i < 0) || seed.length < 2) return null;
  const base = idx[0];
  const pattern = idx.map((i) => i - base);
  if (Math.min(...pattern) < 0) return null;
  return paltaUnits(raga, lo, hi, pattern);
}
