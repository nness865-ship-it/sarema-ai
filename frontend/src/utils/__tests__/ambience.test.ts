import { describe, expect, it } from "vitest";
import { applyLoopFade } from "../ambience";

function makeFakeBuffer(samples: number[], sampleRate = 100, numberOfChannels = 1): AudioBuffer {
  const channels = Array.from({ length: numberOfChannels }, () => Float32Array.from(samples));
  return {
    sampleRate,
    length: samples.length,
    numberOfChannels,
    getChannelData: (ch: number) => channels[ch],
  } as unknown as AudioBuffer;
}

describe("applyLoopFade", () => {
  it("fades the start up from 0 and the end down to 0, leaving the middle untouched", () => {
    // sampleRate=100, fadeSeconds=0.08 -> fadeSamples = floor(100*0.08) = 8
    const samples = Array.from({ length: 20 }, () => 1);
    const buffer = makeFakeBuffer(samples, 100);
    applyLoopFade(buffer, 0.08);
    const data = buffer.getChannelData(0);
    expect(data[0]).toBe(0); // i=0 -> gain 0
    expect(data[7]).toBeCloseTo(7 / 8, 5);
    expect(data[8]).toBe(1); // untouched middle
    expect(data[11]).toBe(1); // untouched middle
    expect(data[19]).toBe(0); // last sample -> gain 0
    expect(data[12]).toBeCloseTo(7 / 8, 5); // mirrored fade-out
  });

  it("applies the fade identically across every channel", () => {
    const samples = Array.from({ length: 20 }, () => 1);
    const buffer = makeFakeBuffer(samples, 100, 2);
    applyLoopFade(buffer, 0.08);
    expect(buffer.getChannelData(0)[0]).toBe(0);
    expect(buffer.getChannelData(1)[0]).toBe(0);
  });

  it("clamps the fade length to at most half the buffer when the requested fade is longer", () => {
    // sampleRate=100, fadeSeconds=10 -> fadeSamples would be 1000, but buffer is only 10 long
    const samples = Array.from({ length: 10 }, () => 1);
    const buffer = makeFakeBuffer(samples, 100);
    applyLoopFade(buffer, 10);
    const data = buffer.getChannelData(0);
    // clamped to length/2 = 5 samples of fade on each side
    expect(data[0]).toBe(0);
    expect(data[9]).toBe(0);
  });

  it("only fades a given buffer once, even if called again (idempotent via WeakSet tracking)", () => {
    const samples = Array.from({ length: 20 }, () => 1);
    const buffer = makeFakeBuffer(samples, 100);
    applyLoopFade(buffer, 0.08);
    const afterFirst = Array.from(buffer.getChannelData(0));
    applyLoopFade(buffer, 0.08); // same buffer object, should be a no-op
    const afterSecond = Array.from(buffer.getChannelData(0));
    expect(afterSecond).toEqual(afterFirst);
  });
});
