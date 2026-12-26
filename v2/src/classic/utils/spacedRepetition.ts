/**
 * Ch.31: spaced-repetition memorization for raga pakads, taal thekas, and
 * glossary terms a learner has chosen to memorize — opt-in only (nothing is
 * added here automatically), resurfacing each item right before it would
 * likely be forgotten. A simplified SM-2 (the classic Anki/SuperMemo
 * algorithm): each review grades recall 0-3, growing the interval on a
 * good recall and resetting it on a lapse. No streaks, no loss framing —
 * just a due date per item, and the learner can pause or remove any item,
 * or clear the whole thing, at will.
 */
import { reportSaveFailure } from "./saveFeedback";

export type ItemType = "pakad" | "theka" | "glossary";

export interface SrsItem {
  id: string; // stable key: `${type}:${name}`
  type: ItemType;
  label: string;
  prompt: string;
  answer: string;
  interval: number; // days until next review
  ease: number; // SM-2 ease factor, starts at 2.5
  dueAt: number; // epoch ms
  paused: boolean;
  addedAt: number;
}

const KEY = "sarema:srs_items";
const DAY_MS = 24 * 60 * 60 * 1000;

export function loadSrsItems(): SrsItem[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function persist(items: SrsItem[]): SrsItem[] {
  try {
    localStorage.setItem(KEY, JSON.stringify(items));
  } catch (err) {
    reportSaveFailure(err instanceof Error ? err.message : "Couldn't save — your browser's local storage may be full.");
  }
  return items;
}

export function addSrsItem(type: ItemType, name: string, label: string, prompt: string, answer: string): SrsItem[] {
  const id = `${type}:${name}`;
  const items = loadSrsItems();
  if (items.some((i) => i.id === id)) return items;
  const now = Date.now();
  const item: SrsItem = { id, type, label, prompt, answer, interval: 0, ease: 2.5, dueAt: now, paused: false, addedAt: now };
  return persist([...items, item]);
}

export function removeSrsItem(id: string): SrsItem[] {
  return persist(loadSrsItems().filter((i) => i.id !== id));
}

export function setSrsPaused(id: string, paused: boolean): SrsItem[] {
  return persist(loadSrsItems().map((i) => (i.id === id ? { ...i, paused } : i)));
}

export function dueSrsItems(now = Date.now()): SrsItem[] {
  return loadSrsItems().filter((i) => !i.paused && i.dueAt <= now);
}

/** Grades the most recent review of an item: 0 = forgot it entirely, 1 =
 * hard but recalled, 2 = good, 3 = easy. Reschedules it accordingly. */
export function reviewSrsItem(id: string, grade: 0 | 1 | 2 | 3): SrsItem[] {
  const items = loadSrsItems();
  const now = Date.now();
  return persist(
    items.map((i) => {
      if (i.id !== id) return i;
      if (grade === 0) {
        return { ...i, interval: 0, ease: Math.max(1.3, i.ease - 0.2), dueAt: now + 10 * 60 * 1000 };
      }
      const easeDelta = grade === 1 ? -0.15 : grade === 3 ? 0.15 : 0;
      const ease = Math.max(1.3, i.ease + easeDelta);
      const nextInterval = i.interval === 0 ? 1 : i.interval === 1 ? 3 : Math.round(i.interval * ease);
      return { ...i, interval: nextInterval, ease, dueAt: now + nextInterval * DAY_MS };
    })
  );
}
