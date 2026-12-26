/**
 * Taal library — the single source of truth for every rhythm tool.
 * Thekas are only given where they were verified in v1 (sourced from
 * tabla reference material); others fall back to a sam/taali/khali accent
 * pattern rather than an invented theka.
 */

export interface Taal {
  id: string;
  name: string;
  matras: number;
  /** matras per vibhag (clap section) */
  vibhags: number[];
  /** 1-indexed matras that are clapped (taali); matra 1 is sam */
  taali: number[];
  /** 1-indexed matras that are waved (khali) */
  khali: number[];
  /** verified theka, one bol per matra, or null */
  bols: string[] | null;
  /** usual tempo range in BPM (matras per minute) */
  laya: { min: number; typical: number; max: number };
  /** several strokes in one matra (from the Taal Maker), played evenly across the beat */
  strokes?: (string | null)[][];
  /** made by you in the Taal Maker */
  custom?: boolean;
}

export const TAALS: Taal[] = [
  {
    id: "teentaal", name: "Teentaal", matras: 16, vibhags: [4, 4, 4, 4], taali: [1, 5, 13], khali: [9],
    bols: ["dha", "dhin", "dhin", "dha", "dha", "dhin", "dhin", "dha", "dha", "tin", "tin", "ta", "ta", "dhin", "dhin", "dha"],
    laya: { min: 30, typical: 120, max: 400 },
  },
  {
    id: "ektaal", name: "Ektaal", matras: 12, vibhags: [2, 2, 2, 2, 2, 2], taali: [1, 5, 9, 11], khali: [3, 7],
    bols: null, laya: { min: 15, typical: 60, max: 300 },
  },
  {
    id: "jhaptaal", name: "Jhaptaal", matras: 10, vibhags: [2, 3, 2, 3], taali: [1, 3, 8], khali: [6],
    bols: ["dhi", "na", "dhi", "dhi", "na", "ti", "na", "dhi", "dhi", "na"],
    laya: { min: 40, typical: 100, max: 280 },
  },
  {
    id: "rupak", name: "Rupak", matras: 7, vibhags: [3, 2, 2], taali: [4, 6], khali: [1],
    bols: ["tin", "tin", "na", "dhi", "na", "dhi", "na"], laya: { min: 50, typical: 110, max: 260 },
  },
  {
    id: "dadra", name: "Dadra", matras: 6, vibhags: [3, 3], taali: [1], khali: [4],
    bols: ["dha", "dhi", "na", "dha", "tu", "na"], laya: { min: 80, typical: 160, max: 360 },
  },
  {
    id: "keharwa", name: "Keharwa", matras: 8, vibhags: [4, 4], taali: [1], khali: [5],
    bols: ["dha", "ge", "na", "ti", "na", "ka", "dhi", "na"], laya: { min: 80, typical: 150, max: 360 },
  },
  {
    id: "deepchandi", name: "Deepchandi", matras: 14, vibhags: [3, 4, 3, 4], taali: [1, 4, 11], khali: [8],
    bols: null, laya: { min: 40, typical: 90, max: 200 },
  },
  {
    id: "chautaal", name: "Chautaal", matras: 12, vibhags: [2, 2, 2, 2, 2, 2], taali: [1, 5, 9, 11], khali: [3, 7],
    bols: null, laya: { min: 40, typical: 100, max: 280 },
  },
  {
    id: "tilwada", name: "Tilwada", matras: 16, vibhags: [4, 4, 4, 4], taali: [1, 5, 13], khali: [9],
    bols: null, laya: { min: 20, typical: 45, max: 90 },
  },
  {
    id: "jhoomra", name: "Jhoomra", matras: 14, vibhags: [3, 4, 3, 4], taali: [1, 4, 11], khali: [8],
    bols: null, laya: { min: 15, typical: 40, max: 80 },
  },
];

/** A Taal Maker composition (matras with sam/taali/khali roles and strokes) as a Taal. */
export interface MakerTaal {
  id: string;
  name: string;
  matras: { role: "sam" | "taali" | "khali" | "none"; strokes: { bol: string | null }[] }[];
}

