import { describe, expect, it } from "vitest";
import { findActiveEventIndex } from "../activeNote";
import type { SwarEvent } from "../../types/analysis";

function ev(start: number): SwarEvent {
  return {
    start_time: start,
    end_time: start + 1,
    duration: 1,
    swar: "Sa",
    sargam: "S",
    octave: 0,
    octave_label: "madhya",
    mean_hz: 261.6,
    cents_from_sa: 0,
    deviation_cents: 0,
    confidence: 1,
    stability: "stable",
  };
}

describe("findActiveEventIndex", () => {
  const events = [ev(0), ev(2), ev(5)];

  it("returns -1 before the first event starts", () => {
    expect(findActiveEventIndex(events, -1)).toBe(-1);
  });

  it("returns -1 for null or undefined time", () => {
    expect(findActiveEventIndex(events, null)).toBe(-1);
    expect(findActiveEventIndex(events, undefined)).toBe(-1);
  });

  it("returns -1 for an empty event list", () => {
    expect(findActiveEventIndex([], 5)).toBe(-1);
  });

  it("stays sticky on the most recent event through the gap before the next one starts", () => {
    // t=3 is inside the gap between event 1 (starts at 2) and event 2 (starts at 5)
    expect(findActiveEventIndex(events, 3)).toBe(1);
  });

  it("returns the exact index when t lands exactly on an event's start", () => {
    expect(findActiveEventIndex(events, 0)).toBe(0);
    expect(findActiveEventIndex(events, 2)).toBe(1);
    expect(findActiveEventIndex(events, 5)).toBe(2);
  });

  it("stays on the last event for any time after it starts", () => {
    expect(findActiveEventIndex(events, 1000)).toBe(2);
  });
});
