import { createNamedTextStore, type NamedText } from "./namedTextStore";
import { reportSaveFailure } from "./saveFeedback";

/** Named, saved generated taans from the taan builder — its own collection,
 * separate from general saved phrases. */
export type SavedTaan = NamedText;

const store = createNamedTextStore("sarema:taans");

export const loadTaans = store.load;
export const saveTaan = store.save;
export const deleteTaan = store.delete;
export const duplicateTaan = store.duplicate;

/** Per-taan "comfortable" / "needs work" marks (Ch.21: "let the learner
 * mark which ones feel comfortable versus which need more work — this
 * feeds the daily planner"). Kept separate from the NamedText entry itself
 * since not every named-text collection needs a comfort field, only this
 * one — stored as its own small localStorage map, read by the planner once
 * it exists. */
export type Comfort = "comfortable" | "needs_work";
const MARKS_KEY = "sarema:taan_comfort";

export function loadTaanMarks(): Record<string, Comfort> {
  try {
    const raw = localStorage.getItem(MARKS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function setTaanMark(id: string, comfort: Comfort): Record<string, Comfort> {
  const marks = { ...loadTaanMarks(), [id]: comfort };
  try {
    localStorage.setItem(MARKS_KEY, JSON.stringify(marks));
  } catch (err) {
    reportSaveFailure(err instanceof Error ? err.message : "Couldn't save — your browser's local storage may be full.");
  }
  return marks;
}
