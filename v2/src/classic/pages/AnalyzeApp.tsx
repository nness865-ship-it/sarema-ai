import { useCallback, useEffect, useRef, useState } from "react";
import Uploader from "../components/Uploader";
import InBrowserRecorder from "../components/InBrowserRecorder";
import TakeComparison from "../components/TakeComparison";
import WaveformPlayer, { type LoopRegion } from "../components/WaveformPlayer";
import PitchContourChart from "../components/PitchContourChart";
import SwarTimeline from "../components/SwarTimeline";
import SwarDistribution from "../components/SwarDistribution";
import TonicPanel from "../components/TonicPanel";
import ExperimentalNotice from "../components/ExperimentalNotice";
import ProgressIndicator from "../components/ProgressIndicator";
import ExportMenu from "../components/ExportMenu";
import RagaPanel from "../components/RagaPanel";
import PracticeScore from "../components/PracticeScore";
import TaanAndSections from "../components/TaanAndSections";
import SeparationPanel from "../components/SeparationPanel";
import { AnalysisSummary } from "@/features/studio/AnalysisSummary";
import { audioUrl, correctTonic, getResult, getStatus, linkRecordingToGuru, startAnalysis, stemUrl, uploadAudio } from "../services/api";
import { getGuruSessionId } from "../utils/guruSession";
import type { AnalysisResult, JobStatus } from "../types/analysis";

type Phase = "idle" | "uploading" | "analyzing" | "ready" | "error";
type ResultTab = "pitch" | "raga" | "practice" | "taans";

const RESULT_TABS: { id: ResultTab; label: string }[] = [
  { id: "pitch", label: "Pitch & Swar" },
  { id: "raga", label: "Raga" },
  { id: "practice", label: "Rhythm & Practice" },
  { id: "taans", label: "Taans & Sections" },
];

