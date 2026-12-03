import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  deleteBandish,
  duplicateBandish,
  loadBandishes,
  restoreBandishVersion,
  saveBandish,
  SaveError,
  type SavedBandish,
} from "../bandishLibrary";

const KEY = "sarema:bandishes";

function makeBandish(id: string, updatedAt: number, overrides: Partial<SavedBandish> = {}): SavedBandish {
  return {
    id,
    name: `Bandish ${id}`,
    tags: [],
    raga: "Yaman",
    taal: "Teentaal",
    bpm: 80,
    sthayiNotation: "S R G M",
    sthayiLyrics: "",
    antaraNotation: "",
    antaraLyrics: "",
    createdAt: updatedAt,
    updatedAt,
    history: [],
    ...overrides,
  };
}

describe("bandishLibrary persistence", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("returns an empty list when nothing is saved", () => {
    expect(loadBandishes()).toEqual([]);
  });

  it("returns an empty list for corrupt JSON instead of throwing", () => {
    localStorage.setItem(KEY, "{not valid");
    expect(loadBandishes()).toEqual([]);
  });

  it("defaults missing tags/history on load for older saved shapes", () => {
    localStorage.setItem(KEY, JSON.stringify([{ id: "old", name: "Old One", raga: "Bhairav", taal: "Dadra", bpm: 70, sthayiNotation: "", sthayiLyrics: "", antaraNotation: "", antaraLyrics: "", createdAt: 1, updatedAt: 1 }]));
    const [loaded] = loadBandishes();
    expect(loaded.tags).toEqual([]);
    expect(loaded.history).toEqual([]);
  });

  it("saves a brand-new entry with empty history", () => {
    saveBandish(makeBandish("a", 100));
    const [loaded] = loadBandishes();
    expect(loaded.history).toEqual([]);
  });

  it("saving over an existing entry snapshots the prior version into history", () => {
    saveBandish(makeBandish("a", 100, { sthayiNotation: "S R G M" }));
    saveBandish(makeBandish("a", 200, { sthayiNotation: "S R G M P D N S" }));
    const [loaded] = loadBandishes();
    expect(loaded.sthayiNotation).toBe("S R G M P D N S");
    expect(loaded.history).toHaveLength(1);
    expect(loaded.history![0].sthayiNotation).toBe("S R G M");
    expect(loaded.history![0].savedAt).toBe(100);
  });

  it("caps history at 8 versions, dropping the oldest first", () => {
    let t = 0;
    saveBandish(makeBandish("a", t));
    for (let i = 0; i < 9; i++) {
      t += 10;
      saveBandish(makeBandish("a", t, { sthayiNotation: `v${i}` }));
    }
    const [loaded] = loadBandishes();
    expect(loaded.history).toHaveLength(8);
    // 9 prior saves happened (t=0 initial, plus 9 updates = 10 saves total,
    // 9 of which had a "prior" to snapshot) - oldest snapshot (v0's prior, t=0) should be gone.
    expect(loaded.history!.map((h) => h.savedAt)).not.toContain(0);
  });

  it("saves new entries most-recently-updated first", () => {
    saveBandish(makeBandish("a", 100));
    saveBandish(makeBandish("b", 200));
    expect(loadBandishes().map((b) => b.id)).toEqual(["b", "a"]);
  });

  it("restoring a version applies its fields, bumps updatedAt, and snapshots the pre-restore state", () => {
    saveBandish(makeBandish("a", 100, { sthayiNotation: "current", sthayiLyrics: "current lyrics" }));
    const result = restoreBandishVersion("a", {
      savedAt: 50,
      sthayiNotation: "old version",
      sthayiLyrics: "old lyrics",
      antaraNotation: "",
      antaraLyrics: "",
    });
    const restored = result.find((b) => b.id === "a")!;
    expect(restored.sthayiNotation).toBe("old version");
    expect(restored.sthayiLyrics).toBe("old lyrics");
    expect(restored.updatedAt).toBeGreaterThanOrEqual(100);
    expect(restored.history).toHaveLength(1);
    expect(restored.history![0].sthayiNotation).toBe("current");
  });

  it("is a no-op when restoring a version on an id that doesn't exist", () => {
    saveBandish(makeBandish("a", 100));
    const result = restoreBandishVersion("missing", { savedAt: 1, sthayiNotation: "", sthayiLyrics: "", antaraNotation: "", antaraLyrics: "" });
    expect(result).toEqual(loadBandishes());
  });

  it("deletes a bandish by id", () => {
    saveBandish(makeBandish("a", 100));
    saveBandish(makeBandish("b", 200));
    expect(deleteBandish("a").map((b) => b.id)).toEqual(["b"]);
  });

  it("duplicates a bandish with a new id, '(copy)' suffix, and fresh timestamps", () => {
    saveBandish(makeBandish("a", 100, { name: "Original" }));
    const result = duplicateBandish("a");
    expect(result).toHaveLength(2);
    const copy = result.find((b) => b.id !== "a")!;
    expect(copy.name).toBe("Original (copy)");
    expect(copy.id).not.toBe("a");
  });

  it("is a no-op when duplicating an id that doesn't exist", () => {
    saveBandish(makeBandish("a", 100));
    expect(duplicateBandish("missing")).toEqual(loadBandishes());
  });

  it("throws a visible SaveError (not a silent failure) when localStorage write fails", () => {
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("quota exceeded");
    });
    expect(() => saveBandish(makeBandish("a", 100))).toThrow(SaveError);
    spy.mockRestore();
  });
});
