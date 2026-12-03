import { describe, expect, it } from "vitest";
import { reportSaveFailure, type SaveFeedbackDetail } from "../saveFeedback";

describe("reportSaveFailure", () => {
  it("dispatches a sarema:save-feedback event on window", () => {
    let received: CustomEvent<SaveFeedbackDetail> | null = null;
    const listener = (e: Event) => {
      received = e as CustomEvent<SaveFeedbackDetail>;
    };
    window.addEventListener("sarema:save-feedback", listener);
    try {
      reportSaveFailure("disk is full");
      expect(received).not.toBeNull();
      expect(received!.detail).toEqual({ ok: false, message: "disk is full" });
    } finally {
      window.removeEventListener("sarema:save-feedback", listener);
    }
  });

  it("always reports ok: false, since this function exists only for failures", () => {
    let received: CustomEvent<SaveFeedbackDetail> | null = null;
    const listener = (e: Event) => {
      received = e as CustomEvent<SaveFeedbackDetail>;
    };
    window.addEventListener("sarema:save-feedback", listener);
    try {
      reportSaveFailure("anything");
      expect(received!.detail.ok).toBe(false);
    } finally {
      window.removeEventListener("sarema:save-feedback", listener);
    }
  });
});
