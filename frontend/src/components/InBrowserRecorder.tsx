import { useEffect, useRef, useState } from "react";
import { Circle, Mic, Square } from "lucide-react";

/**
 * Ch.37: record directly in the browser instead of only uploading a file.
 * Two separate consents, both explicit and visible:
 *  1. Microphone permission itself (the browser's own prompt), plus a
 *     clearly-labeled on-screen indicator the whole time the mic is live.
 *  2. A separate "use this take for analysis" step AFTER recording stops —
 *     the learner can listen back and discard before anything leaves the
 *     device, since recording locally and sending it off for analysis are
 *     two different things that deserve two different yeses.
 */
interface Props {
  onUse: (file: File, accompanied: boolean) => void;
  disabled?: boolean;
}

export default function InBrowserRecorder({ onUse, disabled }: Props) {
  const [accompanied, setAccompanied] = useState<boolean | null>(null);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [takeBlob, setTakeBlob] = useState<Blob | null>(null);
  const [takeUrl, setTakeUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (takeUrl) URL.revokeObjectURL(takeUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const start = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : undefined;
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        setTakeBlob(blob);
        setTakeUrl(URL.createObjectURL(blob));
        streamRef.current?.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setElapsed(0);
      timerRef.current = window.setInterval(() => setElapsed((e) => e + 1), 1000);
    } catch {
      setError("Couldn't access the microphone — check your browser's permission for this site.");
    }
  };

  const stop = () => {
    recorderRef.current?.stop();
    setRecording(false);
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const discard = () => {
    if (takeUrl) URL.revokeObjectURL(takeUrl);
    setTakeBlob(null);
    setTakeUrl(null);
  };

  const useTake = () => {
    if (!takeBlob || accompanied === null) return;
    const file = new File([takeBlob], `riyaz_take_${Date.now()}.webm`, { type: takeBlob.type });
    onUse(file, accompanied);
  };

  if (accompanied === null) {
    return (
      <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-5 text-center">
        <p className="text-sm text-[var(--sarema-ivory)] mb-3">Is this take solo, or with accompaniment (tabla/harmonium/other instruments)?</p>
        <p className="text-xs text-[var(--sarema-ivory-dim)] mb-4">
          This only changes how we suggest reading the result — if there's accompaniment, isolate the vocal stem
          first (below, after analysis) before trusting pitch/swara detail.
        </p>
        <div className="flex justify-center gap-2">
          <button onClick={() => setAccompanied(false)} className="rounded bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] px-4 py-1.5 text-sm font-medium">
            Solo
          </button>
          <button onClick={() => setAccompanied(true)} className="rounded border border-[var(--sarema-border)] px-4 py-1.5 text-sm text-[var(--sarema-ivory)] hover:bg-[var(--sarema-border)]">
            Accompanied
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-5 text-center">
      <p className="text-xs text-[var(--sarema-ivory-dim)] mb-4">
        {accompanied ? "Accompanied take." : "Solo take."}{" "}
        <button onClick={() => setAccompanied(null)} className="underline hover:text-[var(--sarema-ivory)]">change</button>
      </p>

      {!takeBlob ? (
        <>
          {recording && (
            <div className="flex items-center justify-center gap-2 mb-4 text-red-400">
              <Circle size={10} className="fill-current animate-pulse" />
              <span className="text-sm font-medium">Microphone is live — recording {elapsed}s</span>
            </div>
          )}
          <button
            onClick={recording ? stop : start}
            disabled={disabled}
            className={
              recording
                ? "flex items-center gap-1.5 mx-auto rounded bg-[var(--sarema-surface-2)] border border-[var(--sarema-border)] px-4 py-2 text-sm text-[var(--sarema-ivory)] hover:bg-[var(--sarema-border)]"
                : "flex items-center gap-1.5 mx-auto rounded bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] px-4 py-2 text-sm font-medium disabled:opacity-50"
            }
          >
            {recording ? (
              <>
                <Square size={14} /> Stop recording
              </>
            ) : (
              <>
                <Mic size={14} /> Start recording
              </>
            )}
          </button>
          {error && <p className="text-xs text-red-400 mt-3">{error}</p>}
        </>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-[var(--sarema-ivory)]">Listen back before sending this for analysis:</p>
          {takeUrl && <audio src={takeUrl} controls className="w-full" />}
          <p className="text-xs text-[var(--sarema-ivory-dim)]">
            Nothing has left your device yet. "Use this take" sends it to SaReMa's own backend running on this
            computer for analysis — not to any cloud AI provider, and not used to train any model. Choose to
            analyze it, or discard and try again.
          </p>
          <div className="flex justify-center gap-2">
            <button onClick={useTake} className="rounded bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] px-4 py-1.5 text-sm font-medium">
              Use this take for analysis
            </button>
            <button onClick={discard} className="rounded border border-[var(--sarema-border)] px-4 py-1.5 text-sm text-[var(--sarema-ivory)] hover:bg-[var(--sarema-border)]">
              Discard & re-record
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
