import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { RagaCandidate } from "../../types/analysis";

const { correctRagaMock } = vi.hoisted(() => ({ correctRagaMock: vi.fn() }));
vi.mock("../../services/api", () => ({ correctRaga: correctRagaMock }));

import RagaPanel from "../RagaPanel";

afterEach(() => {
  cleanup();
  correctRagaMock.mockReset();
});

function candidate(overrides: Partial<RagaCandidate> = {}): RagaCandidate {
  return {
    raga: "Yaman",
    thaat: "Kalyan",
    match_score: 0.9,
    matched_swars: ["Sa", "Re", "Ga"],
    missing_swars: ["Ni"],
    unexpected_swars: [],
    vadi_present: true,
    samvadi_present: true,
    reasoning: "Strong scale overlap with Kalyan thaat.",
    ...overrides,
  };
}

describe("RagaPanel", () => {
  it("shows a placeholder message when there are no candidates", () => {
    render(<RagaPanel candidates={[]} jobId="job-1" />);
    expect(screen.getByText(/Not enough transcribed swars/)).toBeTruthy();
  });

  it("starts with the first candidate expanded, showing its reasoning", () => {
    render(<RagaPanel candidates={[candidate()]} jobId="job-1" />);
    expect(screen.getByText("Strong scale overlap with Kalyan thaat.")).toBeTruthy();
  });

  it("lists the matched and missing swars for the expanded candidate", () => {
    render(<RagaPanel candidates={[candidate()]} jobId="job-1" />);
    expect(screen.getByText("Sa, Re, Ga")).toBeTruthy();
    expect(screen.getByText("Ni")).toBeTruthy();
  });

  it("omits the missing-swars line entirely when nothing is missing", () => {
    render(<RagaPanel candidates={[candidate({ missing_swars: [] })]} jobId="job-1" />);
    expect(screen.queryByText("Not yet heard:")).toBeNull();
  });

  it("collapses the open candidate when its header is clicked again", async () => {
    const user = userEvent.setup();
    render(<RagaPanel candidates={[candidate()]} jobId="job-1" />);
    expect(screen.getByText("Strong scale overlap with Kalyan thaat.")).toBeTruthy();
    await user.click(screen.getByText("Yaman"));
    expect(screen.queryByText("Strong scale overlap with Kalyan thaat.")).toBeNull();
  });

  it("expanding a second candidate collapses the first", async () => {
    const user = userEvent.setup();
    render(
      <RagaPanel
        candidates={[candidate({ raga: "Yaman", reasoning: "reasoning A" }), candidate({ raga: "Bhupali", reasoning: "reasoning B" })]}
        jobId="job-1"
      />
    );
    expect(screen.getByText("reasoning A")).toBeTruthy();
    await user.click(screen.getByText("Bhupali"));
    expect(screen.queryByText("reasoning A")).toBeNull();
    expect(screen.getByText("reasoning B")).toBeTruthy();
  });

  it("confirms the raga and shows a thank-you message", async () => {
    correctRagaMock.mockResolvedValue(undefined);
    const user = userEvent.setup();
    render(<RagaPanel candidates={[candidate({ raga: "Yaman" })]} jobId="job-1" />);
    await user.click(screen.getByText("This is correct"));
    expect(correctRagaMock).toHaveBeenCalledWith("job-1", "Yaman");
    expect(await screen.findByText('Thanks — recorded "Yaman" as the confirmed raga.')).toBeTruthy();
  });

  it("gives every candidate's bar some visible width even when its score is far below the top candidate", () => {
    const { container } = render(
      <RagaPanel
        candidates={[candidate({ raga: "Yaman", match_score: 1 }), candidate({ raga: "Bhupali", match_score: 0.001 })]}
        jobId="job-1"
      />
    );
    const bars = container.querySelectorAll(".bg-\\[var\\(--sarema-gold\\)\\]");
    const widths = Array.from(bars).map((b) => (b as HTMLElement).style.width);
    expect(widths[0]).toBe("100%");
    expect(parseFloat(widths[1])).toBeGreaterThanOrEqual(4);
  });
});
