import { beforeEach, describe, expect, it } from "vitest";
import { addTake, deleteRepertoireItem, deleteTake, loadRepertoire, saveRepertoireItem, type RepertoireItem } from "../repertoire";

const KEY = "sarema:repertoire";

function makeItem(id: string, updatedAt: number): RepertoireItem {
  return { id, bandishName: `Bandish ${id}`, raga: "Yaman", taal: "Teentaal", tempoTargetBpm: 80, notes: "", takes: [], createdAt: updatedAt, updatedAt };
}

describe("repertoire persistence", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("returns an empty list when nothing is saved", () => {
    expect(loadRepertoire()).toEqual([]);
  });

  it("returns an empty list for corrupt JSON instead of throwing", () => {
    localStorage.setItem(KEY, "{not valid");
    expect(loadRepertoire()).toEqual([]);
  });

  it("saves new items most-recently-updated first", () => {
    saveRepertoireItem(makeItem("a", 100));
    saveRepertoireItem(makeItem("b", 200));
    const loaded = loadRepertoire();
    expect(loaded.map((i) => i.id)).toEqual(["b", "a"]);
  });

  it("replaces an existing item by id rather than duplicating it", () => {
    saveRepertoireItem(makeItem("a", 100));
    const updated = { ...makeItem("a", 300), notes: "changed" };
    saveRepertoireItem(updated);
    const loaded = loadRepertoire();
    expect(loaded).toHaveLength(1);
    expect(loaded[0].notes).toBe("changed");
  });

  it("deletes an item by id, leaving the rest untouched", () => {
    saveRepertoireItem(makeItem("a", 100));
    saveRepertoireItem(makeItem("b", 200));
    const remaining = deleteRepertoireItem("a");
    expect(remaining.map((i) => i.id)).toEqual(["b"]);
  });

  it("adds a take to the right item and bumps its updatedAt", () => {
    saveRepertoireItem(makeItem("a", 100));
    const result = addTake("a", "Felt steady on the sam today");
    const item = result.find((i) => i.id === "a")!;
    expect(item.takes).toHaveLength(1);
    expect(item.takes[0].note).toBe("Felt steady on the sam today");
    expect(item.updatedAt).toBeGreaterThanOrEqual(100);
  });

  it("is a no-op when adding a take to an item that doesn't exist", () => {
    saveRepertoireItem(makeItem("a", 100));
    const result = addTake("missing", "note");
    expect(result).toEqual(loadRepertoire());
  });

  it("deletes a take by id without touching other takes on the same item", () => {
    saveRepertoireItem(makeItem("a", 100));
    addTake("a", "first");
    addTake("a", "second");
    const beforeDelete = loadRepertoire().find((i) => i.id === "a")!;
    const [keep, remove] = beforeDelete.takes;
    const result = deleteTake("a", remove.id);
    const item = result.find((i) => i.id === "a")!;
    expect(item.takes).toEqual([keep]);
  });

  it("is a no-op when deleting a take from an item that doesn't exist", () => {
    saveRepertoireItem(makeItem("a", 100));
    const result = deleteTake("missing", "whatever");
    expect(result).toEqual(loadRepertoire());
  });
});
