import { beforeEach, describe, expect, it } from "vitest";
import { loadTaanMarks, setTaanMark } from "../taanLibrary";

const MARKS_KEY = "sarema:taan_comfort";

describe("taan comfort marks", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("returns an empty map when nothing is marked", () => {
    expect(loadTaanMarks()).toEqual({});
  });

  it("returns an empty map for corrupt JSON instead of throwing", () => {
    localStorage.setItem(MARKS_KEY, "{not valid");
    expect(loadTaanMarks()).toEqual({});
  });

  it("sets a mark for a taan id and persists it", () => {
    setTaanMark("t1", "comfortable");
    expect(loadTaanMarks()).toEqual({ t1: "comfortable" });
  });

  it("merges a new mark in alongside existing marks rather than replacing the whole map", () => {
    setTaanMark("t1", "comfortable");
    setTaanMark("t2", "needs_work");
    expect(loadTaanMarks()).toEqual({ t1: "comfortable", t2: "needs_work" });
  });

  it("overwrites an existing mark for the same id", () => {
    setTaanMark("t1", "comfortable");
    setTaanMark("t1", "needs_work");
    expect(loadTaanMarks()).toEqual({ t1: "needs_work" });
  });

  it("returns the full updated map from setTaanMark itself", () => {
    setTaanMark("t1", "comfortable");
    const result = setTaanMark("t2", "needs_work");
    expect(result).toEqual({ t1: "comfortable", t2: "needs_work" });
  });
});
