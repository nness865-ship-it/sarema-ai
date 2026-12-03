import { describe, expect, it } from "vitest";
import { parseBolText } from "../parseBolText";

describe("parseBolText", () => {
  it("parses space-separated single bols into one matra each", () => {
    const { groups, unmatched } = parseBolText("Dha Dhin Ta Tin");
    expect(groups).toEqual([["dha"], ["dhin"], ["ta"], ["tin"]]);
    expect(unmatched).toEqual([]);
  });

  it("segments a run-together word into its component bols (DhaGe -> Dha + Ge)", () => {
    const { groups, unmatched } = parseBolText("DhaGe");
    expect(groups).toEqual([["dha", "ge"]]);
    expect(unmatched).toEqual([]);
  });

  it("backtracks when the greedy longest match leaves a dead end (KaTa -> Ka + Ta, not Kat + a)", () => {
    const { groups } = parseBolText("KaTa");
    expect(groups).toEqual([["ka", "ta"]]);
  });

  it("prefers a whole known composite bol over decomposing it (Gadi is its own bol, not Ga + Di)", () => {
    const { groups } = parseBolText("Gadi");
    expect(groups).toEqual([["gadi"]]);
  });

  it("recognizes a four-stroke composite word as a single bol", () => {
    const { groups } = parseBolText("Tirakita");
    expect(groups).toEqual([["tirakita"]]);
  });

  it("treats rest tokens as their own empty-stroke matra", () => {
    const { groups } = parseBolText("Dha - Tin — Ta");
    expect(groups).toEqual([["dha"], [null], ["tin"], [null], ["ta"]]);
  });

  it("treats | as just another word separator, not a special token", () => {
    const { groups } = parseBolText("Dha Tin | Dhin Ta");
    expect(groups).toEqual([["dha"], ["tin"], ["dhin"], ["ta"]]);
  });

  it("reports an unsegmentable word as unmatched, in its original case, without adding a group for it", () => {
    const { groups, unmatched } = parseBolText("Dha Kaz Tin");
    expect(groups).toEqual([["dha"], ["tin"]]);
    expect(unmatched).toEqual(["Kaz"]);
  });

  it("falls back to a single near-match bol for an abbreviation with no exact decomposition", () => {
    // "tirakit" has no exact split into known bols, but is an unambiguous
    // prefix of exactly one bol ("tirakita"), so it's treated as that bol.
    const { groups, unmatched } = parseBolText("tirakit");
    expect(groups).toEqual([["tirakita"]]);
    expect(unmatched).toEqual([]);
  });

  it("returns empty groups and unmatched for blank input", () => {
    expect(parseBolText("")).toEqual({ groups: [], unmatched: [] });
    expect(parseBolText("   ")).toEqual({ groups: [], unmatched: [] });
  });
});
