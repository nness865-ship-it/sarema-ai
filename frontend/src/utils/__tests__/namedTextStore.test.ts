import { beforeEach, describe, expect, it, vi } from "vitest";
import { createNamedTextStore, type NamedText } from "../namedTextStore";

const KEY = "sarema:test_named_text";

function makeEntry(id: string, updatedAt: number, overrides: Partial<NamedText> = {}): NamedText {
  return { id, name: `Entry ${id}`, tags: [], text: "some text", createdAt: updatedAt, updatedAt, ...overrides };
}

describe("createNamedTextStore", () => {
  const store = createNamedTextStore(KEY);

  beforeEach(() => {
    localStorage.clear();
  });

  it("returns an empty list when nothing is saved", () => {
    expect(store.load()).toEqual([]);
  });

  it("returns an empty list for corrupt JSON instead of throwing", () => {
    localStorage.setItem(KEY, "{not valid");
    expect(store.load()).toEqual([]);
  });

  it("saves new entries most-recently-updated first", () => {
    store.save(makeEntry("a", 100));
    store.save(makeEntry("b", 200));
    expect(store.load().map((e) => e.id)).toEqual(["b", "a"]);
  });

  it("replaces an existing entry by id rather than duplicating it", () => {
    store.save(makeEntry("a", 100, { text: "first" }));
    store.save(makeEntry("a", 200, { text: "second" }));
    const loaded = store.load();
    expect(loaded).toHaveLength(1);
    expect(loaded[0].text).toBe("second");
  });

  it("deletes an entry by id, leaving the rest untouched", () => {
    store.save(makeEntry("a", 100));
    store.save(makeEntry("b", 200));
    expect(store.delete("a").map((e) => e.id)).toEqual(["b"]);
  });

  it("duplicates an entry with a new id, '(copy)' name suffix, and fresh timestamps", () => {
    store.save(makeEntry("a", 100, { name: "Original", tags: ["x"] }));
    const result = store.duplicate("a");
    expect(result).toHaveLength(2);
    const copy = result.find((e) => e.id !== "a")!;
    expect(copy.name).toBe("Original (copy)");
    expect(copy.tags).toEqual(["x"]);
    expect(copy.id).not.toBe("a");
    expect(copy.createdAt).toBe(copy.updatedAt);
  });

  it("is a no-op when duplicating an id that doesn't exist", () => {
    store.save(makeEntry("a", 100));
    expect(store.duplicate("missing")).toEqual(store.load());
  });

  it("isolates separate stores under different storage keys", () => {
    const other = createNamedTextStore("sarema:test_named_text_other");
    store.save(makeEntry("a", 100));
    expect(other.load()).toEqual([]);
  });

  it("reports a save failure visibly (as a window event) rather than throwing or failing silently", () => {
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("quota exceeded");
    });
    const onFailure = vi.fn();
    window.addEventListener("sarema:save-feedback", onFailure);
    expect(() => store.save(makeEntry("a", 100))).not.toThrow();
    expect(onFailure).toHaveBeenCalledTimes(1);
    expect(onFailure.mock.calls[0][0].detail).toEqual({ ok: false, message: "Couldn't save — your browser's local storage may be full." });
    window.removeEventListener("sarema:save-feedback", onFailure);
    spy.mockRestore();
  });
});
