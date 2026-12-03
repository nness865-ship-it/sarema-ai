import { beforeEach, describe, expect, it } from "vitest";
import { clearPendingPhrase, getPendingPhrase, setPendingPhrase } from "../pendingPhrase";
import { clearPendingChatTaal, getPendingChatTaal, setPendingChatTaal } from "../pendingChatTaal";
import { consumePendingGuruPrompt, setPendingGuruPrompt } from "../pendingGuruPrompt";
import type { BuiltTaalMatra } from "../../types/analysis";

describe("pendingPhrase handoff", () => {
  beforeEach(() => localStorage.clear());

  it("returns null when nothing is pending", () => {
    expect(getPendingPhrase()).toBeNull();
  });

  it("stores and recalls a pending phrase with a name", () => {
    setPendingPhrase("S R G M", "My phrase");
    const pending = getPendingPhrase();
    expect(pending?.text).toBe("S R G M");
    expect(pending?.name).toBe("My phrase");
    expect(typeof pending?.createdAt).toBe("number");
  });

  it("allows omitting the optional name", () => {
    setPendingPhrase("S R G M");
    expect(getPendingPhrase()?.name).toBeUndefined();
  });

  it("clearing removes the pending phrase", () => {
    setPendingPhrase("S R G M");
    clearPendingPhrase();
    expect(getPendingPhrase()).toBeNull();
  });

  it("returns null for corrupt stored JSON instead of throwing", () => {
    localStorage.setItem("sarema:pending_phrase", "{not valid");
    expect(getPendingPhrase()).toBeNull();
  });
});

describe("pendingChatTaal handoff", () => {
  beforeEach(() => localStorage.clear());

  const matras: BuiltTaalMatra[] = [{ role: "sam", bols: ["dha"] }];

  it("returns null when nothing is pending", () => {
    expect(getPendingChatTaal()).toBeNull();
  });

  it("stores and recalls a built taal structure", () => {
    setPendingChatTaal(matras);
    expect(getPendingChatTaal()?.matras).toEqual(matras);
  });

  it("clearing removes the pending taal", () => {
    setPendingChatTaal(matras);
    clearPendingChatTaal();
    expect(getPendingChatTaal()).toBeNull();
  });

  it("returns null for corrupt stored JSON instead of throwing", () => {
    localStorage.setItem("sarema:pending_chat_taal", "{not valid");
    expect(getPendingChatTaal()).toBeNull();
  });
});

describe("pendingGuruPrompt handoff", () => {
  beforeEach(() => localStorage.clear());

  it("returns null when nothing is pending", () => {
    expect(consumePendingGuruPrompt()).toBeNull();
  });

  it("consuming returns the stored text and removes it (read-once)", () => {
    setPendingGuruPrompt("What's the pakad of Yaman?");
    expect(consumePendingGuruPrompt()).toBe("What's the pakad of Yaman?");
    expect(consumePendingGuruPrompt()).toBeNull();
  });

  it("overwrites a previously pending prompt with a new one", () => {
    setPendingGuruPrompt("first question");
    setPendingGuruPrompt("second question");
    expect(consumePendingGuruPrompt()).toBe("second question");
  });
});
