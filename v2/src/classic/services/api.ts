import type {
  AnalysisResult,
  BuiltTaalMatra,
  GuruChatMessage,
  GuruChatResponse,
  GuruMemorySnapshot,
  FormEntry,
  GuruProgressEntry,
  JobStatus,
  Lesson,
  LessonSummary,
  LyricOptions,
  MatraGrid,
  PhraseEvaluation,
  PhraseType,
  GlossaryTermEntry,
  RagaInfo,
  RagaLibraryEntry,
  RagaPhrase,
  ReimaginedMatra,
  SeparationStatus,
  TaalDef,
  TunerReading,
  UploadResponse,
} from "../types/analysis";

const API_BASE = import.meta.env.VITE_API_BASE ?? "/api";
const TOKEN_KEY = "sarema:auth_token";

/** Ch.56: the account that uploaded a recording is the only account that
 * can read/re-analyze/correct/export it or stream its audio back — these
 * headers are what carry that ownership check to the backend. */
function authHeaders(): Record<string, string> {
  const token = localStorage.getItem(TOKEN_KEY);
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/** For plain <audio src="..."> tags, which can't set a header. */
function withAuthQuery(url: string): string {
  const token = localStorage.getItem(TOKEN_KEY);
  return token ? `${url}?token=${encodeURIComponent(token)}` : url;
}

async function handle<T>(res: Response): Promise<T> {
  // 502/503 = the desktop engine isn't up yet: report it like a network error.
  if (res.status === 502 || res.status === 503) throw new TypeError("Analysis engine is starting");
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const body = await res.json();
      detail = body.detail ?? detail;
    } catch {
      // ignore
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export async function uploadAudio(file: File): Promise<UploadResponse> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${API_BASE}/upload`, { method: "POST", headers: authHeaders(), body: form });
  return handle<UploadResponse>(res);
}

export async function startAnalysis(jobId: string, manualTonicHz?: number): Promise<JobStatus> {
  const res = await fetch(`${API_BASE}/analyze`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({ job_id: jobId, manual_tonic_hz: manualTonicHz ?? null }),
  });
  return handle<JobStatus>(res);
}

export async function getStatus(jobId: string): Promise<JobStatus> {
  const res = await fetch(`${API_BASE}/analyze/${jobId}/status`, { headers: authHeaders() });
  return handle<JobStatus>(res);
}

export async function getResult(jobId: string): Promise<{ job_id: string; status: string; result: AnalysisResult | null; error: string | null }> {
  const res = await fetch(`${API_BASE}/analyze/${jobId}/result`, { headers: authHeaders() });
  return handle(res);
}

export async function correctTonic(jobId: string, tonicHz: number): Promise<JobStatus> {
  const res = await fetch(`${API_BASE}/tonic/correct`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({ job_id: jobId, tonic_hz: tonicHz }),
  });
  return handle<JobStatus>(res);
}

export function audioUrl(jobId: string): string {
  return withAuthQuery(`${API_BASE}/audio/${jobId}`);
}

export function exportUrl(): string {
  return `${API_BASE}/export`;
}

export async function exportResult(jobId: string, format: "csv" | "json" | "sargam"): Promise<Blob> {
  const res = await fetch(exportUrl(), {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({ job_id: jobId, format }),
  });
  if (!res.ok) throw new Error("Export failed");
  return res.blob();
}

export async function startSeparation(jobId: string): Promise<SeparationStatus> {
  const res = await fetch(`${API_BASE}/separate`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({ job_id: jobId }),
  });
  return handle<SeparationStatus>(res);
}

export async function getSeparationStatus(jobId: string): Promise<SeparationStatus> {
  const res = await fetch(`${API_BASE}/separate/${jobId}/status`, { headers: authHeaders() });
  return handle<SeparationStatus>(res);
}

export function stemUrl(jobId: string, which: "vocals" | "accompaniment"): string {
  return withAuthQuery(`${API_BASE}/audio/${jobId}/stem/${which}`);
}

export async function getTaalGrid(jobId: string, taalName: string, samTime: number): Promise<MatraGrid> {
  const res = await fetch(`${API_BASE}/taal/grid`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({ job_id: jobId, taal_name: taalName, sam_time: samTime }),
  });
  return handle<MatraGrid>(res);
}

let taalsCache: TaalDef[] | null = null;
const TAALS_CACHE_KEY = "sarema:taals_cache";

/** Ch.64: the taal library is static reference data every core practice
 * tool (metronome, taal library, bandish maker, ...) needs on load — cache
 * it in memory and localStorage after the first successful fetch so those
 * tools work with no network once a learner has opened the app at least
 * once, instead of re-fetching (and re-failing offline) every time. */
export async function getTaals(): Promise<TaalDef[]> {
  if (taalsCache) return taalsCache;
  try {
    const res = await fetch(`${API_BASE}/taals`);
    const data = await handle<TaalDef[]>(res);
    taalsCache = data;
    try {
      localStorage.setItem(TAALS_CACHE_KEY, JSON.stringify(data));
    } catch {
      // best-effort cache only
    }
    return data;
  } catch (err) {
    try {
      const cached = localStorage.getItem(TAALS_CACHE_KEY);
      if (cached) {
        taalsCache = JSON.parse(cached);
        return taalsCache!;
      }
    } catch {
      // fall through to rethrow below
    }
    throw err;
  }
}

export async function correctRaga(jobId: string, ragaName: string, note?: string): Promise<void> {
  await fetch(`${API_BASE}/raga/correct`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({ job_id: jobId, raga_name: ragaName, note: note ?? null }),
  });
}

export async function correctSwar(jobId: string, eventIndex: number, correctedShort: string, note?: string): Promise<void> {
  await fetch(`${API_BASE}/swar/correct`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({ job_id: jobId, event_index: eventIndex, corrected_short: correctedShort, note: note ?? null }),
  });
}

export interface JobFeedbackEntry {
  type: string;
  event_index?: number;
  corrected_short?: string;
  raga_name?: string;
  note?: string | null;
}

export async function getCorrections(jobId: string): Promise<JobFeedbackEntry[]> {
  const res = await fetch(`${API_BASE}/corrections?job_id=${encodeURIComponent(jobId)}`, { headers: authHeaders() });
  const data = await handle<{ feedback: JobFeedbackEntry[] }>(res);
  return data.feedback;
}

export async function getGuruRagas(): Promise<RagaInfo[]> {
  const res = await fetch(`${API_BASE}/guru/ragas`);
  return handle<RagaInfo[]>(res);
}

export async function getGuruPhrase(ragaName: string, phraseType: PhraseType): Promise<RagaPhrase> {
  const params = new URLSearchParams({ raga_name: ragaName, phrase_type: phraseType });
  const res = await fetch(`${API_BASE}/guru/phrase?${params.toString()}`);
  return handle<RagaPhrase>(res);
}

export async function evaluateGuruAttempt(
  recording: Blob,
  tonicHz: number,
  ragaName: string,
  phraseType: PhraseType,
  sessionId?: string
): Promise<PhraseEvaluation> {
  const form = new FormData();
  form.append("file", recording, "attempt.webm");
  form.append("tonic_hz", String(tonicHz));
  form.append("raga_name", ragaName);
  form.append("phrase_type", phraseType);
  if (sessionId) form.append("session_id", sessionId);
  const res = await fetch(`${API_BASE}/guru/evaluate`, { method: "POST", body: form });
  return handle<PhraseEvaluation>(res);
}

export async function sendGuruChatMessage(sessionId: string, message: string): Promise<GuruChatResponse> {
  const res = await fetch(`${API_BASE}/guru/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ session_id: sessionId, message }),
  });
  return handle<GuruChatResponse>(res);
}

