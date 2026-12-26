import type { TaalDef } from "../types/analysis";
import type { SlotRole } from "./customTaals";
import type { PhraseItem } from "./sargamPhrase";
import { emptyRest } from "./musicModel";

/** One consistent internal time unit for every mode, instead of
 * floating-point seconds — chosen for clean division by 2, 3, 4, 6, 8, 12
 * and 16, which covers halves/quarters/triplets and the densities this app
 * actually uses. Seconds are only ever derived from this at the very last
 * step, for scheduling actual audio. */
export const TICKS_PER_MATRA = 48;

export type RhythmMode = "automatic" | "uniform" | "manual" | "custom";

export interface PhraseMatra {
  role: SlotRole;
  /** The items (notes/rests) that start within this matra, in order —
   * still the unit the grid renders and Manual mode lets the learner move
   * between matras. */
  items: PhraseItem[];
}

export interface PlacedNote {
  item: PhraseItem;
  tickStart: number;
  tickDuration: number;
  /** 1-indexed matra position within its avartan (Ch.6's taal-cycle
   * position field) — not just the 0-indexed matra array slot. */
  taalCyclePosition: number;
}

export interface FitResult {
  mode: RhythmMode;
  matras: PhraseMatra[];
  notes: PlacedNote[];
  warnings: string[];
}

function roleForMatraNumber(taal: TaalDef, matraNumber: number): SlotRole {
  if (matraNumber === 1) return "sam";
  if (taal.taali.includes(matraNumber)) return "taali";
  if (taal.khali.includes(matraNumber)) return "khali";
  return "none";
}

/** Splits one matra's own tick budget among its items by weight (1 +
 * tiedExtra each) rather than equally, so a tied/sustained note actually
 * sounds longer instead of just being drawn with a tie mark. Largest-
 * remainder rounding keeps every matra's shares summing to exactly its
 * tick budget, since ticks are integers. */
function splitByWeight(items: PhraseItem[], totalTicks: number): number[] {
  if (items.length === 0) return [];
  const weights = items.map((it) => 1 + it.tiedExtra);
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  const raw = weights.map((w) => (w / totalWeight) * totalTicks);
  const floors = raw.map(Math.floor);
  let remainder = totalTicks - floors.reduce((a, b) => a + b, 0);
  const order = raw
    .map((v, i) => ({ i, frac: v - floors[i] }))
    .sort((a, b) => b.frac - a.frac);
  const durations = [...floors];
  for (let k = 0; k < remainder && k < order.length; k++) durations[order[k].i] += 1;
  remainder -= Math.min(remainder, order.length);
  return durations;
}

function matrasToNotes(matras: PhraseMatra[], taalMatras: number): PlacedNote[] {
  const notes: PlacedNote[] = [];
  matras.forEach((m, mi) => {
    const durations = splitByWeight(m.items, TICKS_PER_MATRA);
    let t = mi * TICKS_PER_MATRA;
    const taalCyclePosition = (mi % taalMatras) + 1;
    m.items.forEach((item, ii) => {
      notes.push({ item, tickStart: t, tickDuration: durations[ii], taalCyclePosition });
      t += durations[ii];
    });
  });
  return notes;
}

function emptyResult(mode: RhythmMode): FitResult {
  return { mode, matras: [], notes: [], warnings: [] };
}

/** Even redistribution, grid-aligned: every note starts exactly on some
 * matra's boundary. More items than matras packs several into one beat;
 * fewer stretches through held rests. This is the engine's proposed
 * mapping — it's always shown in the grid for review before anything
 * plays, never applied to produce sound on its own. */
export function fitAutomatic(items: PhraseItem[], taal: TaalDef, avartans: number): FitResult {
  const cycles = Math.max(1, avartans);
  const totalMatras = taal.matras * cycles;
  if (items.length === 0 || totalMatras <= 0) return emptyResult("automatic");

  const base = Math.floor(items.length / totalMatras);
  const extra = items.length % totalMatras;

  const matras: PhraseMatra[] = [];
  let idx = 0;
  for (let i = 0; i < totalMatras; i++) {
    const count = base + (i < extra ? 1 : 0);
    const matraItems = count === 0 ? [emptyRest()] : items.slice(idx, idx + count);
    idx += count;
    matras.push({ role: roleForMatraNumber(taal, (i % taal.matras) + 1), items: matraItems });
  }
  return { mode: "automatic", matras, notes: matrasToNotes(matras, taal.matras), warnings: validate(matras, taal) };
}

