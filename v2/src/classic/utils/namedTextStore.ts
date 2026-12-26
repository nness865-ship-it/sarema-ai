/** A named, tagged piece of plain text a learner saved from some editor —
 * stored as the text itself (Ch.6: keep the plain text available, not just
 * a parsed structure), so loading one re-parses it exactly like anything
 * freshly typed. Shared shape for every Riyaz Studio editor that saves
 * things this way (swara phrases, bol compositions, ...): same fields,
 * same localStorage-backed CRUD, different storage key per editor.
 *
 * Browser-local for now, like the rhythm engine's saved shapes — accounts
 * exist but per-user backend storage for saved items is a later slice, not
 * silently assumed here. */
import { reportSaveFailure } from "./saveFeedback";

export interface NamedText {
  id: string;
  name: string;
  tags: string[];
  text: string;
  createdAt: number;
  updatedAt: number;
}

export interface NamedTextStore {
  load(): NamedText[];
  save(entry: NamedText): NamedText[];
  delete(id: string): NamedText[];
  duplicate(id: string): NamedText[];
}

export function createNamedTextStore(storageKey: string): NamedTextStore {
  function load(): NamedText[] {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  function persist(items: NamedText[]): NamedText[] {
    try {
      localStorage.setItem(storageKey, JSON.stringify(items));
    } catch (err) {
      // Ch.52: a save failure must be visible, never silent.
      reportSaveFailure(err instanceof Error ? err.message : "Couldn't save — your browser's local storage may be full.");
    }
    return items;
  }

  function save(entry: NamedText): NamedText[] {
    const existing = load().filter((p) => p.id !== entry.id);
    return persist([...existing, entry].sort((a, b) => b.updatedAt - a.updatedAt));
  }

  function del(id: string): NamedText[] {
    return persist(load().filter((p) => p.id !== id));
  }

  function duplicate(id: string): NamedText[] {
    const items = load();
    const source = items.find((p) => p.id === id);
    if (!source) return items;
    const now = Date.now();
    const copy: NamedText = { ...source, id: crypto.randomUUID(), name: `${source.name} (copy)`, createdAt: now, updatedAt: now };
    return persist([...items, copy].sort((a, b) => b.updatedAt - a.updatedAt));
  }

  return { load, save, delete: del, duplicate };
}
