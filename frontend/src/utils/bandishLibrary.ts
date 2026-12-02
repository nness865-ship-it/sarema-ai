/** Ch.32: saved bandish compositions from the Bandish Maker — a richer
 * shape than the generic NamedText store since a composition carries raga/
 * taal/laya context and two named sections (sthayi/antara) with their own
 * lyrics, not just one block of text. The learner owns everything saved
 * here; nothing is uploaded anywhere. */
export interface SavedBandish {
  id: string;
  name: string;
  raga: string;
  taal: string;
  bpm: number;
  sthayiNotation: string;
  sthayiLyrics: string;
  antaraNotation: string;
  antaraLyrics: string;
  createdAt: number;
  updatedAt: number;
}

const KEY = "sarema:bandishes";

export function loadBandishes(): SavedBandish[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function persist(items: SavedBandish[]): SavedBandish[] {
  try {
    localStorage.setItem(KEY, JSON.stringify(items));
  } catch {
    // best-effort only
  }
  return items;
}

export function saveBandish(entry: SavedBandish): SavedBandish[] {
  const existing = loadBandishes().filter((b) => b.id !== entry.id);
  return persist([...existing, entry].sort((a, b) => b.updatedAt - a.updatedAt));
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
