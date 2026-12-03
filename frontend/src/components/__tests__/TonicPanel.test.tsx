import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import TonicPanel from "../TonicPanel";
import type { TonicInfo } from "../../types/analysis";

function tonic(overrides: Partial<TonicInfo> = {}): TonicInfo {
  return { detected_hz: 261.6, confidence: 0.8, method: "heuristic-multi-evidence", candidates: [], ...overrides };
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  cleanup();
});

describe("TonicPanel", () => {
  it("shows the detected Sa's note name, frequency, and confidence", () => {
    render(<TonicPanel tonic={tonic({ detected_hz: 261.6, confidence: 0.8 })} onCorrect={() => {}} />);
    expect(screen.getByText("261.6 Hz")).toBeTruthy();
    expect(screen.getByText("confidence 80%")).toBeTruthy();
  });

  it("shows 'manual override' instead of a confidence percentage when manually set", () => {
    render(<TonicPanel tonic={tonic({ method: "manual-override" })} onCorrect={() => {}} />);
    expect(screen.getByText("manual override")).toBeTruthy();
    expect(screen.queryByText(/confidence/)).toBeNull();
  });

  it("does not show a remembered-Sa nudge when nothing is remembered", () => {
    render(<TonicPanel tonic={tonic()} onCorrect={() => {}} />);
    expect(screen.queryByText(/Use your usual Sa/)).toBeNull();
  });

  it("shows a remembered-Sa nudge when it differs meaningfully from the detected tonic", () => {
    localStorage.setItem("sarema:my_sa_hz", "293.66");
    render(<TonicPanel tonic={tonic({ detected_hz: 261.6 })} onCorrect={() => {}} />);
    expect(screen.getByText(/Use your usual Sa/)).toBeTruthy();
  });

  it("does not show the nudge when the remembered Sa matches the detected one closely", () => {
    localStorage.setItem("sarema:my_sa_hz", "261.8");
    render(<TonicPanel tonic={tonic({ detected_hz: 261.6 })} onCorrect={() => {}} />);
    expect(screen.queryByText(/Use your usual Sa/)).toBeNull();
  });

  it("does not show the nudge when the current tonic is already a manual override", () => {
    localStorage.setItem("sarema:my_sa_hz", "293.66");
    render(<TonicPanel tonic={tonic({ detected_hz: 261.6, method: "manual-override" })} onCorrect={() => {}} />);
    expect(screen.queryByText(/Use your usual Sa/)).toBeNull();
  });

  it("applies the remembered Sa, calling onCorrect and persisting it, when the nudge is clicked", async () => {
    localStorage.setItem("sarema:my_sa_hz", "293.66");
    const onCorrect = vi.fn();
    const user = userEvent.setup();
    render(<TonicPanel tonic={tonic({ detected_hz: 261.6 })} onCorrect={onCorrect} />);
    await user.click(screen.getByText(/Use your usual Sa/));
    expect(onCorrect).toHaveBeenCalledWith(293.66);
  });

  it("enters edit mode and applies a typed correction", async () => {
    const onCorrect = vi.fn();
    const user = userEvent.setup();
    render(<TonicPanel tonic={tonic({ detected_hz: 261.6 })} onCorrect={onCorrect} />);
    await user.click(screen.getByText("Correct"));
    const input = screen.getByRole("spinbutton");
    await user.clear(input);
    await user.type(input, "293.66");
    await user.click(screen.getByText("Apply & re-analyze"));
    expect(onCorrect).toHaveBeenCalledWith(293.66);
    expect(localStorage.getItem("sarema:my_sa_hz")).toBe("293.66");
  });

  it("does not apply a correction of zero or less", async () => {
    const onCorrect = vi.fn();
    const user = userEvent.setup();
    render(<TonicPanel tonic={tonic()} onCorrect={onCorrect} />);
    await user.click(screen.getByText("Correct"));
    const input = screen.getByRole("spinbutton");
    await user.clear(input);
    await user.type(input, "0");
    await user.click(screen.getByText("Apply & re-analyze"));
    expect(onCorrect).not.toHaveBeenCalled();
  });

  it("does not show a candidates list when there is only one candidate", () => {
    render(<TonicPanel tonic={tonic({ candidates: [{ frequency_hz: 261.6, pitch_class_cents: 0, score: 1, confidence: 1 }] })} onCorrect={() => {}} />);
    expect(screen.queryByText(/Alternative candidates/)).toBeNull();
  });

  it("lists multiple candidates and applies one on click", async () => {
    const onCorrect = vi.fn();
    const user = userEvent.setup();
    render(
      <TonicPanel
        tonic={tonic({
          candidates: [
            { frequency_hz: 261.6, pitch_class_cents: 0, score: 1, confidence: 0.7 },
            { frequency_hz: 523.2, pitch_class_cents: 0, score: 0.5, confidence: 0.3 },
          ],
        })}
        onCorrect={onCorrect}
      />
    );
    expect(screen.getByText(/Alternative candidates/)).toBeTruthy();
    await user.click(screen.getByText(/523.2 Hz/));
    expect(onCorrect).toHaveBeenCalledWith(523.2);
  });

  it("disables correction controls while busy", async () => {
    localStorage.setItem("sarema:my_sa_hz", "293.66");
    render(<TonicPanel tonic={tonic({ detected_hz: 261.6 })} onCorrect={() => {}} busy />);
    expect(screen.getByText(/Use your usual Sa/).closest("button")).toBeDisabled();
  });
});
