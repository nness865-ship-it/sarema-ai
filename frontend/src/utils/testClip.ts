import { getAudioContext, getDroneTap } from "./riyazAudio";

/**
 * Records what the pitch detector works with: the microphone (left channel)
 * and the tanpura's own output (right channel), sample-aligned exactly as the
 * detector sees them, so a problem heard in a real room can be replayed and
 * fixed offline. Saved as a float WAV with the session's details (Sa, sample
 * rate, the browser's reported audio latencies) in an extra "smta" chunk,
 * which audio players ignore.
 */
export async function recordTestClip(
  seconds: number,
  info: Record<string, unknown>,
  onProgress: (secondsLeft: number) => void,
): Promise<void> {
  const ctx = getAudioContext();
  if (ctx.state === "suspended") await ctx.resume();
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  });
  const source = ctx.createMediaStreamSource(stream);
  const merger = ctx.createChannelMerger(2);
  source.connect(merger, 0, 0);
  const tap = getDroneTap();
  tap.connect(merger, 0, 1);
  // ScriptProcessor is deprecated but needs no separate worklet file, and is
  // fine for a one-off recording.
  const proc = ctx.createScriptProcessor(4096, 2, 2);
  const mute = ctx.createGain();
  mute.gain.value = 0;
  merger.connect(proc).connect(mute).connect(ctx.destination);

  const total = Math.round(seconds * ctx.sampleRate);
  const left = new Float32Array(total);
  const right = new Float32Array(total);
  let n = 0;
  await new Promise<void>((resolve) => {
    proc.onaudioprocess = (e) => {
      const a = e.inputBuffer.getChannelData(0);
      const b = e.inputBuffer.getChannelData(1);
      const m = Math.min(a.length, total - n);
      left.set(a.subarray(0, m), n);
      right.set(b.subarray(0, m), n);
      n += m;
      onProgress(Math.ceil((total - n) / ctx.sampleRate));
      if (n >= total) resolve();
    };
  });
  proc.onaudioprocess = null;
  merger.disconnect();
  tap.disconnect(merger);
  source.disconnect();
  proc.disconnect();
  stream.getTracks().forEach((t) => t.stop());

  const meta = {
    ...info,
    sampleRate: ctx.sampleRate,
    baseLatency: ctx.baseLatency,
    outputLatency: (ctx as AudioContext & { outputLatency?: number }).outputLatency,
    micLabel: stream.getAudioTracks()[0]?.label,
    micSettings: stream.getAudioTracks()[0]?.getSettings(),
    userAgent: navigator.userAgent,
    recordedAt: new Date().toISOString(),
  };
  const blob = encodeWav(left, right, ctx.sampleRate, JSON.stringify(meta));
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `sarema-test-clip-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.wav`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** 2-channel 32-bit float WAV, plus a "smta" chunk holding `meta`. */
export function encodeWav(left: Float32Array, right: Float32Array, sampleRate: number, meta: string): Blob {
  const metaBytes = new TextEncoder().encode(meta);
  const metaLen = metaBytes.length + (metaBytes.length % 2); // chunks are word-aligned
  const dataLen = left.length * 2 * 4;
  const buf = new ArrayBuffer(12 + 24 + (8 + metaLen) + 8 + dataLen);
  const v = new DataView(buf);
  let p = 0;
  const str = (s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(p++, s.charCodeAt(i));
  };
  const u32 = (x: number) => {
    v.setUint32(p, x, true);
    p += 4;
  };
  const u16 = (x: number) => {
    v.setUint16(p, x, true);
    p += 2;
  };
  str("RIFF");
  u32(buf.byteLength - 8);
  str("WAVE");
  str("fmt ");
  u32(16);
  u16(3); // IEEE float
  u16(2);
  u32(sampleRate);
  u32(sampleRate * 2 * 4);
  u16(2 * 4);
  u16(32);
  str("smta");
  u32(metaLen);
  new Uint8Array(buf, p, metaBytes.length).set(metaBytes);
  p += metaLen;
  str("data");
  u32(dataLen);
  for (let i = 0; i < left.length; i++) {
    v.setFloat32(p, left[i], true);
    v.setFloat32(p + 4, right[i], true);
    p += 8;
  }
  return new Blob([buf], { type: "audio/wav" });
}
