/**
 * Raga library for the Riyaz studio: standard textbook forms (Bhatkhande),
 * the same 17 the analysis engine uses. Notes are semitones above Sa
 * (0..11); octaves are worked out from the shape of each line.
 * "L" after a number forces that note below the previous one.
 */

export interface RagaRaw {
  name: string;
  thaat: string;
  aroh: string[];
  avroh: string[];
  pakad: string[];
  vadi: number;
  samvadi: number;
  jati: string;
  time: string;
  notes: string;
}

export const RAGA_DATA: RagaRaw[] = [
  { name: "Yaman", thaat: "Kalyan", aroh: ["11", "2", "4", "6", "9", "11", "0"], avroh: ["0", "11", "9", "7", "6", "4", "2", "0"], pakad: ["11", "2", "4", "2", "0", "11", "9", "0"], vadi: 4, samvadi: 11, jati: "Sampurna-Sampurna", time: "Evening", notes: "All shuddha swars except tivra Ma; serene, evening raga." },
  { name: "Bhupali", thaat: "Kalyan", aroh: ["0", "2", "4", "7", "9", "0"], avroh: ["0", "9", "7", "4", "2", "0"], pakad: ["4", "2", "0", "9", "7", "4", "2", "0"], vadi: 4, samvadi: 9, jati: "Audav-Audav", time: "Evening", notes: "Pentatonic, no Ma or Ni; calm evening raga." },
  { name: "Bilawal", thaat: "Bilawal", aroh: ["0", "2", "4", "5", "7", "9", "11", "0"], avroh: ["0", "11", "9", "7", "5", "4", "2", "0"], pakad: ["4", "7", "9", "11", "0"], vadi: 9, samvadi: 4, jati: "Sampurna-Sampurna", time: "Morning", notes: "All shuddha swars, equivalent to the Western major scale." },
  { name: "Kafi", thaat: "Kafi", aroh: ["0", "2", "3", "5", "7", "9", "10", "0"], avroh: ["0", "10", "9", "7", "5", "3", "2", "0"], pakad: ["0", "2", "3", "5", "7"], vadi: 7, samvadi: 0, jati: "Sampurna-Sampurna", time: "Night", notes: "Komal Ga and komal Ni, rest shuddha." },
  { name: "Bhairav", thaat: "Bhairav", aroh: ["0", "1", "4", "5", "7", "8", "11", "0"], avroh: ["0", "11", "8", "7", "5", "4", "1", "0"], pakad: ["0", "1", "4", "5", "4", "1", "0"], vadi: 8, samvadi: 1, jati: "Sampurna-Sampurna", time: "Morning", notes: "Komal Re and komal Dha; morning raga." },
  { name: "Bhairavi", thaat: "Bhairavi", aroh: ["0", "1", "3", "5", "7", "8", "10", "0"], avroh: ["0", "10", "8", "7", "5", "3", "1", "0"], pakad: ["3", "1", "0", "10L", "0"], vadi: 5, samvadi: 0, jati: "Sampurna-Sampurna", time: "", notes: "All komal swars except Sa and Pa; traditionally closes a concert." },
  { name: "Bhimpalasi", thaat: "Kafi", aroh: ["0", "3", "5", "7", "10", "0"], avroh: ["0", "10", "9", "7", "5", "3", "2", "0"], pakad: ["5", "7", "10", "0"], vadi: 5, samvadi: 0, jati: "Audav-Sampurna", time: "Afternoon", notes: "Re and Dha dropped in ascent; afternoon raga." },
  { name: "Bageshri", thaat: "Kafi", aroh: ["0", "2", "3", "5", "9", "10", "0"], avroh: ["0", "10", "9", "7", "5", "3", "2", "0"], pakad: ["5", "9", "10", "0"], vadi: 5, samvadi: 0, jati: "Audav-Sampurna", time: "Late night", notes: "Pa is weak/absent ascending, used lightly descending; late-night raga." },
  { name: "Malkauns", thaat: "Bhairavi", aroh: ["0", "3", "5", "8", "10", "0"], avroh: ["0", "10", "8", "5", "3", "0"], pakad: ["3", "5", "8", "5", "3", "0"], vadi: 5, samvadi: 0, jati: "Audav-Audav", time: "Late night", notes: "Pentatonic, no Re or Pa; deep, meditative late-night raga." },
  { name: "Darbari Kanada", thaat: "Asavari", aroh: ["0", "2", "3", "5", "7", "8", "10", "0"], avroh: ["0", "10", "8", "7", "5", "3", "2", "0"], pakad: ["3", "5", "2", "0"], vadi: 2, samvadi: 7, jati: "Sampurna-Sampurna", time: "Late night", notes: "Deep andolan (oscillation) on komal Ga and komal Dha; majestic late-night raga." },
  { name: "Todi", thaat: "Todi", aroh: ["0", "1", "3", "6", "8", "11", "0"], avroh: ["0", "11", "8", "6", "3", "1", "0"], pakad: ["8", "11", "1", "3", "6", "8"], vadi: 8, samvadi: 3, jati: "Sampurna-Sampurna", time: "Late morning", notes: "Komal Re, komal Ga, tivra Ma, komal Dha, shuddha Ni; late-morning raga." },
  { name: "Marwa", thaat: "Marwa", aroh: ["0", "1", "4", "6", "9", "11", "0"], avroh: ["0", "11", "9", "6", "4", "1", "0"], pakad: ["11", "1", "4", "6", "9"], vadi: 9, samvadi: 1, jati: "Shadav-Shadav", time: "Dusk", notes: "Pa is varjit (omitted); komal Re and tivra Ma; dusk raga." },
  { name: "Khamaj", thaat: "Khamaj", aroh: ["0", "4", "5", "7", "9", "0"], avroh: ["0", "10", "9", "7", "5", "4", "2", "0"], pakad: ["4", "5", "7", "10", "9", "7"], vadi: 4, samvadi: 10, jati: "Audav-Sampurna", time: "Night", notes: "Re and Ni dropped ascending; komal Ni used descending; light, romantic mood." },
  { name: "Desh", thaat: "Khamaj", aroh: ["0", "2", "5", "7", "11", "0"], avroh: ["0", "10", "9", "7", "5", "4", "2", "0"], pakad: ["2", "5", "7", "11", "0"], vadi: 2, samvadi: 7, jati: "Audav-Sampurna", time: "Night", notes: "Shuddha Ni ascending, komal Ni descending; monsoon/patriotic associations." },
  { name: "Hamsadhwani", thaat: "Bilawal", aroh: ["0", "2", "4", "7", "11", "0"], avroh: ["0", "11", "7", "4", "2", "0"], pakad: ["0", "2", "4", "7", "11", "0"], vadi: 4, samvadi: 11, jati: "Audav-Audav", time: "", notes: "Pentatonic, no Ma or Dha; bright, auspicious mood." },
  { name: "Puriya Kalyan", thaat: "Kalyan", aroh: ["0", "1", "4", "6", "9", "11", "0"], avroh: ["0", "11", "9", "6", "4", "1", "0"], pakad: ["11", "1", "4", "6", "4", "1", "0"], vadi: 4, samvadi: 11, jati: "Shadav-Shadav", time: "Dusk", notes: "Komal Re and tivra Ma (Marwa ang) combined with shuddha Ni/Dha (Kalyan ang); Pa is varjit (omitted); dusk raga, often confused with plain Marwa or Yaman because the swar set overlaps heavily \u2014 distinguish by the dropped Pa and the characteristic Re_komal-Ga-Ma_tivra pakad." },
  { name: "Kedar", thaat: "Kalyan", aroh: ["0", "5", "7", "9", "0"], avroh: ["0", "11", "9", "7", "6", "5", "4", "2", "0"], pakad: ["0", "5", "7", "9", "7", "5", "4", "0"], vadi: 5, samvadi: 0, jati: "Shadav-Sampurna", time: "Night", notes: "Uses both shuddha and tivra Ma; Re/Ga/Ni weak or absent ascending." },];

