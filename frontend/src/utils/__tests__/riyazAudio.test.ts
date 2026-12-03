import { beforeEach, describe, expect, it, vi } from "vitest";

class FakeAudioContext {
  state = "running";
  resume = vi.fn();
}

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal("AudioContext", FakeAudioContext);
});

describe("getAudioContext", () => {
  it("creates an AudioContext on first call", async () => {
    const { getAudioContext } = await import("../riyazAudio");
    const ctx = getAudioContext();
    expect(ctx).toBeInstanceOf(FakeAudioContext);
  });

  it("returns the same instance on repeated calls (a singleton)", async () => {
    const { getAudioContext } = await import("../riyazAudio");
    const first = getAudioContext();
    const second = getAudioContext();
    expect(first).toBe(second);
  });

  it("resumes the context when it is suspended", async () => {
    const { getAudioContext } = await import("../riyazAudio");
    const ctx = getAudioContext() as unknown as FakeAudioContext;
    ctx.state = "suspended";
    getAudioContext();
    expect(ctx.resume).toHaveBeenCalledTimes(1);
  });

  it("does not call resume when the context is already running", async () => {
    const { getAudioContext } = await import("../riyazAudio");
    const ctx = getAudioContext() as unknown as FakeAudioContext;
    getAudioContext();
    expect(ctx.resume).not.toHaveBeenCalled();
  });
});
