/** Ch.41: a simple repertoire checklist — which bandishes/ragas a learner
 * is preparing, a tempo target, free-text notes, and a log of takes over
 * time. Takes are NOT audio: there's no durable audio-blob storage in this
 * app, so a "take" here is the learner's own timestamped note about a
 * practice attempt (what felt right, what to fix) rather than a recording
 * — recording itself happens in Karaoke Riyaz or the Analyze tool, and the
 * learner logs how it went here. Never auto-ranked good/bad, per spec. */
import { reportSaveFailure } from "./saveFeedback";

export interface RepertoireTake {
  id: string;
  createdAt: number;
  note: string;
}

export interface RepertoireItem {
  id: string;
  bandishName: string;
  raga: string;
  taal: string;
  tempoTargetBpm: number;
  notes: string;
  takes: RepertoireTake[];
  createdAt: number;
  updatedAt: number;
}

const KEY = "sarema:repertoire";

export function loadRepertoire(): RepertoireItem[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function persist(items: RepertoireItem[]): RepertoireItem[] {
  try {
    localStorage.setItem(KEY, JSON.stringify(items));
  } catch (err) {
    reportSaveFailure(err instanceof Error ? err.message : "Couldn't save — your browser's local storage may be full.");
  }
  return items;
}

export function saveRepertoireItem(entry: RepertoireItem): RepertoireItem[] {
  const existing = loadRepertoire().filter((r) => r.id !== entry.id);
  return persist([...existing, entry].sort((a, b) => b.updatedAt - a.updatedAt));
}

export function deleteRepertoireItem(id: string): RepertoireItem[] {
  return persist(loadRepertoire().filter((r) => r.id !== id));
}

export function addTake(itemId: string, note: string): RepertoireItem[] {
  const items = loadRepertoire();
  const item = items.find((r) => r.id === itemId);
  if (!item) return items;
  item.takes = [...item.takes, { id: crypto.randomUUID(), createdAt: Date.now(), note }];
  item.updatedAt = Date.now();
  return persist(items);
}

export function deleteTake(itemId: string, takeId: string): RepertoireItem[] {
  const items = loadRepertoire();
  const item = items.find((r) => r.id === itemId);
  if (!item) return items;
  item.takes = item.takes.filter((t) => t.id !== takeId);
  return persist(items);
}
