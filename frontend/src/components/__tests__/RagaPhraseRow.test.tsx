import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
  getRagaLibraryPhraseMock,
  getAudioContextMock,
  createAmbientChainMock,
  loadSampleMock,
  playHarmoniumNoteMock,
  resolveHarmoniumSampleMock,
} = vi.hoisted(() => ({
  getRagaLibraryPhraseMock: vi.fn(),
  getAudioContextMock: vi.fn(),
  createAmbientChainMock: vi.fn(),
  loadSampleMock: vi.fn(),
  playHarmoniumNoteMock: vi.fn(),
  resolveHarmoniumSampleMock: vi.fn(),
}));

vi.mock("../../services/api", () => ({ getRagaLibraryPhrase: getRagaLibraryPhraseMock }));
vi.mock("../../utils/riyazAudio", () => ({ getAudioContext: getAudioContextMock }));
vi.mock("../../utils/ambience", () => ({ createAmbientChain: createAmbientChainMock }));
vi.mock("../../utils/sampleBank", () => ({ loadSample: loadSampleMock }));
vi.mock("../../utils/harmonium", () => ({
  playHarmoniumNote: playHarmoniumNoteMock,
  resolveHarmoniumSample: resolveHarmoniumSampleMock,
}));

import RagaPhraseRow from "../RagaPhraseRow";

function makeFakeCtx() {
  return {
    currentTime: 10,
    destination: {} as AudioNode,
    createGain: vi.fn(() => ({ gain: { value: 0 }, connect: vi.fn() })),
  };
}

function note(short: string) {
  return { short, sargam: short, display: short, semitone: 0 };
}

afterEach(() => {
  cleanup();
  getRagaLibraryPhraseMock.mockReset();
  getAudioContextMock.mockReset();
  createAmbientChainMock.mockReset();
  loadSampleMock.mockReset();
  playHarmoniumNoteMock.mockReset();
  resolveHarmoniumSampleMock.mockReset();
});

beforeEach(() => {
  getAudioContextMock.mockReturnValue(makeFakeCtx());
  createAmbientChainMock.mockReturnValue({ input: {} as AudioNode });
  resolveHarmoniumSampleMock.mockReturnValue({ file: "/samples/x.wav", rate: 1 });
  loadSampleMock.mockResolvedValue({} as AudioBuffer);
});

describe("RagaPhraseRow", () => {
  it("does not fetch the phrase until played", () => {
    render(<RagaPhraseRow ragaName="Yaman" phraseType="pakad" label="Pakad" tonicHz={261.6} />);
    expect(getRagaLibraryPhraseMock).not.toHaveBeenCalled();
  });

  it("fetches and renders the phrase's notes once played", async () => {
    getRagaLibraryPhraseMock.mockResolvedValue({ notes: [note("Sa"), note("Re")] });
    const user = userEvent.setup();
    render(<RagaPhraseRow ragaName="Yaman" phraseType="pakad" label="Pakad" tonicHz={261.6} />);
    await user.click(screen.getByRole("button"));
    await waitFor(() => expect(getRagaLibraryPhraseMock).toHaveBeenCalledWith("Yaman", "pakad"));
    expect(screen.getByText("S")).toBeTruthy();
    expect(screen.getByText("R")).toBeTruthy();
  });

  it("shows an error message when the phrase fails to load", async () => {
    getRagaLibraryPhraseMock.mockRejectedValue(new Error("network down"));
    const user = userEvent.setup();
    render(<RagaPhraseRow ragaName="Yaman" phraseType="pakad" label="Pakad" tonicHz={261.6} />);
    await user.click(screen.getByRole("button"));
    await waitFor(() => expect(screen.getByText("Couldn't load this phrase.")).toBeTruthy());
  });

  it("does not re-fetch the phrase on a second play", async () => {
    getRagaLibraryPhraseMock.mockResolvedValue({ notes: [note("Sa")] });
    const user = userEvent.setup();
    render(<RagaPhraseRow ragaName="Yaman" phraseType="pakad" label="Pakad" tonicHz={261.6} />);
    await user.click(screen.getByRole("button"));
    await waitFor(() => expect(screen.getByText("S")).toBeTruthy());
    await user.click(screen.getByRole("button"));
    expect(getRagaLibraryPhraseMock).toHaveBeenCalledTimes(1);
  });

  it("resolves each note's sample using tonicHz and the note's semitone offset", async () => {
    getRagaLibraryPhraseMock.mockResolvedValue({ notes: [{ short: "Sa", sargam: "Sa", display: "Sa", semitone: 0 }] });
    const user = userEvent.setup();
    render(<RagaPhraseRow ragaName="Yaman" phraseType="pakad" label="Pakad" tonicHz={200} />);
    await user.click(screen.getByRole("button"));
    await waitFor(() => expect(resolveHarmoniumSampleMock).toHaveBeenCalled());
    // Sa has semitone 0, so the resolved frequency should be exactly tonicHz
    expect(resolveHarmoniumSampleMock).toHaveBeenCalledWith(200);
  });

  it("does nothing when the loaded phrase has no notes", async () => {
    getRagaLibraryPhraseMock.mockResolvedValue({ notes: [] });
    const user = userEvent.setup();
    render(<RagaPhraseRow ragaName="Yaman" phraseType="pakad" label="Pakad" tonicHz={261.6} />);
    await user.click(screen.getByRole("button"));
    await waitFor(() => expect(getRagaLibraryPhraseMock).toHaveBeenCalled());
    expect(getAudioContextMock).not.toHaveBeenCalled();
  });

  it("falls back to the raw sargam label for a short code with no known definition", async () => {
    getRagaLibraryPhraseMock.mockResolvedValue({ notes: [{ short: "???", sargam: "Xa", display: "Xa", semitone: 0 }] });
    const user = userEvent.setup();
    render(<RagaPhraseRow ragaName="Yaman" phraseType="pakad" label="Pakad" tonicHz={261.6} />);
    await user.click(screen.getByRole("button"));
    await waitFor(() => expect(screen.getByText("Xa")).toBeTruthy());
  });
});