export interface Raga {
  id: string;
  name: string;
  thaat: string;
  /** resolved, semitones from madhya Sa (negative = mandra, ≥12 = taar) */
  aroh: number[];
  avroh: number[];
  pakad: number[];
  /** pitch classes allowed going up / coming down */
  upSet: Set<number>;
  downSet: Set<number>;
  vadi: number;
  samvadi: number;
  jati: string;
  time: string;
  notes: string;
}

const pc = (n: number) => ((n % 12) + 12) % 12;

function parse(tok: string) {
  return { s: Number(tok.replace("L", "")), lower: tok.endsWith("L") };
}

/** Ascending line ending on taar Sa: walk backwards, each note just below the next. */
export function resolveAroh(raw: string[]): number[] {
  const out: number[] = new Array(raw.length);
  const toks = raw.map(parse);
  let next = toks[toks.length - 1].s === 0 ? 12 : toks[toks.length - 1].s;
  out[raw.length - 1] = next;
  for (let i = raw.length - 2; i >= 0; i--) {
    let v = toks[i].s;
    while (v + 12 < next) v += 12;
    while (v >= next) v -= 12;
    out[i] = v;
    next = v;
  }
  return out;
}

/** Descending line from taar Sa: each note just below the previous. */
export function resolveAvroh(raw: string[]): number[] {
  const toks = raw.map(parse);
  let prev = toks[0].s === 0 ? 12 : toks[0].s;
  const out = [prev];
  for (let i = 1; i < toks.length; i++) {
    let v = toks[i].s;
    while (v < prev - 12) v += 12;
    while (v >= prev) v -= 12;
    out.push(v);
    prev = v;
  }
  return out;
}

