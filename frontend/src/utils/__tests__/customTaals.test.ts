import { beforeEach, describe, expect, it } from "vitest";
import { loadCustomTaals, saveCustomTaals, makeEmptyMatras, resizeMatras, setMatraDensity, type CustomTaal } from "../customTaals";

const KEY = "sarema:custom_taals";

describe("customTaals persistence and migration", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("round-trips a taal saved in the current {matras} shape", () => {
    const taal: CustomTaal = { id: "t1", name: "My Taal", matras: makeEmptyMatras(4) };
    saveCustomTaals([taal]);
    const loaded = loadCustomTaals();
    expect(loaded).toHaveLength(1);
    expect(loaded[0]).toEqual(taal);
  });

  it("migrates the older flat {slots} shape (one bol per matra) into {matras}", () => {
    const legacy = {
      id: "legacy1",
      name: "Old Taal",
      slots: [
        { bol: "dha", role: "sam" },
        { bol: "dhin", role: "none" },
        { bol: null, role: "taali" },
      ],
    };
    localStorage.setItem(KEY, JSON.stringify([legacy]));
    const loaded = loadCustomTaals();
    expect(loaded).toHaveLength(1);
    expect(loaded[0].id).toBe("legacy1");
    expect(loaded[0].name).toBe("Old Taal");
    expect(loaded[0].matras).toEqual([
      { role: "sam", strokes: [{ bol: "dha" }] },
      { role: "none", strokes: [{ bol: "dhin" }] },
      { role: "taali", strokes: [{ bol: null }] },
    ]);
  });

  it("defaults a legacy slot's missing role to 'none'", () => {
    const legacy = { id: "legacy2", name: "Old", slots: [{ bol: "ta" }] };
    localStorage.setItem(KEY, JSON.stringify([legacy]));
    expect(loadCustomTaals()[0].matras).toEqual([{ role: "none", strokes: [{ bol: "ta" }] }]);
  });

  it("drops entries with neither a recognizable shape nor a valid id/name", () => {
    localStorage.setItem(KEY, JSON.stringify([{ garbage: true }, { id: "ok", name: "Fine", matras: [] }]));
    const loaded = loadCustomTaals();
    expect(loaded).toHaveLength(1);
    expect(loaded[0].id).toBe("ok");
  });

  it("returns an empty list for corrupt JSON instead of throwing", () => {
    localStorage.setItem(KEY, "{not valid json");
    expect(loadCustomTaals()).toEqual([]);
  });

  it("resizeMatras pads new matras as role 'none' and truncates without touching kept matras", () => {
    const base = makeEmptyMatras(3);
    const grown = resizeMatras(base, 5);
    expect(grown).toHaveLength(5);
    expect(grown[3].role).toBe("none");
    expect(grown[4].role).toBe("none");
    expect(grown[0]).toEqual(base[0]);

    const shrunk = resizeMatras(base, 1);
    expect(shrunk).toEqual([base[0]]);
  });

  it("setMatraDensity pads with empty strokes and truncates existing ones, keeping what fits", () => {
    const matra = { role: "none" as const, strokes: [{ bol: "dha" as const }, { bol: "ge" as const }] };
    const widened = setMatraDensity(matra, 4);
    expect(widened.strokes).toEqual([{ bol: "dha" }, { bol: "ge" }, { bol: null }, { bol: null }]);

    const narrowed = setMatraDensity(matra, 1);
    expect(narrowed.strokes).toEqual([{ bol: "dha" }]);
  });
});
