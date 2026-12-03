import { beforeEach, describe, expect, it, vi } from "vitest";
import { addReflection, deleteReflection, loadReflections } from "../reflections";

describe("reflections store", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("returns an empty list when nothing has been saved yet", () => {
    expect(loadReflections()).toEqual([]);
  });

  it("returns an empty list rather than throwing on corrupted stored JSON", () => {
    localStorage.setItem("sarema:reflections", "not valid json {{{");
    expect(loadReflections()).toEqual([]);
  });

  it("adds a reflection with a generated id and timestamp", () => {
    const items = addReflection("today's riyaz", "Yaman pakad felt solid", "taans still rushing", "slow the metronome down");
    expect(items).toHaveLength(1);
    expect(items[0].context).toBe("today's riyaz");
    expect(items[0].stable).toBe("Yaman pakad felt solid");
    expect(items[0].needsAttention).toBe("taans still rushing");
    expect(items[0].nextTime).toBe("slow the metronome down");
    expect(typeof items[0].id).toBe("string");
    expect(items[0].id.length).toBeGreaterThan(0);
    expect(typeof items[0].createdAt).toBe("number");
  });

  it("persists added reflections across loads", () => {
    addReflection("session 1", "a", "b", "c");
    const reloaded = loadReflections();
    expect(reloaded).toHaveLength(1);
  });

  it("accumulates multiple reflections in order", () => {
    addReflection("session 1", "a", "b", "c");
    const items = addReflection("session 2", "d", "e", "f");
    expect(items.map((r) => r.context)).toEqual(["session 1", "session 2"]);
  });

  it("assigns a distinct id to each reflection", () => {
    addReflection("session 1", "a", "b", "c");
    const items = addReflection("session 2", "d", "e", "f");
    expect(items[0].id).not.toBe(items[1].id);
  });

  it("deletes only the reflection with the matching id", () => {
    addReflection("session 1", "a", "b", "c");
    const items = addReflection("session 2", "d", "e", "f");
    const toDelete = items[0].id;
    const remaining = deleteReflection(toDelete);
    expect(remaining).toHaveLength(1);
    expect(remaining[0].context).toBe("session 2");
  });

  it("leaves the list untouched when deleting an id that doesn't exist", () => {
    addReflection("session 1", "a", "b", "c");
    const remaining = deleteReflection("not-a-real-id");
    expect(remaining).toHaveLength(1);
  });

  it("reports a save failure when localStorage.setItem throws, rather than losing the data silently", () => {
    const listener = vi.fn();
    window.addEventListener("sarema:save-feedback", listener);
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });
    try {
      addReflection("session 1", "a", "b", "c");
      expect(listener).toHaveBeenCalledTimes(1);
    } finally {
      spy.mockRestore();
      window.removeEventListener("sarema:save-feedback", listener);
    }
  });
});
