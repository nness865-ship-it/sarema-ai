/** Ch.32: saved bandish compositions from the Bandish Maker — a richer
 * shape than the generic NamedText store since a composition carries raga/
 * taal/laya context and two named sections (sthayi/antara) with their own
 * lyrics, not just one block of text. The learner owns everything saved
 * here; nothing is uploaded anywhere. */
export interface BandishVersion {
  savedAt: number;
  sthayiNotation: string;
  sthayiLyrics: string;
  antaraNotation: string;
  antaraLyrics: string;
}

export interface SavedBandish {
  id: string;
  name: string;
  tags: string[];
  raga: string;
  taal: string;
  bpm: number;
  sthayiNotation: string;
  sthayiLyrics: string;
  antaraNotation: string;
  antaraLyrics: string;
  createdAt: number;
  updatedAt: number;
  /** Ch.52: a rolling history of earlier drafts, oldest dropped past
   * MAX_VERSIONS, so an earlier draft isn't lost when the learner keeps
   * editing - this is a simple snapshot list, not a full diff/branch
   * system, which is more than this app's single-editor workflow needs. */
  history?: BandishVersion[];
}

const KEY = "sarema:bandishes";
const MAX_VERSIONS = 8;

export class SaveError extends Error {}

export function loadBandishes(): SavedBandish[] {
  try {
    const raw = localStorage.getItem(KEY);
    const items: SavedBandish[] = raw ? JSON.parse(raw) : [];
    return items.map((b) => ({ ...b, tags: b.tags ?? [], history: b.history ?? [] }));
  } catch {
    return [];
  }
}

function persist(items: SavedBandish[]): SavedBandish[] {
  try {
    localStorage.setItem(KEY, JSON.stringify(items));
  } catch (err) {
    // Ch.52: a save's failure must be visible, not silently swallowed -
    // the caller (BandishMaker) catches this and shows it to the learner.
    throw new SaveError(err instanceof Error ? err.message : "Couldn't save - your browser's local storage may be full.");
  }
  return items;
}

export function saveBandish(entry: SavedBandish): SavedBandish[] {
  const existing = loadBandishes();
  const prior = existing.find((b) => b.id === entry.id);
  const history = prior
    ? [
        ...(prior.history ?? []),
        {
          savedAt: prior.updatedAt,
          sthayiNotation: prior.sthayiNotation,
          sthayiLyrics: prior.sthayiLyrics,
          antaraNotation: prior.antaraNotation,
          antaraLyrics: prior.antaraLyrics,
        },
      ].slice(-MAX_VERSIONS)
    : [];
  const withHistory: SavedBandish = { ...entry, history };
  const rest = existing.filter((b) => b.id !== entry.id);
  return persist([...rest, withHistory].sort((a, b) => b.updatedAt - a.updatedAt));
}

export function restoreBandishVersion(id: string, version: BandishVersion): SavedBandish[] {
  const items = loadBandishes();
  const target = items.find((b) => b.id === id);
  if (!target) return items;
  const now = Date.now();
  const restored: SavedBandish = {
    ...target,
    sthayiNotation: version.sthayiNotation,
    sthayiLyrics: version.sthayiLyrics,
    antaraNotation: version.antaraNotation,
    antaraLyrics: version.antaraLyrics,
    updatedAt: now,
    history: [...(target.history ?? []), { savedAt: target.updatedAt, sthayiNotation: target.sthayiNotation, sthayiLyrics: target.sthayiLyrics, antaraNotation: target.antaraNotation, antaraLyrics: target.antaraLyrics }].slice(-MAX_VERSIONS),
  };
  const rest = items.filter((b) => b.id !== id);
  return persist([...rest, restored].sort((a, b) => b.updatedAt - a.updatedAt));
}

export function deleteBandish(id: string): SavedBandish[] {
  return persist(loadBandishes().filter((b) => b.id !== id));
}

export function duplicateBandish(id: string): SavedBandish[] {
  const items = loadBandishes();
  const source = items.find((b) => b.id === id);
  if (!source) return items;
  const now = Date.now();
  const copy: SavedBandish = { ...source, id: crypto.randomUUID(), name: `${source.name} (copy)`, createdAt: now, updatedAt: now };
  return persist([...items, copy].sort((a, b) => b.updatedAt - a.updatedAt));
}
