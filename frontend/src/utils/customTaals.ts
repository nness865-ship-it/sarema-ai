import { reportSaveFailure } from "./saveFeedback";
import type { BolName } from "./tablaBols";

export type SlotRole = "sam" | "taali" | "khali" | "none";

/** One bol within a matra — a matra can hold more than one when the
 * composition compresses several strokes into a single beat's duration
 * (laykari/tuplets), e.g. a kaida where later avartans fit 5, 6, or 7
 * strokes into the same matra instead of 1. */
export interface SubStroke {
  bol: BolName | null;
}

export const MAX_DENSITY = 8;

export interface TaalMatra {
  role: SlotRole;
  /** Always at least one entry; more than one means this matra is
   * subdivided and its strokes share the matra's duration evenly. */
  strokes: SubStroke[];
}

export interface CustomTaal {
  id: string;
  name: string;
  matras: TaalMatra[];
}

const KEY = "sarema:custom_taals";

/** Reads either the current {matras} shape or the older flat {slots} shape
 * (one bol per matra, no density) saved before tuplet support existed. */
function migrateTaal(raw: unknown): CustomTaal | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== "string" || typeof r.name !== "string") return null;

  if (Array.isArray(r.matras)) {
    const matras = r.matras
      .map((m) => migrateMatra(m))
      .filter((m): m is TaalMatra => m !== null);
    return { id: r.id, name: r.name, matras };
  }
  if (Array.isArray(r.slots)) {
    const matras = r.slots.map((s: { bol: BolName | null; role?: SlotRole }) => ({
      role: s.role ?? ("none" as SlotRole),
      strokes: [{ bol: s.bol ?? null }],
    }));
    return { id: r.id, name: r.name, matras };
  }
  return null;
}

function migrateMatra(raw: unknown): TaalMatra | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const role = (["sam", "taali", "khali", "none"].includes(r.role as string) ? r.role : "none") as SlotRole;
  if (Array.isArray(r.strokes) && r.strokes.length > 0) {
    return { role, strokes: r.strokes as SubStroke[] };
  }
  return { role, strokes: [{ bol: null }] };
}

export function loadCustomTaals(): CustomTaal[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(migrateTaal).filter((t): t is CustomTaal => t !== null);
  } catch {
    return [];
  }
}

export function saveCustomTaals(taals: CustomTaal[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(taals));
  } catch (err) {
    reportSaveFailure(err instanceof Error ? err.message : "Couldn't save — your browser's local storage may be full.");
  }
}

export function makeEmptyMatras(count: number): TaalMatra[] {
  return Array.from({ length: count }, (_, i) => ({
    role: i === 0 ? ("sam" as SlotRole) : ("none" as SlotRole),
    strokes: [{ bol: null }],
  }));
}

export function resizeMatras(matras: TaalMatra[], count: number): TaalMatra[] {
  if (count === matras.length) return matras;
  if (count < matras.length) return matras.slice(0, count);
  const extra = makeEmptyMatras(count - matras.length).map((m) => ({ ...m, role: "none" as SlotRole }));
  return [...matras, ...extra];
}

/** Sets how many bols share this matra's duration, keeping existing bols
 * where possible and padding/truncating with empty sub-strokes. */
export function setMatraDensity(matra: TaalMatra, density: number): TaalMatra {
  const clamped = Math.max(1, Math.min(MAX_DENSITY, density));
  const strokes = Array.from({ length: clamped }, (_, i) => matra.strokes[i] ?? { bol: null });
  return { ...matra, strokes };
}
