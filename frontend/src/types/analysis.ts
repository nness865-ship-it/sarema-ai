export interface TonicCandidate {
  frequency_hz: number;
  pitch_class_cents: number;
  score: number;
  confidence: number;
}

export interface TonicInfo {
  detected_hz: number;
  confidence: number;
  method: string;
  candidates: TonicCandidate[];
}

export interface SwarEvent {
  swar: string;
  sargam: string;
  octave_label: string;
  octave: number;
  start_time: number;
  end_time: number;
  duration: number;
  mean_hz: number;
  cents_from_sa: number;
  deviation_cents: number;
  confidence: number;
  stability: "stable" | "ornamented";
}

export interface ContourPoint {
  time: number;
  cents_from_sa: number | null;
  hz: number | null;
}

export interface ExperimentalModuleStatus {
  status: "unavailable" | "experimental" | "available" | "heuristic" | "partial" | "available-on-request";
  reason?: string;
}

export interface RagaCandidate {
  raga: string;
  thaat: string;
  match_score: number;
  matched_swars: string[];
  missing_swars: string[];
  unexpected_swars: string[];
  vadi_present: boolean;
  samvadi_present: boolean;
  reasoning: string;
}

export interface RhythmInfo {
  tempo_bpm: number;
  beat_times: number[];
  onset_strength_available: boolean;
  note: string;
}

export interface TaalDef {
  name: string;
  matras: number;
  vibhags: number[];
  taali: number[];
  khali: number[];
  /** The verified bol-per-matra theka, or null if this taal's theka hasn't
   * been verified yet — never a guessed sequence. */
  bols: string[] | null;
}

export interface TaanCandidate {
  start_time: number;
  end_time: number;
  duration: number;
  swar_sequence: string[];
  note_count: number;
  notes_per_second: number;
  direction: "ascending" | "descending" | "mixed";
}

export interface SectionSegment {
  start_time: number;
  end_time: number;
  label: "alap-like" | "composition-like" | "taan-like";
  notes_per_second: number;
  avg_note_duration: number;
}

export interface MatraGridPoint {
  time: number;
  matra: number;
  is_sam: boolean;
  is_taali: boolean;
  is_khali: boolean;
}

export interface MatraGrid {
  taal: string;
  matras_per_avartan: number;
  taali_matras: number[];
  khali_matras: number[];
  matra_interval_seconds: number;
  grid: MatraGridPoint[];
}

export interface AnalysisResult {
  audio: {
    duration_seconds: number;
    original_sample_rate: number;
    original_channels: number;
    analysis_sample_rate: number;
  };
  tonic: TonicInfo;
  swar_events: SwarEvent[];
  pitch_contour: ContourPoint[];
  swar_distribution: Record<string, number>;
  raga_candidates: RagaCandidate[];
  rhythm: RhythmInfo | null;
  known_taals: TaalDef[];
  taan_candidates: TaanCandidate[];
  sections: SectionSegment[];
  experimental_modules: Record<string, ExperimentalModuleStatus>;
}

export interface SeparationStatus {
  job_id: string;
  separation_status: "not_requested" | "processing" | "completed" | "failed";
  separation_error?: string | null;
  vocals_available: boolean;
  accompaniment_available: boolean;
}

export interface JobStatus {
  job_id: string;
  status: "pending" | "processing" | "completed" | "failed";
  stage: string;
  progress: number;
  error?: string | null;
}

export interface UploadResponse {
  job_id: string;
  filename: string;
  duration_hint?: number | null;
}

export interface RagaInfo {
  name: string;
  thaat: string;
  jati: string;
  notes: string;
}

export interface PhraseNote {
  short: string;
  sargam: string;
  display: string;
  semitone: number;
}

export type PhraseType = "aroh" | "avroh" | "pakad" | "taan";

export interface LyricOptions {
  languages: string[];
  themes: string[];
}

export interface RagaPhrase {
  raga: string;
  phrase_type: PhraseType;
  notes: PhraseNote[];
}

export interface PhraseEvaluation {
  score: number;
  target_sargam: string[];
  sung_sargam: string[];
  missing: string[];
  extra: string[];
  feedback: string;
  method: string;
}

export interface GuruChatMessage {
  role: "user" | "assistant";
  content: string;
  actions?: string[];
}

export interface GuruChatResponse {
  reply: string;
  exercise: RagaPhrase | null;
  built_taal: BuiltTaalMatra[] | null;
  actions?: string[];
}

export interface GuruProgressEntry {
  timestamp: number;
  raga: string;
  phrase_type: PhraseType;
  score: number;
  missing: string[];
  extra: string[];
}

export interface GuruMemorySnapshot {
  memory_enabled: boolean;
  goals: string;
  message_count: number;
  attempts: GuruProgressEntry[];
  linked_job_id: string | null;
}

export interface BuiltTaalMatra {
  role: "sam" | "taali" | "khali" | "none";
  bols: (string | null)[];
}

export interface ReimaginedNote {
  swar: string | null;
  syllable: string | null;
}

export interface ReimaginedMatra {
  role: "sam" | "taali" | "khali" | "none";
  notes: ReimaginedNote[];
}

export interface GlossaryTermEntry {
  term: string;
  short: string;
  deeper: string;
  used_in: string[];
}

export interface RagaSwarInfo {
  short: string;
  sargam: string;
  display: string;
}

export interface RagaLibraryEntry {
  name: string;
  thaat: string;
  jati: string;
  notes: string;
  vadi: RagaSwarInfo | null;
  samvadi: RagaSwarInfo | null;
  varjit: RagaSwarInfo[];
  time_of_day: string;
  season: string;
}

export type TunerReading =
  | { voiced: false }
  | {
      voiced: true;
      hz: number;
      cents_from_sa: number;
      swar: string;
      sargam: string;
      octave: number;
      octave_label: string;
      deviation_cents: number;
      confidence: number;
    };

export interface LessonSummary {
  id: string;
  title: string;
  objective: string;
  raga_name: string | null;
}

export interface LessonFact {
  claim: string;
  provenance: string;
}

export interface LessonPracticeTask {
  label: string;
  instructions: string;
  target_view: "guru" | "riyaz";
  guru_prompt: string | null;
}

export interface LessonSelfCheck {
  question: string;
  options: string[];
  correct_index: number;
  explanation: string;
}

export interface FormEntry {
  source: string;
  heading: string;
  text: string;
}

export interface Lesson {
  id: string;
  title: string;
  objective: string;
  explanation: string;
  facts: LessonFact[];
  teaching_note: string;
  raga_name: string | null;
  phrase_type: PhraseType | null;
  practice_task: LessonPracticeTask;
  self_check: LessonSelfCheck;
}