/** True equal-time spacing: every item (weighted by its ties) gets a
 * duration proportional to its weight out of the WHOLE phrase's ticks,
 * ignoring the matra grid entirely — so with an uneven item count a note
 * can start partway through a matra rather than snapping to its boundary.
 * This is the literal "equal spacing" the rhythm engine offers alongside
 * Automatic's grid-aligned proposal. */
export function fitUniform(items: PhraseItem[], taal: TaalDef, avartans: number): FitResult {
  const cycles = Math.max(1, avartans);
  const totalMatras = taal.matras * cycles;
  const totalTicks = totalMatras * TICKS_PER_MATRA;
  if (items.length === 0 || totalMatras <= 0) return emptyResult("uniform");

  const durations = splitByWeight(items, totalTicks);
  const notes: PlacedNote[] = [];
  let t = 0;
  items.forEach((item, i) => {
    const taalCyclePosition = (Math.min(totalMatras - 1, Math.floor(t / TICKS_PER_MATRA)) % taal.matras) + 1;
    notes.push({ item, tickStart: t, tickDuration: durations[i], taalCyclePosition });
    t += durations[i];
  });

  // The grid still needs a per-matra view to render and for Manual mode to
  // start from — bucket each note under the matra its start tick falls in.
  const matras: PhraseMatra[] = Array.from({ length: totalMatras }, (_, i) => ({
    role: roleForMatraNumber(taal, (i % taal.matras) + 1),
    items: [] as PhraseItem[],
  }));
  for (const note of notes) {
    const mi = Math.min(totalMatras - 1, Math.floor(note.tickStart / TICKS_PER_MATRA));
    matras[mi].items.push(note.item);
  }
  matras.forEach((m) => {
    if (m.items.length === 0) m.items.push(emptyRest());
  });

  return { mode: "uniform", matras, notes, warnings: validate(matras, taal) };
}


/** Moves one item from one matra to another (Manual mode) — the learner's
 * own override on top of whatever Automatic/Uniform/Custom proposed. */
export function moveItem(matras: PhraseMatra[], fromMatra: number, itemIndex: number, toMatra: number): PhraseMatra[] {
  if (fromMatra === toMatra) return matras;
  const next = matras.map((m) => ({ role: m.role, items: [...m.items] }));
  const [moved] = next[fromMatra].items.splice(itemIndex, 1);
  if (!moved) return matras;
  if (next[fromMatra].items.length === 0) next[fromMatra].items.push(emptyRest());
  // A matra that was holding only a placeholder rest gets replaced, not
  // appended to, so moving a note in doesn't leave a stray "—" beside it.
  if (next[toMatra].items.length === 1 && next[toMatra].items[0].short === null && next[toMatra].items[0].tiedExtra === 0) {
    next[toMatra].items = [moved];
  } else {
    next[toMatra].items.push(moved);
  }
  return next;
}

export function matrasToFitResult(matras: PhraseMatra[], taalMatras: number): FitResult {
  return { mode: "manual", matras, notes: matrasToNotes(matras, taalMatras), warnings: [] };
}

/** The reusable "shape" of a fit — how many items land in each matra — so
 * a learner can save one arrangement and apply it to a different phrase of
 * roughly the same length later, instead of rebuilding it by hand. */
export type CustomTemplate = { name: string; taalName: string; counts: number[] };

const TEMPLATES_KEY = "sarema:rhythm_templates";

