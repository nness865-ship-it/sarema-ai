import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { downloadBlob, renderHarmoniumWav, renderNotationImage } from "../bandishExport";
import { emptyRest } from "../musicModel";

describe("downloadBlob", () => {
  let createObjectURLSpy: ReturnType<typeof vi.spyOn>;
  let revokeObjectURLSpy: ReturnType<typeof vi.spyOn>;
  let clickSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    createObjectURLSpy = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:fake-url");
    revokeObjectURLSpy = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  });

  afterEach(() => {
    createObjectURLSpy.mockRestore();
    revokeObjectURLSpy.mockRestore();
    clickSpy.mockRestore();
  });

  it("creates an object URL from the given blob", () => {
    const blob = new Blob(["data"]);
    downloadBlob(blob, "export.wav");
    expect(createObjectURLSpy).toHaveBeenCalledWith(blob);
  });

  it("triggers a click to actually start the download", () => {
    downloadBlob(new Blob(["data"]), "export.wav");
    expect(clickSpy).toHaveBeenCalledTimes(1);
  });

  it("revokes the object URL after triggering the download", () => {
    downloadBlob(new Blob(["data"]), "export.wav");
    expect(revokeObjectURLSpy).toHaveBeenCalledWith("blob:fake-url");
  });
});

describe("renderNotationImage", () => {
  it("returns null rather than throwing when no 2D canvas context is available", () => {
    // jsdom has no real canvas backend by default, so getContext("2d") is
    // null here - renderNotationImage must handle that gracefully.
    const result = renderNotationImage({
      title: "My Bandish",
      raga: "Yaman",
      taal: "Teentaal",
      sthayiNotation: "S R G M",
      sthayiLyrics: "",
      antaraNotation: "",
      antaraLyrics: "",
    });
    expect(result).toBeNull();
  });
});

describe("renderHarmoniumWav", () => {
  it("rejects when there are no notes to render across any section", async () => {
    await expect(renderHarmoniumWav([{ notes: [emptyRest(), emptyRest()] }], 261.6, 80)).rejects.toThrow(
      "Nothing to render"
    );
  });

  it("rejects when there are no sections at all", async () => {
    await expect(renderHarmoniumWav([], 261.6, 80)).rejects.toThrow("Nothing to render");
  });
});
