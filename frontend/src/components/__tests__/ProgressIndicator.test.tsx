import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import ProgressIndicator from "../ProgressIndicator";

afterEach(() => {
  cleanup();
});

describe("ProgressIndicator", () => {
  it("shows the friendly label for a known stage", () => {
    render(<ProgressIndicator stage="tracking_pitch" progress={0.2} />);
    expect(screen.getByText("Tracking pitch (pYIN)")).toBeTruthy();
  });

  it("falls back to the raw stage string for an unknown stage", () => {
    render(<ProgressIndicator stage="some_future_stage" progress={0.2} />);
    expect(screen.getByText("some_future_stage")).toBeTruthy();
  });

  it("renders the progress bar width as a rounded percentage", () => {
    const { container } = render(<ProgressIndicator stage="queued" progress={0.337} />);
    const bar = container.querySelector("div.bg-\\[var\\(--sarema-gold\\)\\]") as HTMLElement;
    expect(bar.style.width).toBe("34%");
  });

  it("renders a full bar at progress 1", () => {
    const { container } = render(<ProgressIndicator stage="completed" progress={1} />);
    const bar = container.querySelector("div.bg-\\[var\\(--sarema-gold\\)\\]") as HTMLElement;
    expect(bar.style.width).toBe("100%");
  });

  it("renders an empty bar at progress 0", () => {
    const { container } = render(<ProgressIndicator stage="queued" progress={0} />);
    const bar = container.querySelector("div.bg-\\[var\\(--sarema-gold\\)\\]") as HTMLElement;
    expect(bar.style.width).toBe("0%");
  });
});