export function loadTemplates(): CustomTemplate[] {
  try {
    const raw = localStorage.getItem(TEMPLATES_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveTemplate(template: CustomTemplate): CustomTemplate[] {
  const existing = loadTemplates().filter((t) => t.name !== template.name);
  const next = [...existing, template];
  try {
    localStorage.setItem(TEMPLATES_KEY, JSON.stringify(next));
  } catch {
    // best-effort only
  }
  return next;
}

export function deleteTemplate(name: string): CustomTemplate[] {
  const next = loadTemplates().filter((t) => t.name !== name);
  try {
    localStorage.setItem(TEMPLATES_KEY, JSON.stringify(next));
  } catch {
    // best-effort only
  }
  return next;
}

export function templateFromMatras(name: string, taalName: string, matras: PhraseMatra[]): CustomTemplate {
  // Counts every item per matra, rests included — a matra deliberately
  // left as a single rest is still one slot in the shape, so applying the
  // template back to the exact same phrase round-trips without a spurious
  // rescale warning.
  return { name, taalName, counts: matras.map((m) => m.items.length) };
}

/** Applies a saved shape to a (possibly different-length) phrase. If the
 * phrase has exactly as many items as the template expects, the shape is
 * used exactly; otherwise it's scaled proportionally and the caller is
 * told so via `warnings` rather than silently reinterpreting the template. */
export function fitCustom(items: PhraseItem[], taal: TaalDef, avartans: number, template: CustomTemplate): FitResult {
  const cycles = Math.max(1, avartans);
  const totalMatras = taal.matras * cycles;
  if (items.length === 0 || totalMatras <= 0) return emptyResult("custom");

  const warnings: string[] = [];
  let counts = template.counts;
  if (counts.length !== totalMatras) {
    warnings.push(
      `"${template.name}" was saved for ${counts.length} matras; this phrase spans ${totalMatras}, so the shape was stretched to fit.`
    );
    counts = resample(counts, totalMatras);
  }
  const templateTotal = counts.reduce((a, b) => a + b, 0);
  if (templateTotal !== items.length) {
    warnings.push(
      `"${template.name}"'s shape expects ${templateTotal} notes; this phrase has ${items.length}, so counts were rescaled to match.`
    );
    counts = rescaleCounts(counts, items.length);
  }

  const matras: PhraseMatra[] = [];
  let idx = 0;
  for (let i = 0; i < totalMatras; i++) {
    const count = counts[i] ?? 0;
    const matraItems = count === 0 ? [emptyRest()] : items.slice(idx, idx + count);
    idx += count;
    matras.push({ role: roleForMatraNumber(taal, (i % taal.matras) + 1), items: matraItems });
  }
  // Anything left over because the template under-counted stays attached
  // to the final matra rather than being silently dropped.
  if (idx < items.length) matras[matras.length - 1].items.push(...items.slice(idx));

  return {
    mode: "custom",
    matras,
    notes: matrasToNotes(matras, taal.matras),
    warnings: [...warnings, ...validate(matras, taal)],
  };
}

function resample(counts: number[], targetLength: number): number[] {
  return Array.from({ length: targetLength }, (_, i) => counts[Math.floor((i * counts.length) / targetLength)] ?? 0);
}

function rescaleCounts(counts: number[], targetTotal: number): number[] {
  const total = counts.reduce((a, b) => a + b, 0) || 1;
  const scaled = counts.map((c) => (c / total) * targetTotal);
  const floors = scaled.map(Math.floor);
  let remainder = targetTotal - floors.reduce((a, b) => a + b, 0);
  const order = scaled.map((v, i) => ({ i, frac: v - floors[i] })).sort((a, b) => b.frac - a.frac);
  const result = [...floors];
  for (let k = 0; k < remainder && k < order.length; k++) result[order[k].i] += 1;
  return result;
}

/** Plain-language flags for anything musically worth a second look — never
 * a hard error, since the learner's own judgment stays in charge. */
function validate(matras: PhraseMatra[], taal: TaalDef): string[] {
  const warnings: string[] = [];
  for (let i = 0; i < matras.length; i++) {
    const m = matras[i];
    const hasTieIntoNext = m.items.some((it) => it.tiedExtra > 0);
    const matraNumber = (i % taal.matras) + 1;
    if (hasTieIntoNext && matraNumber === taal.matras && i + 1 < matras.length) {
      warnings.push(`A held note in matra ${i + 1} rings across the sam of the next avartan.`);
    }
  }
  return warnings;
}
