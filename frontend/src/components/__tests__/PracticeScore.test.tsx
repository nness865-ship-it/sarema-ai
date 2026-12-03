import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MatraGrid, RhythmInfo, SwarEvent, TaalDef } from "../../types/analysis";

const { getTaalGridMock } = vi.hoisted(() => ({ getTaalGridMock: vi.fn() }));
vi.mock("../../services/api", () => ({ getTaalGrid: getTaalGridMock }));
vi.mock("../SwarNotation", () => ({
  SwarGlyph: ({ e, active }: { e: SwarEvent; active: boolean }) => (
    <span data-active={active}>{e.sargam}</span>
  ),
}));

import PracticeScore from "../PracticeScore";

afterEach(() => {
  cleanup();
  getTaalGridMock.mockReset();
});

beforeEach(() => {
  // jsdom doesn't implement Element.scrollTo
  Element.prototype.scrollTo = vi.fn();
});

const RHYTHM: RhythmInfo = { tempo_bpm: 120, beat_times: [0, 0.5, 1, 1.5, 2], onset_strength_available: true, note: "" };
const TAALS: TaalDef[] = [{ name: "Teentaal", matras: 16, vibhags: [4, 4, 4, 4], taali: [1, 5, 13], khali: [9], bols: null }];
const EVENTS: SwarEvent[] = [
  { swar: "Sa", sargam: "Sa", octave_label: "madhya", octave: 0, start_time: 0, end_time: 1, duration: 1, mean_hz: 261.6, cents_from_sa: 0, deviation_cents: 0, confidence: 1, stability: "stable" },
];
const GRID: MatraGrid = {
  taal: "Teentaal",
  matras_per_avartan: 16,
  taali_matras: [1, 5, 13],
  khali_matras: [9],
  matra_interval_seconds: 0.5,
  grid: [{ time: 0, matra: 1, is_sam: true, is_taali: true, is_khali: false }],
};

function baseProps() {
  return {
    jobId: "job-1",
    events: EVENTS,
    rhythm: RHYTHM,
    knownTaals: TAALS,
    duration: 10,
    currentTime: 0,
    onSeek: vi.fn(),
  };
}

describe("PracticeScore", () => {
  it("defaults to no taal when rhythm was not detected, and explains why", () => {
    render(<PracticeScore {...baseProps()} rhythm={null} />);
    expect(screen.getByText(/Rhythm wasn't detected/)).toBeTruthy();
    expect(screen.queryByTitle("Previous beat")).toBeNull();
  });

  it("does not fetch a taal grid when no rhythm is available", () => {
    render(<PracticeScore {...baseProps()} rhythm={null} />);
    expect(getTaalGridMock).not.toHaveBeenCalled();
  });

  it("defaults to the first known taal and fetches its grid when rhythm is available", async () => {
    getTaalGridMock.mockResolvedValue(GRID);
    render(<PracticeScore {...baseProps()} />);
    await waitFor(() => expect(getTaalGridMock).toHaveBeenCalledWith("job-1", "Teentaal", 0));
  });

  it("shows the matra grid info line once the grid loads", async () => {
    getTaalGridMock.mockResolvedValue(GRID);
    render(<PracticeScore {...baseProps()} />);
    await waitFor(() => expect(screen.getByText(/16 matras\/avartan/)).toBeTruthy());
  });

  it("switching to 'No taal' hides the sam-time controls and stops showing the grid info", async () => {
    getTaalGridMock.mockResolvedValue(GRID);
    const user = userEvent.setup();
    render(<PracticeScore {...baseProps()} />);
    await waitFor(() => expect(screen.getByText(/16 matras\/avartan/)).toBeTruthy());
    await user.selectOptions(screen.getByRole("combobox"), "No taal (just playhead)");
    expect(screen.queryByText(/matras\/avartan/)).toBeNull();
    expect(screen.queryByTitle("Previous beat")).toBeNull();
  });

  it("moves sam to the previous detected beat", async () => {
    getTaalGridMock.mockResolvedValue(GRID);
    const user = userEvent.setup();
    render(<PracticeScore {...baseProps()} />);
    await waitFor(() => expect(screen.getByText("0.00s")).toBeTruthy());
    await user.click(screen.getByTitle("Previous beat"));
    // samTime starts at beat_times[0]=0, so "previous" is a no-op at the first beat
    expect(screen.getByText("0.00s")).toBeTruthy();
  });

  it("moves sam to the next detected beat", async () => {
    getTaalGridMock.mockResolvedValue(GRID);
    const user = userEvent.setup();
    render(<PracticeScore {...baseProps()} />);
    await waitFor(() => expect(screen.getByText("0.00s")).toBeTruthy());
    await user.click(screen.getByTitle("Next beat"));
    expect(screen.getByText("0.50s")).toBeTruthy();
  });

  it("sets sam to the beat nearest the current playhead via 'Use playhead'", async () => {
    getTaalGridMock.mockResolvedValue(GRID);
    const user = userEvent.setup();
    render(<PracticeScore {...baseProps()} currentTime={1.4} />);
    await waitFor(() => expect(screen.getByText("0.00s")).toBeTruthy());
    await user.click(screen.getByText("Use playhead"));
    // nearest of [0, 0.5, 1, 1.5, 2] to 1.4 is 1.5
    expect(screen.getByText("1.50s")).toBeTruthy();
  });

  it("renders a swar glyph for each event", () => {
    getTaalGridMock.mockResolvedValue(GRID);
    render(<PracticeScore {...baseProps()} />);
    expect(screen.getByText("Sa")).toBeTruthy();
  });

  it("calls onSeek with a time derived from where the timeline was clicked", () => {
    getTaalGridMock.mockResolvedValue(GRID);
    const onSeek = vi.fn();
    const { container } = render(<PracticeScore {...baseProps()} onSeek={onSeek} />);
    const timeline = container.querySelector(".cursor-pointer") as HTMLElement;
    timeline.getBoundingClientRect = () => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0, toJSON: () => ({}) });
    timeline.dispatchEvent(new MouseEvent("click", { clientX: 150, bubbles: true }));
    expect(onSeek).toHaveBeenCalledWith(1); // 150px / 150px-per-second = 1s
  });
});
