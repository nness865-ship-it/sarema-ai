import { act } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ConfirmDeleteButton from "../ConfirmDeleteButton";

afterEach(() => {
  cleanup();
});

describe("ConfirmDeleteButton", () => {
  it("shows a single delete control before anything is clicked", () => {
    render(<ConfirmDeleteButton onConfirm={() => {}} />);
    expect(screen.getByTitle("Delete")).toBeTruthy();
    expect(screen.queryByTitle("Confirm delete")).toBeNull();
    expect(screen.queryByTitle("Cancel")).toBeNull();
  });

  it("does not call onConfirm on the first click - it only arms the control", async () => {
    const onConfirm = vi.fn();
    const user = userEvent.setup();
    render(<ConfirmDeleteButton onConfirm={onConfirm} />);

    await user.click(screen.getByTitle("Delete"));

    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByTitle("Confirm delete")).toBeTruthy();
    expect(screen.getByTitle("Cancel")).toBeTruthy();
  });

  it("calls onConfirm when the confirm icon is clicked after arming", async () => {
    const onConfirm = vi.fn();
    const user = userEvent.setup();
    render(<ConfirmDeleteButton onConfirm={onConfirm} />);

    await user.click(screen.getByTitle("Delete"));
    await user.click(screen.getByTitle("Confirm delete"));

    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("goes back to the single delete control after cancel, without calling onConfirm", async () => {
    const onConfirm = vi.fn();
    const user = userEvent.setup();
    render(<ConfirmDeleteButton onConfirm={onConfirm} />);

    await user.click(screen.getByTitle("Delete"));
    await user.click(screen.getByTitle("Cancel"));

    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByTitle("Delete")).toBeTruthy();
    expect(screen.queryByTitle("Confirm delete")).toBeNull();
  });

  it("uses the given title for the initial delete control", () => {
    render(<ConfirmDeleteButton onConfirm={() => {}} title="Remove phrase" />);
    expect(screen.getByTitle("Remove phrase")).toBeTruthy();
  });

  describe("auto-disarm timeout", () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it("disarms itself back to the single delete control after the timeout elapses", () => {
      render(<ConfirmDeleteButton onConfirm={() => {}} />);

      fireEvent.click(screen.getByTitle("Delete"));
      expect(screen.getByTitle("Confirm delete")).toBeTruthy();

      act(() => {
        vi.advanceTimersByTime(4000);
      });

      expect(screen.getByTitle("Delete")).toBeTruthy();
      expect(screen.queryByTitle("Confirm delete")).toBeNull();
    });
  });
});
