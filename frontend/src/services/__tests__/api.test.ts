import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TaalDef } from "../../types/analysis";

const TOKEN_KEY = "sarema:auth_token";

function fakeResponse(body: unknown, ok = true, statusText = "Error"): Response {
  return {
    ok,
    statusText,
    json: async () => body,
    blob: async () => new Blob([JSON.stringify(body)]),
  } as unknown as Response;
}

beforeEach(() => {
  localStorage.clear();
  vi.resetModules();
  vi.restoreAllMocks();
});

describe("authHeaders / withAuthQuery (via uploadAudio / audioUrl)", () => {
  it("sends no Authorization header when no token is stored", async () => {
    const fetchMock = vi.fn().mockResolvedValue(fakeResponse({ job_id: "j1", filename: "a.wav" }));
    vi.stubGlobal("fetch", fetchMock);
    const { uploadAudio } = await import("../api");
    await uploadAudio(new File(["x"], "a.wav"));
    const [, options] = fetchMock.mock.calls[0];
    expect(options.headers.Authorization).toBeUndefined();
  });

  it("sends a Bearer Authorization header when a token is stored", async () => {
    localStorage.setItem(TOKEN_KEY, "my-token");
    const fetchMock = vi.fn().mockResolvedValue(fakeResponse({ job_id: "j1", filename: "a.wav" }));
    vi.stubGlobal("fetch", fetchMock);
    const { uploadAudio } = await import("../api");
    await uploadAudio(new File(["x"], "a.wav"));
    const [, options] = fetchMock.mock.calls[0];
    expect(options.headers.Authorization).toBe("Bearer my-token");
  });

  it("audioUrl returns the plain url with no token present", async () => {
    const { audioUrl } = await import("../api");
    expect(audioUrl("j1")).not.toContain("token=");
  });

  it("audioUrl appends an encoded token query param when a token is stored", async () => {
    localStorage.setItem(TOKEN_KEY, "a token with spaces");
    const { audioUrl } = await import("../api");
    expect(audioUrl("j1")).toContain(`token=${encodeURIComponent("a token with spaces")}`);
  });
});

describe("handle() error/success behavior (via getStatus)", () => {
  it("resolves with the parsed body on a successful response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(fakeResponse({ job_id: "j1", status: "processing", stage: "queued", progress: 0.5 })));
    const { getStatus } = await import("../api");
    const result = await getStatus("j1");
    expect(result.status).toBe("processing");
  });

  it("throws an error using the response body's detail field on failure", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(fakeResponse({ detail: "job not found" }, false)));
    const { getStatus } = await import("../api");
    await expect(getStatus("nope")).rejects.toThrow("job not found");
  });

  it("falls back to the response's statusText when the body isn't valid JSON", async () => {
    const res = {
      ok: false,
      statusText: "Internal Server Error",
      json: async () => {
        throw new Error("not json");
      },
    } as unknown as Response;
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(res));
    const { getStatus } = await import("../api");
    await expect(getStatus("nope")).rejects.toThrow("Internal Server Error");
  });
});

describe("getStatus request shape", () => {
  it("fetches the per-job status endpoint with auth headers", async () => {
    localStorage.setItem(TOKEN_KEY, "my-token");
    const fetchMock = vi.fn().mockResolvedValue(fakeResponse({ job_id: "j1", status: "done", stage: "done", progress: 1 }));
    vi.stubGlobal("fetch", fetchMock);
    const { getStatus } = await import("../api");
    await getStatus("j1");
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toContain("/analyze/j1/status");
    expect(options.headers.Authorization).toBe("Bearer my-token");
  });
});

const FAKE_TAAL: TaalDef = { name: "Teentaal", matras: 16, vibhags: [4, 4, 4, 4], taali: [1, 5, 13], khali: [9], bols: null };

describe("getTaals caching", () => {
  it("fetches and caches the taal list on first call", async () => {
    const fetchMock = vi.fn().mockResolvedValue(fakeResponse([FAKE_TAAL]));
    vi.stubGlobal("fetch", fetchMock);
    const { getTaals } = await import("../api");
    const result = await getTaals();
    expect(result).toEqual([FAKE_TAAL]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not re-fetch on a second call within the same module instance", async () => {
    const fetchMock = vi.fn().mockResolvedValue(fakeResponse([FAKE_TAAL]));
    vi.stubGlobal("fetch", fetchMock);
    const { getTaals } = await import("../api");
    await getTaals();
    await getTaals();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("persists the fetched list to localStorage for offline fallback", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(fakeResponse([FAKE_TAAL])));
    const { getTaals } = await import("../api");
    await getTaals();
    const cached = JSON.parse(localStorage.getItem("sarema:taals_cache")!);
    expect(cached).toEqual([FAKE_TAAL]);
  });

  it("falls back to the localStorage cache when the network call fails", async () => {
    localStorage.setItem("sarema:taals_cache", JSON.stringify([FAKE_TAAL]));
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    const { getTaals } = await import("../api");
    const result = await getTaals();
    expect(result).toEqual([FAKE_TAAL]);
  });

  it("rethrows the network error when there is no cache to fall back to", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    const { getTaals } = await import("../api");
    await expect(getTaals()).rejects.toThrow("offline");
  });
});

describe("exportResult", () => {
  it("posts the job id and format and returns a blob on success", async () => {
    const fetchMock = vi.fn().mockResolvedValue(fakeResponse({ ok: true }));
    vi.stubGlobal("fetch", fetchMock);
    const { exportResult } = await import("../api");
    const blob = await exportResult("j1", "csv");
    expect(blob).toBeInstanceOf(Blob);
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toContain("/export");
    expect(JSON.parse(options.body)).toEqual({ job_id: "j1", format: "csv" });
  });

  it("throws a plain error (not the detail-parsing path) on failure", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(fakeResponse({}, false)));
    const { exportResult } = await import("../api");
    await expect(exportResult("j1", "csv")).rejects.toThrow("Export failed");
  });
});

describe("generateLyrics", () => {
  it("sends null for an omitted raga_name rather than undefined", async () => {
    const fetchMock = vi.fn().mockResolvedValue(fakeResponse({ lines: ["a line"] }));
    vi.stubGlobal("fetch", fetchMock);
    const { generateLyrics } = await import("../api");
    await generateLyrics("Hindi", "devotional");
    const [, options] = fetchMock.mock.calls[0];
    expect(JSON.parse(options.body).raga_name).toBeNull();
  });

  it("returns just the lines array, not the wrapping object", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(fakeResponse({ lines: ["line one", "line two"] })));
    const { generateLyrics } = await import("../api");
    const lines = await generateLyrics("Hindi", "devotional");
    expect(lines).toEqual(["line one", "line two"]);
  });
});
