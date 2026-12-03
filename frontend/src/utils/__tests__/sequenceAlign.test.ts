import { describe, expect, it } from "vitest";
import { alignSequences } from "../sequenceAlign";

function summarize(steps: ReturnType<typeof alignSequences>) {
  return steps.map((s) => `${s.op}:${s.a ?? "_"}/${s.b ?? "_"}`);
}

describe("alignSequences", () => {
  it("aligns two identical sequences as all matches", () => {
    const steps = alignSequences(["S", "R", "G"], ["S", "R", "G"]);
    expect(summarize(steps)).toEqual(["match:S/S", "match:R/R", "match:G/G"]);
  });

  it("flags an extra note in the learner's take as an insert", () => {
    const steps = alignSequences(["S", "R", "G"], ["S", "G"]);
    expect(summarize(steps)).toEqual(["match:S/S", "insert:R/_", "match:G/G"]);
  });

  it("flags a missing note (present in the reference, absent in the take) as a delete", () => {
    const steps = alignSequences(["S", "G"], ["S", "R", "G"]);
    expect(summarize(steps)).toEqual(["match:S/S", "delete:_/R", "match:G/G"]);
  });

  it("flags a wrong note in the same position as a substitute", () => {
    const steps = alignSequences(["S", "M", "G"], ["S", "R", "G"]);
    expect(summarize(steps)).toEqual(["match:S/S", "substitute:M/R", "match:G/G"]);
  });

  it("handles an empty take against a non-empty reference as all deletes", () => {
    const steps = alignSequences([], ["S", "R", "G"]);
    expect(summarize(steps)).toEqual(["delete:_/S", "delete:_/R", "delete:_/G"]);
  });

  it("handles an empty reference against a non-empty take as all inserts", () => {
    const steps = alignSequences(["S", "R", "G"], []);
    expect(summarize(steps)).toEqual(["insert:S/_", "insert:R/_", "insert:G/_"]);
  });

  it("returns no steps for two empty sequences", () => {
    expect(alignSequences([], [])).toEqual([]);
  });

  it("every step consumes at least one of a or b, and steps reconstruct both sequences in order", () => {
    const a = ["S", "R", "G", "M", "P"];
    const b = ["S", "G", "M", "D", "P"];
    const steps = alignSequences(a, b);
    const recoveredA = steps.filter((s) => s.a !== null).map((s) => s.a);
    const recoveredB = steps.filter((s) => s.b !== null).map((s) => s.b);
    expect(recoveredA).toEqual(a);
    expect(recoveredB).toEqual(b);
  });
});