export default function AnalyzeApp() {
  const [phase, setPhase] = useState<Phase>("idle");
  const [jobId, setJobId] = useState<string | null>(null);
  const [filename, setFilename] = useState<string>("");
  const [status, setStatus] = useState<JobStatus | null>(null);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [seekTime, setSeekTime] = useState<number | null>(null);
  const [duration, setDuration] = useState(0);
  const [audioSource, setAudioSource] = useState<"original" | "vocals" | "accompaniment">("original");
  const [loopRegion, setLoopRegion] = useState<LoopRegion | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [inputMode, setInputMode] = useState<"upload" | "record">("upload");
  const [wasAccompanied, setWasAccompanied] = useState(false);
  const [resultTab, setResultTab] = useState<ResultTab>("pitch");
  const pollRef = useRef<number | null>(null);

  const stopPolling = useCallback(() => {
    if (pollRef.current) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  const pollJob = useCallback(
    (id: string) => {
      stopPolling();
      pollRef.current = window.setInterval(async () => {
        try {
          const s = await getStatus(id);
          setStatus(s);
          if (s.status === "completed") {
            stopPolling();
            const r = await getResult(id);
            setResult(r.result);
            setPhase("ready");
          } else if (s.status === "failed") {
            stopPolling();
            setErrorMsg(s.error ?? "Analysis failed");
            setPhase("error");
          }
        } catch (e) {
          stopPolling();
          setErrorMsg(e instanceof Error ? e.message : String(e));
          setPhase("error");
        }
      }, 800);
    },
    [stopPolling]
  );

  useEffect(() => () => stopPolling(), [stopPolling]);

  const handleFile = useCallback(
    async (file: File) => {
      setPhase("uploading");
      setErrorMsg(null);
      setResult(null);
      setFilename(file.name);
      try {
        const up = await uploadAudio(file);
        setJobId(up.job_id);
        setPhase("analyzing");
        await startAnalysis(up.job_id);
        pollJob(up.job_id);
      } catch (e) {
        setErrorMsg(e instanceof Error ? e.message : String(e));
        setPhase("error");
      }
    },
    [pollJob]
  );

  const handleTonicCorrect = useCallback(
    async (hz: number) => {
      if (!jobId) return;
      setPhase("analyzing");
      try {
        await correctTonic(jobId, hz);
        pollJob(jobId);
      } catch (e) {
        setErrorMsg(e instanceof Error ? e.message : String(e));
        setPhase("error");
      }
    },
    [jobId, pollJob]
  );

  const reset = () => {
    stopPolling();
    setPhase("idle");
    setJobId(null);
    setResult(null);
    setStatus(null);
    setErrorMsg(null);
    setDuration(0);
    setAudioSource("original");
    setLoopRegion(null);
    setWasAccompanied(false);
    setResultTab("pitch");
  };

  const handleRecorded = useCallback(
    (file: File, accompanied: boolean) => {
      setWasAccompanied(accompanied);
      handleFile(file);
    },
    [handleFile]
  );

  const discussWithGuru = useCallback(() => {
    if (!jobId) return;
    linkRecordingToGuru(getGuruSessionId(), jobId).catch((e) => {
      console.error("Couldn't link this recording to the Guru chat:", e);
    });
    window.dispatchEvent(new CustomEvent("sarema:navigate", { detail: { view: "guru" } }));
  }, [jobId]);

  const handleSeek = useCallback((time: number) => {
    setLoopRegion(null);
    setSeekTime(time);
  }, []);

  const handlePractice = useCallback((start: number, end: number) => {
    setLoopRegion({ start, end });
    setSeekTime(start);
  }, []);

  return (
    <div className="space-y-5">
      {phase === "idle" && (
        <div className="max-w-2xl mx-auto mt-10 space-y-4">
          <div className="flex justify-center gap-1 bg-[var(--sarema-surface)] border border-[var(--sarema-border)] rounded-full p-1 w-fit mx-auto">
            <button
              onClick={() => setInputMode("upload")}
              className={`px-3.5 py-1.5 rounded-full text-sm font-medium transition-colors ${
                inputMode === "upload" ? "bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)]" : "text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]"
              }`}
            >
              Upload a file
            </button>
            <button
              onClick={() => setInputMode("record")}
              className={`px-3.5 py-1.5 rounded-full text-sm font-medium transition-colors ${
                inputMode === "record" ? "bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)]" : "text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]"
              }`}
            >
              Record here
            </button>
          </div>
          {inputMode === "upload" ? <Uploader onFileSelected={handleFile} /> : <InBrowserRecorder onUse={handleRecorded} />}
        </div>
      )}

      {phase === "uploading" && (
        <div className="max-w-2xl mx-auto mt-10 text-center text-[var(--sarema-ivory-dim)]">Uploading {filename}…</div>
      )}

      {phase === "analyzing" && (
        <div className="max-w-2xl mx-auto mt-10 space-y-3">
          <p className="text-center text-[var(--sarema-ivory-dim)]">Analyzing {filename}</p>
          <ProgressIndicator stage={status?.stage ?? "queued"} progress={status?.progress ?? 0} />
        </div>
      )}

      {phase === "error" && (
        <div className="max-w-2xl mx-auto mt-10 space-y-4">
          <div className="rounded-lg border border-[var(--sarema-danger)]/50 bg-[var(--sarema-danger)]/10 p-4 text-[var(--sarema-danger)]">
            {errorMsg}
          </div>
          <Uploader onFileSelected={handleFile} />
        </div>
      )}

      {phase === "ready" && result && jobId && (
        <>
          <div className="flex items-center justify-between">
            <h2 className="text-base text-[var(--sarema-ivory)] font-medium truncate">{filename}</h2>
            <div className="flex items-center gap-3 shrink-0">
              <ExportMenu jobId={jobId} />
              <button onClick={reset} className="rounded-full border border-[var(--sarema-border)] px-3.5 py-1.5 text-sm text-[var(--sarema-ivory)] hover:border-[var(--sarema-gold)]">
                New recording
              </button>
            </div>
          </div>

          <AnalysisSummary result={result} onGuru={discussWithGuru} />

          <WaveformPlayer
            audioUrl={audioSource === "original" ? audioUrl(jobId) : stemUrl(jobId, audioSource)}
            seekToTime={seekTime}
            loopRegion={loopRegion}
            onReady={setDuration}
            onTimeUpdate={setCurrentTime}
          />

          {wasAccompanied && (
            <p className="text-xs text-[var(--sarema-gold-soft)] -mt-2">
              You marked this take as accompanied — isolate the vocal stem below before trusting pitch/swara
              detail, since the detector was built for a solo voice/instrument line.
            </p>
          )}
          <details open={wasAccompanied} className="group rounded-2xl border border-[var(--sarema-border)] bg-[var(--sarema-surface)]/40 px-4 py-3">
            <summary className="cursor-pointer list-none text-sm text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]">
              <span className="mr-2 inline-block transition-transform group-open:rotate-90">›</span>
              Sa looks wrong, or there's tanpura or tabla in the recording? Adjust here
            </summary>
            <div className="mt-4 space-y-4">
              <TonicPanel tonic={result.tonic} onCorrect={handleTonicCorrect} />
              <SeparationPanel jobId={jobId} activeSource={audioSource} onSourceChange={setAudioSource} />
            </div>
          </details>

          <div className="flex gap-1 bg-[var(--sarema-surface)] border border-[var(--sarema-border)] rounded-full p-1 w-fit max-w-full overflow-x-auto">
            {RESULT_TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => setResultTab(t.id)}
                className={`px-3.5 py-1.5 rounded-full text-sm font-medium whitespace-nowrap transition-colors ${
                  resultTab === t.id
                    ? "bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)]"
                    : "text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {resultTab === "pitch" && (
            <>
              <SwarTimeline events={result.swar_events} duration={duration || result.audio.duration_seconds} onSeek={handleSeek} jobId={jobId} />
              <PitchContourChart contour={result.pitch_contour} />
              <SwarDistribution distribution={result.swar_distribution} />
            </>
          )}

          {resultTab === "raga" && (
            <>
              <RagaPanel candidates={result.raga_candidates} jobId={jobId} />
              <TakeComparison events={result.swar_events} />
            </>
          )}

          {resultTab === "practice" && (
            <PracticeScore
              jobId={jobId}
              events={result.swar_events}
              rhythm={result.rhythm}
              knownTaals={result.known_taals}
              duration={duration || result.audio.duration_seconds}
              currentTime={currentTime}
              onSeek={handleSeek}
            />
          )}

          {resultTab === "taans" && (
            <TaanAndSections
              taans={result.taan_candidates}
              sections={result.sections}
              events={result.swar_events}
              currentTime={currentTime}
              onSeek={handleSeek}
              onPractice={handlePractice}
            />
          )}

          <details className="rounded-2xl border border-[var(--sarema-border)] px-4 py-3">
            <summary className="cursor-pointer list-none text-sm text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]">How accurate is this?</summary>
            <div className="mt-3"><ExperimentalNotice modules={result.experimental_modules} /></div>
          </details>
        </>
      )}
    </div>
  );
}