export async function sendGuruChatImage(sessionId: string, image: Blob, message: string): Promise<GuruChatResponse> {
  const form = new FormData();
  form.append("file", image, image instanceof File ? image.name : "image.jpg");
  form.append("session_id", sessionId);
  form.append("message", message);
  const res = await fetch(`${API_BASE}/guru/chat/image`, { method: "POST", body: form });
  return handle<GuruChatResponse>(res);
}

export async function getGuruChatHistory(sessionId: string): Promise<GuruChatMessage[]> {
  const res = await fetch(`${API_BASE}/guru/chat/history?${new URLSearchParams({ session_id: sessionId })}`);
  const data = await handle<{ messages: GuruChatMessage[] }>(res);
  return data.messages;
}

export async function resetGuruChat(sessionId: string): Promise<void> {
  await fetch(`${API_BASE}/guru/chat/reset?${new URLSearchParams({ session_id: sessionId })}`, { method: "POST" });
}

export async function linkRecordingToGuru(sessionId: string, jobId: string): Promise<void> {
  const res = await fetch(`${API_BASE}/guru/link_recording`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({ session_id: sessionId, job_id: jobId }),
  });
  await handle<{ status: string }>(res);
}

export async function getGuruProgress(sessionId: string): Promise<GuruProgressEntry[]> {
  const res = await fetch(`${API_BASE}/guru/progress?${new URLSearchParams({ session_id: sessionId })}`);
  const data = await handle<{ attempts: GuruProgressEntry[] }>(res);
  return data.attempts;
}

export async function getGuruMemory(sessionId: string): Promise<GuruMemorySnapshot> {
  const res = await fetch(`${API_BASE}/guru/memory?${new URLSearchParams({ session_id: sessionId })}`);
  return handle<GuruMemorySnapshot>(res);
}

export async function setGuruMemorySettings(
  sessionId: string,
  memoryEnabled?: boolean,
  goals?: string
): Promise<GuruMemorySnapshot> {
  const res = await fetch(`${API_BASE}/guru/memory/settings`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ session_id: sessionId, memory_enabled: memoryEnabled ?? null, goals: goals ?? null }),
  });
  return handle<GuruMemorySnapshot>(res);
}

export async function clearGuruMemory(sessionId: string): Promise<GuruMemorySnapshot> {
  const res = await fetch(`${API_BASE}/guru/memory/clear`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ session_id: sessionId }),
  });
  return handle<GuruMemorySnapshot>(res);
}

