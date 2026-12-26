/**
 * Ch.36: export a composed phrase as readable notation (PNG image) and, on
 * the harmonium engine this app already has real samples for, as a
 * rendered audio file. This is deliberately a SIMPLER render than the live
 * "Fit a Phrase to a Taal" player above (harmonium only, one steady beat
 * per note, no tabla, no taal-fitting, no reverb chain) — stated plainly
 * in the UI rather than implied to be a studio-quality or taal-accurate
 * mix. For the full taal-synced sound, the existing "Check rhythmic fit"
 * hand-off into PaltaTaalPlayer is still the real tool for that.
 */
import { resolveHarmoniumSample, playHarmoniumNote } from "./harmonium";
import { SWAR_SHORT_MAP } from "./swarShorts";
import type { MusicNote } from "./musicModel";

const sampleCache = new Map<string, Promise<AudioBuffer>>();

async function loadSampleWith(ctx: BaseAudioContext, url: string): Promise<AudioBuffer> {
  let p = sampleCache.get(url);
  if (!p) {
    p = fetch(url)
      .then((r) => r.arrayBuffer())
      .then((buf) => ctx.decodeAudioData(buf));
    sampleCache.set(url, p);
  }
  return p;
}

/** Encodes a rendered AudioBuffer as a 16-bit PCM WAV Blob. */
function audioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const numFrames = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numFrames * blockAlign;
  const bufferOut = new ArrayBuffer(44 + dataSize);
  const view = new DataView(bufferOut);

  const writeString = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeString(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeString(36, "data");
  view.setUint32(40, dataSize, true);

  const channelData = Array.from({ length: numChannels }, (_, c) => buffer.getChannelData(c));
  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = Math.max(-1, Math.min(1, channelData[c][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([bufferOut], { type: "audio/wav" });
}

export async function renderHarmoniumWav(sections: { notes: MusicNote[] }[], tonicHz: number, bpm: number): Promise<Blob> {
  const secondsPerNote = 60 / Math.max(bpm, 1);
  const flatNotes = sections.flatMap((s) => s.notes.filter((n) => n.short));
  if (flatNotes.length === 0) throw new Error("Nothing to render — write some notes first.");

  const totalSeconds = flatNotes.length * secondsPerNote + 1;
  const sampleRate = 44100;
  const offlineCtx = new OfflineAudioContext(2, Math.ceil(totalSeconds * sampleRate), sampleRate);

  const resolved = flatNotes.map((n) => {
    const def = SWAR_SHORT_MAP[n.short!];
    const freq = tonicHz * Math.pow(2, (def.semitone + n.octave * 12) / 12);
    return resolveHarmoniumSample(freq);
  });
  const uniqueFiles = Array.from(new Set(resolved.map((r) => r.file)));
  const buffers = new Map(await Promise.all(uniqueFiles.map(async (f) => [f, await loadSampleWith(offlineCtx, f)] as const)));

  resolved.forEach((r, i) => {
    const buffer = buffers.get(r.file);
    if (buffer) {
      playHarmoniumNote(offlineCtx, offlineCtx.destination, buffer, i * secondsPerNote, r.rate, secondsPerNote * 0.95, 0.7);
    }
  });

  const rendered = await offlineCtx.startRendering();
  return audioBufferToWavBlob(rendered);
}

export function renderNotationImage(opts: {
  title: string;
  raga: string;
  taal: string;
  sthayiNotation: string;
  sthayiLyrics: string;
  antaraNotation: string;
  antaraLyrics: string;
}): Blob | null {
  const canvas = document.createElement("canvas");
  canvas.width = 1000;
  canvas.height = 600;
  const g = canvas.getContext("2d");
  if (!g) return null;

  g.fillStyle = "#15130f";
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = "#e9c46a";
  g.font = "bold 34px Georgia, serif";
  g.fillText(opts.title || "Untitled bandish", 40, 60);
  g.fillStyle = "#cbbfae";
  g.font = "18px Georgia, serif";
  g.fillText(`Raga ${opts.raga}  ·  ${opts.taal}`, 40, 95);

  let y = 150;
  const drawSection = (label: string, notation: string, lyrics: string) => {
    g.fillStyle = "#e9c46a";
    g.font = "bold 22px Georgia, serif";
    g.fillText(label, 40, y);
    y += 36;
    g.fillStyle = "#f3ece0";
    g.font = "26px 'Courier New', monospace";
    g.fillText(notation || "(empty)", 40, y);
    y += 36;
    if (lyrics) {
      g.fillStyle = "#cbbfae";
      g.font = "italic 18px Georgia, serif";
      for (const line of lyrics.split("\n")) {
        g.fillText(line, 40, y);
        y += 26;
      }
    }
    y += 40;
  };

  drawSection("Sthayi", opts.sthayiNotation, opts.sthayiLyrics);
  drawSection("Antara", opts.antaraNotation, opts.antaraLyrics);

  g.fillStyle = "#8a8070";
  g.font = "14px Georgia, serif";
  g.fillText("Exported from SaReMa AI — sargam notation, not audio", 40, canvas.height - 30);

  const dataUrl = canvas.toDataURL("image/png");
  const byteString = atob(dataUrl.split(",")[1]);
  const bytes = new Uint8Array(byteString.length);
  for (let i = 0; i < byteString.length; i++) bytes[i] = byteString.charCodeAt(i);
  return new Blob([bytes], { type: "image/png" });
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
