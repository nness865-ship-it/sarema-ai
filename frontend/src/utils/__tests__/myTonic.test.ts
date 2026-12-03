import { beforeEach, describe, expect, it } from "vitest";
import { getRememberedSa, rememberSa } from "../myTonic";

const KEY = "sarema:my_sa_hz";

describe("myTonic", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("returns null when nothing is remembered", () => {
    expect(getRememberedSa()).toBeNull();
  });

  it("remembers and recalls a tonic frequency", () => {
    rememberSa(261.6);
    expect(getRememberedSa()).toBe(261.6);
  });

  it("returns null for a non-numeric stored value", () => {
    localStorage.setItem(KEY, "not-a-number");
    expect(getRememberedSa()).toBeNull();
  });

  it("returns null for a zero or negative stored value", () => {
    localStorage.setItem(KEY, "0");
    expect(getRememberedSa()).toBeNull();
    localStorage.setItem(KEY, "-100");
    expect(getRememberedSa()).toBeNull();
  });

  it("returns null for non-finite values", () => {
    localStorage.setItem(KEY, "Infinity");
    expect(getRememberedSa()).toBeNull();
  });

  it("overwrites a previously remembered tonic", () => {
    rememberSa(261.6);
    rememberSa(220);
    expect(getRememberedSa()).toBe(220);
  });
});
