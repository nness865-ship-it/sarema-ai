import { beforeEach, describe, expect, it, vi } from "vitest";

const { getAudioContextMock, createAmbientChainMock, loadSampleMock, playHarmoniumNoteMock, resolveHarmoniumSampleMock } = vi.hoisted(() => ({
  getAudioContextMock: vi.fn(),
  createAmbientChainMock: vi.fn(),
  loadSampleMock: vi.fn(),
  playHarmoniumNoteMock: vi.fn(),
  resolveHarmoniumSampleMock: vi.fn(),
}));

vi.mock("../riyazAudio", () => ({ getAudioContext: getAudioContextMock }));
vi.mock("../ambience", () => ({ createAmbientChain: createAmbientChainMock }));
vi.mock("../sampleBank", () => ({ loadSample: loadSampleMock }));
vi.mock("../harmonium", () => ({
  playHarmoniumNote: playHarmoniumNoteMock,
  resolveHarmoniumSample: resolveHarmoniumSampleMock,
}));

import { playSemitoneSequence } from "../earTrainingAudio";

function makeFakeGainNode() {
  return { gain: { value: 0 }, connect: vi.fn() };
}

function makeFakeCtx() {
  return {
    currentTime: 10,
    destination: {} as AudioNode,
    createGain: vi.fn(() => makeFakeGainNode()),
  };
}

beforeEach(() => {
  getAudioContextMock.mockReset();
  createAmbientChainMock.mockReset();
  loadSampleMock.mockReset();
  playHarmoniumNoteMock.mockReset();
  resolveHarmoniumSampleMock.mockReset();

  createAmbientChainMock.mockReturnValue({ input: {} as AudioNode });
  loadSampleMock.mockImplementation(async (_ctx, file: string) => ({ __file: file }) as unknown as AudioBuffer);
  vi.spyOn(globalThis, "setTimeout").mockImplementation((fn: any) => {
    fn();
    return 0 as any;
  });
});

describe("playSemitoneSequence", () => {
  it("resolves each semitone offset to the sample at tonic * 2^(offset/12)", async () => {
    const ctx = makeFakeCtx();
    getAudioContextMock.mockReturnValue(ctx);
    resolveHarmoniumSampleMock.mockReturnValue({ file: "/samples/x.wav", rate: 1 });

    await playSemitoneSequence(220, [0, 12]);

    expect(resolveHarmoniumSampleMock).toHaveBeenNthCalledWith(1, 220);
    expect(resolveHarmoniumSampleMock).toHaveBeenNthCalledWith(2, 440);
  });

  it("loads each distinct sample file only once", async () => {
    const ctx = makeFakeCtx();
    getAudioContextMock.mockReturnValue(ctx);
    resolveHarmoniumSampleMock.mockReturnValue({ file: "/samples/same.wav", rate: 1 });

    await playSemitoneSequence(220, [0, 2, 4]);

    expect(loadSampleMock).toHaveBeenCalledTimes(1);
  });

  it("loads each distinct file separately when offsets resolve to different samples", async () => {
    const ctx = makeFakeCtx();
    getAudioContextMock.mockReturnValue(ctx);
    resolveHarmoniumSampleMock
      .mockReturnValueOnce({ file: "/samples/a.wav", rate: 1 })
      .mockReturnValueOnce({ file: "/samples/b.wav", rate: 1 });

    await playSemitoneSequence(220, [0, 2]);

    expect(loadSampleMock).toHaveBeenCalledTimes(2);
  });

  it("schedules each note at an increasing onset time, spaced by note+gap duration", async () => {
    const ctx = makeFakeCtx();
    getAudioContextMock.mockReturnValue(ctx);
    resolveHarmoniumSampleMock.mockReturnValue({ file: "/samples/x.wav", rate: 1 });

    await playSemitoneSequence(220, [0, 0, 0]);

    expect(playHarmoniumNoteMock).toHaveBeenCalledTimes(3);
    const onsets = playHarmoniumNoteMock.mock.calls.map((call) => call[3]);
    // starts at ctx.currentTime + 0.1, then each 0.7s (0.55 note + 0.15 gap) apart
    expect(onsets[0]).toBeCloseTo(10.1, 5);
    expect(onsets[1]).toBeCloseTo(10.8, 5);
    expect(onsets[2]).toBeCloseTo(11.5, 5);
  });

  it("does not schedule a note whose sample buffer failed to resolve", async () => {
    const ctx = makeFakeCtx();
    getAudioContextMock.mockReturnValue(ctx);
    resolveHarmoniumSampleMock.mockReturnValue({ file: "/samples/x.wav", rate: 1 });
    loadSampleMock.mockResolvedValue(undefined);

    await playSemitoneSequence(220, [0]);

    expect(playHarmoniumNoteMock).not.toHaveBeenCalled();
  });

  it("waits roughly the total sequence duration before resolving", async () => {
    const ctx = makeFakeCtx();
    getAudioContextMock.mockReturnValue(ctx);
    resolveHarmoniumSampleMock.mockReturnValue({ file: "/samples/x.wav", rate: 1 });
    const setTimeoutSpy = vi.spyOn(globalThis, "setTimeout").mockImplementation((fn: any) => {
      fn();
      return 0 as any;
    });

    await playSemitoneSequence(220, [0, 0]);

    // 0.1s lead-in + 2 notes * 0.7s each = 1.5s = 1500ms
    expect(setTimeoutSpy).toHaveBeenCalledWith(expect.any(Function), expect.closeTo(1500, 0));
  });
});
