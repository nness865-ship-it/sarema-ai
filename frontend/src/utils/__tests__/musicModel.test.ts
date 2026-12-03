import { describe, expect, it } from "vitest";
import { emptyRest } from "../musicModel";

describe("emptyRest", () => {
  it("defaults to phraseGroup 0", () => {
    expect(emptyRest().phraseGroup).toBe(0);
  });

  it("uses the given phraseGroup when provided", () => {
    expect(emptyRest(3).phraseGroup).toBe(3);
  });

  it("has no swar (a rest) and no ornament", () => {
    const rest = emptyRest();
    expect(rest.short).toBeNull();
    expect(rest.ornament).toBeNull();
  });

  it("is at the madhya octave with no tied extension", () => {
    const rest = emptyRest();
    expect(rest.octave).toBe(0);
    expect(rest.tiedExtra).toBe(0);
  });

  it("is attributed to the user, exactly and with full confidence", () => {
    const rest = emptyRest();
    expect(rest.source).toBe("user");
    expect(rest.confidence).toBe(1);
  });
});
