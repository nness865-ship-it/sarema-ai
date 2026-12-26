/** Ch.42: post-session reflection — short, optional, private-by-default
 * prompts after a practice/rehearsal session. This is a reflective aid for
 * the learner's own judgment, never an automated verdict: nothing here
 * scores or analyzes the answers, and nothing leaves the device (there's
 * no sharing feature in this app at all yet, so "private by default" is
 * simply "stays in this browser's storage"). */
import { reportSaveFailure } from "./saveFeedback";

export interface Reflection {
  id: string;
  context: string;
  stable: string;
  needsAttention: string;
  nextTime: string;
  createdAt: number;
}

const KEY = "sarema:reflections";

export function loadReflections(): Reflection[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function addReflection(context: string, stable: string, needsAttention: string, nextTime: string): Reflection[] {
  const entry: Reflection = { id: crypto.randomUUID(), context, stable, needsAttention, nextTime, createdAt: Date.now() };
  const items = [...loadReflections(), entry];
  try {
    localStorage.setItem(KEY, JSON.stringify(items));
  } catch (err) {
    reportSaveFailure(err instanceof Error ? err.message : "Couldn't save — your browser's local storage may be full.");
  }
  return items;
}

export function deleteReflection(id: string): Reflection[] {
  const items = loadReflections().filter((r) => r.id !== id);
  try {
    localStorage.setItem(KEY, JSON.stringify(items));
  } catch (err) {
    reportSaveFailure(err instanceof Error ? err.message : "Couldn't save — your browser's local storage may be full.");
  }
  return items;
}
