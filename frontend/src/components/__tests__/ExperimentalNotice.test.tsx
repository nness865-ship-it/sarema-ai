import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import ExperimentalNotice from "../ExperimentalNotice";

afterEach(() => {
  cleanup();
});

describe("ExperimentalNotice", () => {
  it("renders nothing when given no modules", () => {
    const { container } = render(<ExperimentalNotice modules={{}} />);
    expect(container.firstChild).toBeNull();
  });

  it("maps a known module key to its friendly label", () => {
    render(<ExperimentalNotice modules={{ source_separation: { status: "unavailable", reason: "no model" } }} />);
    expect(screen.getByText("Vocal/accompaniment separation")).toBeTruthy();
  });

  it("falls back to the raw key for an unknown module", () => {
    render(<ExperimentalNotice modules={{ some_future_module: { status: "unavailable", reason: "" } }} />);
    expect(screen.getByText("some_future_module")).toBeTruthy();
  });

  it("maps a known status to its friendly label", () => {
    render(<ExperimentalNotice modules={{ raga_identification: { status: "heuristic", reason: "rule-based" } }} />);
    expect(screen.getByText("Heuristic (not a trained model)")).toBeTruthy();
  });

  it("falls back to the raw status for an unknown status value", () => {
    render(<ExperimentalNotice modules={{ taan_detection: { status: "weird-status", reason: "" } }} />);
    expect(screen.getByText("weird-status")).toBeTruthy();
  });

  it("shows the given reason text", () => {
    render(<ExperimentalNotice modules={{ taal_analysis: { status: "partial", reason: "tempo only, no taal id" } }} />);
    expect(screen.getByText("— tempo only, no taal id")).toBeTruthy();
  });

  it("falls back to a generic message when no reason is given", () => {
    // @ts-expect-error -- reason omitted on purpose to exercise the fallback
    render(<ExperimentalNotice modules={{ section_detection: { status: "heuristic" } }} />);
    expect(screen.getByText("— no further detail available")).toBeTruthy();
  });

  it("renders one entry per module, in object key order", () => {
    render(
      <ExperimentalNotice
        modules={{
          source_separation: { status: "unavailable", reason: "a" },
          taan_detection: { status: "heuristic", reason: "b" },
        }}
      />
    );
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0].textContent).toContain("Vocal/accompaniment separation");
    expect(items[1].textContent).toContain("Taan detection");
  });
});
