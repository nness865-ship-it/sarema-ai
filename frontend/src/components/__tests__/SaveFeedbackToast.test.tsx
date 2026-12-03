import { act } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SaveFeedbackToast from "../SaveFeedbackToast";
import { reportSaveFailure } from "../../utils/saveFeedback";

afterEach(() => {
  cleanup();
});

describe("SaveFeedbackToast", () => {
  it("renders nothing until a save-failure event fires", () => {
    const { container } = render(<SaveFeedbackToast />);
    expect(container.firstChild).toBeNull();
    act(() => reportSaveFailure("disk is full"));
    expect(screen.getByText("disk is full")).toBeTruthy();
  });

  it("shows the Save failed heading alongside the message", () => {
    render(<SaveFeedbackToast />);
    act(() => reportSaveFailure("quota exceeded"));
    expect(screen.getByText("Save failed")).toBeTruthy();
    expect(screen.getByText("quota exceeded")).toBeTruthy();
  });

  it("dismisses the toast when the close button is clicked", async () => {
    const user = userEvent.setup();
    render(<SaveFeedbackToast />);
    act(() => reportSaveFailure("disk is full"));
    await user.click(screen.getByText("✕"));
    expect(screen.queryByText("disk is full")).toBeNull();
  });

  it("replaces the message when a second failure event fires", () => {
    render(<SaveFeedbackToast />);
    act(() => reportSaveFailure("first failure"));
    act(() => reportSaveFailure("second failure"));
    expect(screen.queryByText("first failure")).toBeNull();
    expect(screen.getByText("second failure")).toBeTruthy();
  });

  it("ignores an ok:true event on the same bus", () => {
    render(<SaveFeedbackToast />);
    act(() => {
      window.dispatchEvent(new CustomEvent("sarema:save-feedback", { detail: { ok: true, message: "all fine" } }));
    });
    expect(screen.queryByText("all fine")).toBeNull();
  });

  describe("auto-dismiss timeout", () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it("auto-dismisses after 6 seconds", () => {
      render(<SaveFeedbackToast />);
      act(() => reportSaveFailure("disk is full"));
      expect(screen.getByText("disk is full")).toBeTruthy();
      act(() => vi.advanceTimersByTime(6000));
      expect(screen.queryByText("disk is full")).toBeNull();
    });
  });

  it("removes its event listener on unmount", () => {
    const { unmount } = render(<SaveFeedbackToast />);
    const removeSpy = vi.spyOn(window, "removeEventListener");
    unmount();
    expect(removeSpy).toHaveBeenCalledWith("sarema:save-feedback", expect.any(Function));
    removeSpy.mockRestore();
  });
});
