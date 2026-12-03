import { beforeEach, describe, expect, it, vi } from "vitest";
import { getGuruSessionId } from "../guruSession";

const KEY = "sarema:guru_session_id";

describe("getGuruSessionId", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("generates and persists a new id on first call", () => {
    const id = getGuruSessionId();
    expect(id).toBeTruthy();
    expect(localStorage.getItem(KEY)).toBe(id);
  });

  it("returns the same id on every subsequent call", () => {
    const first = getGuruSessionId();
    const second = getGuruSessionId();
    expect(second).toBe(first);
  });

  it("reuses an id that was already stored rather than generating a new one", () => {
    localStorage.setItem(KEY, "existing-id-123");
    expect(getGuruSessionId()).toBe("existing-id-123");
  });

  it("falls back to an in-memory id when localStorage is unavailable, and keeps returning that same fallback id", () => {
    const getSpy = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("storage disabled");
    });
    const setSpy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("storage disabled");
    });
    const first = getGuruSessionId();
    const second = getGuruSessionId();
    expect(first).toBeTruthy();
    expect(second).toBe(first);
    getSpy.mockRestore();
    setSpy.mockRestore();
  });
});