export async function buildTaalFromDescription(description: string): Promise<BuiltTaalMatra[]> {
  const res = await fetch(`${API_BASE}/guru/build_taal`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ description }),
  });
  const data = await handle<{ matras: BuiltTaalMatra[] }>(res);
  return data.matras;
}

export interface AuthResponse {
  token: string;
  username: string;
  display_name: string;
}

export async function registerUser(username: string, password: string, displayName?: string): Promise<AuthResponse> {
  const res = await fetch(`${API_BASE}/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password, display_name: displayName || null }),
  });
  return handle<AuthResponse>(res);
}

export async function loginUser(username: string, password: string): Promise<AuthResponse> {
  const res = await fetch(`${API_BASE}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  return handle<AuthResponse>(res);
}

export async function getMe(token: string): Promise<AuthResponse> {
  const res = await fetch(`${API_BASE}/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return handle<AuthResponse>(res);
}

export interface AccountExport {
  account: { username: string; display_name: string; created_at: number };
  analysis_jobs: Array<{
    job_id: string;
    filename: string;
    status: string;
    result: unknown;
    feedback: unknown[];
    created_at: number;
    updated_at: number;
  }>;
  note: string;
}

export interface RecentJob {
  job_id: string;
  filename: string;
  status: string;
  created_at: number;
  raga: string | null;
}

export async function getMyJobs(): Promise<{ jobs: RecentJob[]; total: number }> {
  const res = await fetch(`${API_BASE}/account/jobs`, { headers: authHeaders() });
  return handle(res);
}

export async function getAccountExport(): Promise<AccountExport> {
  const res = await fetch(`${API_BASE}/account/export`, { headers: authHeaders() });
  return handle<AccountExport>(res);
}

export async function deleteAccount(): Promise<{ status: string; jobs_removed: number; files_removed: number }> {
  const res = await fetch(`${API_BASE}/account`, { method: "DELETE", headers: authHeaders() });
  return handle(res);
}

export async function reimagineBandish(description: string, targetTaal: string): Promise<ReimaginedMatra[]> {
  const res = await fetch(`${API_BASE}/guru/reimagine_bandish`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ description, target_taal: targetTaal }),
  });
  const data = await handle<{ matras: ReimaginedMatra[] }>(res);
  return data.matras;
}

export async function detectTunerPitch(chunk: Blob, tonicHz: number): Promise<TunerReading> {
  const form = new FormData();
  form.append("file", chunk, "chunk.webm");
  form.append("tonic_hz", String(tonicHz));
  const res = await fetch(`${API_BASE}/tuner/detect`, { method: "POST", body: form });
  return handle<TunerReading>(res);
}

let glossaryCache: Promise<GlossaryTermEntry[]> | null = null;

/** The glossary is small, static reference data fetched once and reused —
 * every GlossaryTerm popover across the app shares this one request
 * instead of each firing its own. */
export function getGlossary(): Promise<GlossaryTermEntry[]> {
  if (!glossaryCache) {
    glossaryCache = fetch(`${API_BASE}/glossary`).then((res) => handle<GlossaryTermEntry[]>(res));
  }
  return glossaryCache;
}

export async function getRagaLibrary(): Promise<RagaLibraryEntry[]> {
  const res = await fetch(`${API_BASE}/raga/library`);
  return handle<RagaLibraryEntry[]>(res);
}

export async function getRagaLibraryPhrase(ragaName: string, phraseType: PhraseType): Promise<RagaPhrase> {
  const params = new URLSearchParams({ phrase_type: phraseType });
  const res = await fetch(`${API_BASE}/raga/library/${encodeURIComponent(ragaName)}/phrase?${params.toString()}`);
  return handle<RagaPhrase>(res);
}

export async function getLyricOptions(): Promise<LyricOptions> {
  const res = await fetch(`${API_BASE}/lyrics/options`);
  return handle<LyricOptions>(res);
}

export async function getForms(): Promise<FormEntry[]> {
  const res = await fetch(`${API_BASE}/reference/forms`);
  return handle<FormEntry[]>(res);
}

export async function getLessons(): Promise<LessonSummary[]> {
  const res = await fetch(`${API_BASE}/lessons`);
  return handle<LessonSummary[]>(res);
}

export async function getLesson(lessonId: string): Promise<Lesson> {
  const res = await fetch(`${API_BASE}/lessons/${encodeURIComponent(lessonId)}`);
  return handle<Lesson>(res);
}

export async function flagContentError(contentType: "raga" | "taal" | "lesson" | "reference", contentId: string, note: string): Promise<void> {
  const res = await fetch(`${API_BASE}/content/flags`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({ content_type: contentType, content_id: contentId, note }),
  });
  await handle(res);
}

export async function generateLyrics(language: string, theme: string, ragaName?: string): Promise<string[]> {
  const res = await fetch(`${API_BASE}/lyrics/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ language, theme, raga_name: ragaName ?? null }),
  });
  const data = await handle<{ lines: string[] }>(res);
  return data.lines;
}