export function fromMaker(m: MakerTaal): Taal | null {
  const n = m.matras.length;
  if (n < 2) return null;
  const starts = m.matras.map((x, i) => (i === 0 || x.role !== "none" ? i + 1 : 0)).filter(Boolean);
  const vibhags = starts.map((st, i) => (starts[i + 1] ?? n + 1) - st);
  const taali = m.matras.map((x, i) => (x.role === "sam" || x.role === "taali" || i === 0 ? i + 1 : 0)).filter((v) => v && m.matras[v - 1].role !== "khali");
  const khali = m.matras.map((x, i) => (x.role === "khali" ? i + 1 : 0)).filter(Boolean);
  const strokes = m.matras.map((x) => x.strokes.map((st) => st.bol));
  const hasBols = strokes.some((st) => st.some(Boolean));
  return {
    id: `custom:${m.id}`,
    name: m.name || "Untitled taal",
    matras: n,
    vibhags,
    taali,
    khali,
    bols: hasBols ? strokes.map((st) => st.find(Boolean) ?? null).map((b, i) => b ?? (khali.includes(i + 1) ? "tin" : "ta")) : null,
    strokes: hasBols ? strokes : undefined,
    laya: { min: 20, typical: 100, max: 400 },
    custom: true,
  };
}

const MAKER_KEY = "sarema:custom_taals";

/** Taals you made in the Taal Maker, read fresh so new ones show up at once. */
export function customTaals(): Taal[] {
  try {
    const raw = JSON.parse(localStorage.getItem(MAKER_KEY) ?? "[]");
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((r) => r && typeof r.id === "string" && Array.isArray(r.matras))
      .map((r) => fromMaker(r as MakerTaal))
      .filter((t): t is Taal => !!t);
  } catch {
    return [];
  }
}

export function allTaals(): Taal[] {
  return [...TAALS, ...customTaals()];
}

export function taalById(id: string): Taal {
  return allTaals().find((t) => t.id === id) ?? TAALS[0];
}

export type MatraKind = "sam" | "taali" | "khali" | "matra";

export function matraKind(taal: Taal, matra: number): MatraKind {
  // Rupak is the classic exception: its first matra is khali, and it is still sam.
  if (taal.khali.includes(matra)) return "khali";
  if (matra === 1) return "sam";
  if (taal.taali.includes(matra)) return "taali";
  return "matra";
}

/** Fallback strokes when a taal has no verified theka. */
const FALLBACK_BOL: Record<MatraKind, string> = { sam: "dha", taali: "dhin", khali: "tin", matra: "ta" };

export function bolForMatra(taal: Taal, matra: number): string {
  return taal.bols?.[matra - 1] ?? FALLBACK_BOL[matraKind(taal, matra)];
}

export function accentGain(taal: Taal, matra: number): number {
  if (matra === 1) return 1;
  const k = matraKind(taal, matra);
  return k === "taali" ? 0.85 : k === "khali" ? 0.65 : 0.72;
}

/** 1-indexed matra numbers where each vibhag starts. */
export function vibhagStarts(taal: Taal): number[] {
  const starts: number[] = [];
  let m = 1;
  for (const len of taal.vibhags) {
    starts.push(m);
    m += len;
  }
  return starts;
}

/** Clap-mark for a vibhag start: "X" sam, "0" khali, otherwise the taali count. */
export function vibhagMark(taal: Taal, matra: number): string {
  const kind = matraKind(taal, matra);
  if (matra === 1 && kind !== "khali") return "X";
  if (kind === "khali") return "0";
  const order = taal.taali.filter((m) => m !== 1 || matraKind(taal, 1) === "sam").indexOf(matra);
  return String(order + 1);
}

export type Laya = "vilambit" | "madhya" | "drut";

export function layaName(bpm: number): Laya {
  return bpm < 70 ? "vilambit" : bpm < 160 ? "madhya" : "drut";
}