/** A phrase: start low for Pa/Dha/Ni openings, then always the nearest octave. */
export function resolvePhrase(raw: string[]): number[] {
  const toks = raw.map(parse);
  let prev = toks[0].s >= 7 ? toks[0].s - 12 : toks[0].s;
  const out = [prev];
  for (let i = 1; i < toks.length; i++) {
    const { s, lower } = toks[i];
    let best = s;
    for (const cand of [s - 24, s - 12, s, s + 12, s + 24]) if (Math.abs(cand - prev) < Math.abs(best - prev)) best = cand;
    if (lower && best >= prev) best -= 12;
    out.push(best);
    prev = best;
  }
  return out;
}

export const RAGAS: Raga[] = RAGA_DATA.map((r) => {
  const aroh = resolveAroh(r.aroh);
  const avroh = resolveAvroh(r.avroh);
  return {
    id: r.name.toLowerCase().replace(/\s+/g, "-"),
    name: r.name,
    thaat: r.thaat,
    aroh,
    avroh,
    pakad: resolvePhrase(r.pakad),
    upSet: new Set(aroh.map(pc)),
    downSet: new Set(avroh.map(pc)),
    vadi: r.vadi,
    samvadi: r.samvadi,
    jati: r.jati,
    time: r.time,
    notes: r.notes,
  };
});

export const ragaById = (id: string) => RAGAS.find((r) => r.id === id) ?? RAGAS[0];

/** Every allowed note in [lo, hi], ascending (by aroh rules) or descending (by avroh rules). */
export function ladder(raga: Raga, lo: number, hi: number, dir: "up" | "down"): number[] {
  const set = dir === "up" ? raga.upSet : raga.downSet;
  const out: number[] = [];
  for (let n = lo; n <= hi; n++) if (set.has(pc(n))) out.push(n);
  return dir === "up" ? out : out.reverse();
}

/** Short sargam label (app convention: lowercase komal, m = tivra Ma). */
const SHORT = ["S", "r", "R", "g", "G", "M", "m", "P", "d", "D", "n", "N"];
const NAME = ["Sa", "re", "Re", "ga", "Ga", "Ma", "Ma'", "Pa", "dha", "Dha", "ni", "Ni"];
const DEV = ["सा", "रे॒", "रे", "ग॒", "ग", "म", "म॑", "प", "ध॒", "ध", "नि॒", "नि"];

export function noteShort(n: number) {
  return SHORT[pc(n)];
}
export function noteName(n: number) {
  return NAME[pc(n)];
}
export function noteDev(n: number) {
  return DEV[pc(n)];
}
export function noteOctave(n: number) {
  return Math.floor(n / 12);
}
/** "Ṇ" style text: dot below for mandra, dot above for taar. */
export function noteText(n: number) {
  const o = noteOctave(n);
  return SHORT[pc(n)] + (o < 0 ? "̣" : o > 0 ? "̇" : "");
}
