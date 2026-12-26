import { useEffect, useRef, useState } from "react";
import { Database, Drum, GraduationCap, Image as ImageIcon, Mic, Play, RotateCcw, Send, Sparkles, Square, Volume2, VolumeX, X } from "lucide-react";
import GuruMemoryPanel from "./GuruMemoryPanel";
import { getAudioContext } from "../utils/riyazAudio";
import { createAmbientChain } from "../utils/ambience";
import { loadSample } from "../utils/sampleBank";
import { playHarmoniumNote, resolveHarmoniumSample } from "../utils/harmonium";
import { NOTE_NAMES, noteNameToHz } from "../utils/pitch";
import { getGuruSessionId } from "../utils/guruSession";
import { consumePendingGuruPrompt } from "../utils/pendingGuruPrompt";
import { renderGuruMarkdown } from "../utils/miniMarkdown";
import { setPendingChatTaal } from "../utils/pendingChatTaal";
import {
  evaluateGuruAttempt,
  getGuruChatHistory,
  getGuruProgress,
  resetGuruChat,
  sendGuruChatImage,
  sendGuruChatMessage,
} from "../services/api";
import type { BuiltTaalMatra, GuruChatMessage, GuruProgressEntry, PhraseEvaluation, RagaPhrase } from "../types/analysis";

const NOTE_DURATION_S = 0.55;
const NOTE_GAP_S = 0.1;

const STARTER_PROMPTS = [
  "Teach me raga Yaman from scratch",
  "What's the difference between meend and gamak?",
  "Quiz me on taals",
  "How should I structure my daily riyaz?",
];

type RecorderState = "idle" | "requesting" | "recording" | "evaluating" | "error";

// Ch.46: voice is a thin convenience layer on top of the same text Guru —
// speech-to-text for dictating a message, optional text-to-speech for
// hearing the reply. Not every browser implements the Web Speech API, so
// both are feature-detected and the controls simply don't appear otherwise;
// text chat above is the unconditional fallback either way.
const SpeechRecognitionCtor: any =
  typeof window !== "undefined" ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition : null;
const speechSynthesisSupported = typeof window !== "undefined" && "speechSynthesis" in window;

export default function GuruChat() {
  const sessionId = useRef(getGuruSessionId()).current;

  const [messages, setMessages] = useState<GuruChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [loadedHistory, setLoadedHistory] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const [exercise, setExercise] = useState<RagaPhrase | null>(null);
  const [note, setNote] = useState("C");
  const [octave, setOctave] = useState(3);
  const [playingIdx, setPlayingIdx] = useState(-1);
  const playTimeoutsRef = useRef<number[]>([]);

  const [recorderState, setRecorderState] = useState<RecorderState>("idle");
  const [recorderError, setRecorderError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<PhraseEvaluation | null>(null);

  const [progress, setProgress] = useState<GuruProgressEntry[]>([]);
  const [builtTaal, setBuiltTaal] = useState<BuiltTaalMatra[] | null>(null);

  const [showMemory, setShowMemory] = useState(false);

  const [voiceListening, setVoiceListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [speakReplies, setSpeakReplies] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const recognitionRef = useRef<any>(null);

  const [pendingImage, setPendingImage] = useState<File | null>(null);
  const [pendingImageUrl, setPendingImageUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    getGuruChatHistory(sessionId)
      .then(setMessages)
      .catch((e) => setHistoryError(e instanceof Error ? e.message : "Couldn't load your chat history."))
      .finally(() => setLoadedHistory(true));
    getGuruProgress(sessionId).then(setProgress).catch(() => {});
  }, [sessionId]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, sending]);

  useEffect(() => {
    return () => {
      playTimeoutsRef.current.forEach((id) => window.clearTimeout(id));
      streamRef.current?.getTracks().forEach((t) => t.stop());
      recognitionRef.current?.stop();
      if (speechSynthesisSupported) window.speechSynthesis.cancel();
    };
  }, []);

  const tonicHz = noteNameToHz(note, octave);

  const send = async (text: string) => {
    const trimmed = text.trim();
    if (sending || (!trimmed && !pendingImage)) return;
    setChatError(null);
    const imageToSend = pendingImage;
    const imageUrlToRevoke = pendingImageUrl;
    setInput("");
    setPendingImage(null);
    setPendingImageUrl(null);
    setMessages((prev) => [
      ...prev,
      { role: "user", content: imageToSend ? `📷 ${trimmed || "(shared an image)"}` : trimmed },
    ]);
    setSending(true);
    try {
      const res = imageToSend
        ? await sendGuruChatImage(sessionId, imageToSend, trimmed)
        : await sendGuruChatMessage(sessionId, trimmed);
      setMessages((prev) => [...prev, { role: "assistant", content: res.reply, actions: res.actions }]);
      if (speakReplies) speakText(res.reply);
      if (res.exercise) {
        setExercise(res.exercise);
        setLastResult(null);
        setPlayingIdx(-1);
      }
      if (res.built_taal) {
        setBuiltTaal(res.built_taal);
        setPendingChatTaal(res.built_taal);
      }
    } catch (err) {
      setChatError(
        err instanceof Error
          ? `Couldn't reach the guru: ${err.message}`
          : "Couldn't reach the guru. Is the backend running with Ollama up?"
      );
    } finally {
      setSending(false);
      if (imageUrlToRevoke) URL.revokeObjectURL(imageUrlToRevoke);
    }
  };

  // Ch.50: a lesson's practice task can send the learner here with a
  // specific question pre-filled (e.g. "Teach me raga Yaman's pakad") -
  // consumed once, right after history loads, so it doesn't re-fire on
  // every re-render or get sent again on a later visit.
  const sentPendingPromptRef = useRef(false);
  useEffect(() => {
    if (!loadedHistory || sentPendingPromptRef.current) return;
    sentPendingPromptRef.current = true;
    const pending = consumePendingGuruPrompt();
    if (pending) send(pending);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadedHistory]);

  const handleImageSelect = (file: File | undefined) => {
    if (!file) return;
    if (pendingImageUrl) URL.revokeObjectURL(pendingImageUrl);
    setPendingImage(file);
    setPendingImageUrl(URL.createObjectURL(file));
  };

  const clearPendingImage = () => {
    if (pendingImageUrl) URL.revokeObjectURL(pendingImageUrl);
    setPendingImage(null);
    setPendingImageUrl(null);
  };

  const startNewChat = async () => {
    await resetGuruChat(sessionId);
    setMessages([]);
    setExercise(null);
    setLastResult(null);
    setChatError(null);
  };

  const playPhrase = async () => {
    if (!exercise) return;
    playTimeoutsRef.current.forEach((id) => window.clearTimeout(id));
    playTimeoutsRef.current = [];

    const ctx = getAudioContext();
    const outputGain = ctx.createGain();
    outputGain.gain.value = 0.9;
    outputGain.connect(ctx.destination);
    // The real harmonium recording reads as fairly high/reedy on its own, so
    // this leans warm: a real bass lift, a touch of room, and the brightness
    // pulled back instead of boosted.
    const tone = createAmbientChain(ctx, outputGain, {
      bassBoostDb: 8,
      bassBoostFrequency: 180,
      airBoostDb: -1,
      reverbMix: 0.12,
      reverbDecaySeconds: 1.2,
    });

    const freqs = exercise.notes.map((n) => tonicHz * Math.pow(2, n.semitone / 12));
    const resolved = freqs.map(resolveHarmoniumSample);
    const uniqueFiles = Array.from(new Set(resolved.map((r) => r.file)));
    const buffers = new Map(await Promise.all(uniqueFiles.map(async (f) => [f, await loadSample(ctx, f)] as const)));

    const step = NOTE_DURATION_S + NOTE_GAP_S;
    let startTime = ctx.currentTime + 0.1;
    resolved.forEach((r, i) => {
      const buffer = buffers.get(r.file);
      if (buffer) playHarmoniumNote(ctx, tone.input, buffer, startTime, r.rate, NOTE_DURATION_S, 0.55);
      const delayMs = Math.max(0, startTime - ctx.currentTime) * 1000;
      playTimeoutsRef.current.push(window.setTimeout(() => setPlayingIdx(i), delayMs));
      startTime += step;
    });
    playTimeoutsRef.current.push(
      window.setTimeout(() => setPlayingIdx(-1), Math.max(0, startTime - ctx.currentTime) * 1000)
    );
  };

  const startRecording = async () => {
    setLastResult(null);
    setRecorderError(null);
    setRecorderState("requesting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : undefined;
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        if (!exercise) return;
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        setRecorderState("evaluating");
        try {
          const result = await evaluateGuruAttempt(blob, tonicHz, exercise.raga, exercise.phrase_type, sessionId);
          setLastResult(result);
          setRecorderState("idle");
          getGuruProgress(sessionId).then(setProgress).catch(() => {});

          const pct = Math.round(result.score * 100);
          const summary =
            `I just sang it — the app measured ${pct}%.` +
            (result.missing.length ? ` I missed: ${result.missing.join(", ")}.` : "") +
            (result.extra.length ? ` Extra notes: ${result.extra.join(", ")}.` : "");
          send(summary);
        } catch (err) {
          setRecorderError(err instanceof Error ? err.message : "Couldn't evaluate that recording.");
          setRecorderState("error");
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecorderState("recording");
    } catch (err) {
      setRecorderError(err instanceof Error ? `Microphone access failed: ${err.message}` : "Microphone access failed.");
      setRecorderState("error");
    }
  };

  const stopRecording = () => mediaRecorderRef.current?.stop();

  const speakText = (text: string) => {
    if (!speechSynthesisSupported) return;
    window.speechSynthesis.cancel();
    // Strip markdown emphasis/headers so the spoken version doesn't read out asterisks and hashes.
    const clean = text.replace(/[*_#`]/g, "");
    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.onstart = () => setSpeaking(true);
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(utterance);
  };

  const stopSpeaking = () => {
    if (speechSynthesisSupported) window.speechSynthesis.cancel();
    setSpeaking(false);
  };

  const startVoiceListening = () => {
    if (!SpeechRecognitionCtor) return;
    setVoiceError(null);
    const recognition = new SpeechRecognitionCtor();
    recognition.lang = "en-IN";
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.onresult = (event: any) => {
      let transcript = "";
      for (let i = 0; i < event.results.length; i++) transcript += event.results[i][0].transcript;
      setInput(transcript);
    };
    recognition.onerror = (event: any) => {
      setVoiceError(event.error === "not-allowed" ? "Microphone access denied." : "Couldn't hear that — try again.");
      setVoiceListening(false);
    };
    recognition.onend = () => setVoiceListening(false);
    recognitionRef.current = recognition;
    try {
      recognition.start();
      setVoiceListening(true);
    } catch {
      setVoiceError("Couldn't start listening.");
    }
  };

  const stopVoiceListening = () => {
    recognitionRef.current?.stop();
    setVoiceListening(false);
  };

  const openInTaalBuilder = () => {
    window.dispatchEvent(new CustomEvent("sarema:navigate", { detail: { view: "taalmaker" } }));
  };

  return (
    <div className="flex flex-col h-full rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] overflow-hidden">
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--sarema-border)] shrink-0">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-medium text-[var(--sarema-ivory)]">
            <GraduationCap size={16} className="text-[var(--sarema-gold)]" /> Guru
          </h3>
          <p className="text-[11px] text-[var(--sarema-ivory-dim)]/70 mt-0.5">
            Local AI tutor (Ollama, on your device — no cloud, no cost), grounded in this app's raga/taal data.
            {progress.length > 0 && (
              <span className="text-[var(--sarema-gold-soft)]"> {progress.length} practice attempt{progress.length === 1 ? "" : "s"} logged.</span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={() => setShowMemory((v) => !v)}
            title="Memory settings"
            className="flex items-center gap-1 text-[11px] text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-gold)]"
          >
            <Database size={12} /> Memory
          </button>
          <button
            onClick={startNewChat}
            title="Start a new conversation"
            className="flex items-center gap-1 text-[11px] text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-gold)]"
          >
            <RotateCcw size={12} /> New chat
          </button>
        </div>
      </div>

      {showMemory && <GuruMemoryPanel sessionId={sessionId} onClose={() => setShowMemory(false)} />}

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
        {!loadedHistory && <p className="text-xs text-[var(--sarema-ivory-dim)]/60">Loading…</p>}
        {loadedHistory && historyError && messages.length === 0 && (
          <p className="text-xs text-[var(--sarema-danger)]">{historyError} (Showing this as a fresh conversation, but your earlier messages may still exist — try reloading.)</p>
        )}
        {loadedHistory && !historyError && messages.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center text-center gap-4 py-10">
            <GraduationCap size={32} className="text-[var(--sarema-gold)]/50" />
            <p className="text-sm text-[var(--sarema-ivory-dim)] max-w-sm">
              Ask about any raga, taal, or technique — or ask to be taught one, and you'll get a real phrase to sing
              and sing back.
            </p>
            <div className="flex flex-wrap justify-center gap-2 max-w-md">
              {STARTER_PROMPTS.map((p) => (
                <button
                  key={p}
                  onClick={() => send(p)}
                  className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full border border-[var(--sarema-border)] text-[var(--sarema-ivory-dim)] hover:border-[var(--sarema-gold)]/50 hover:text-[var(--sarema-gold)] transition-colors"
                >
                  <Sparkles size={11} /> {p}
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}>
            {m.role === "assistant" && m.actions && m.actions.length > 0 && (
              <div className="max-w-[85%] mb-1 flex flex-wrap gap-1">
                {m.actions.map((a, ai) => (
                  <span
                    key={ai}
                    className="text-[10px] px-2 py-0.5 rounded-full border border-[var(--sarema-gold)]/30 bg-[var(--sarema-gold)]/10 text-[var(--sarema-gold-soft)]"
                  >
                    🔧 {a}
                  </span>
                ))}
              </div>
            )}
            <div
              className={`max-w-[85%] rounded-lg px-3.5 py-2.5 text-sm leading-relaxed ${
                m.role === "user"
                  ? "bg-[var(--sarema-gold)]/15 text-[var(--sarema-ivory)] border border-[var(--sarema-gold)]/30 whitespace-pre-wrap"
                  : "bg-[var(--sarema-surface-2)] text-[var(--sarema-ivory)] border border-[var(--sarema-border)]"
              }`}
            >
              {m.role === "assistant" ? renderGuruMarkdown(m.content) : m.content}
            </div>
          </div>
        ))}
        {sending && (
          <div className="flex justify-start">
            <div className="rounded-lg px-3.5 py-2.5 text-sm bg-[var(--sarema-surface-2)] border border-[var(--sarema-border)] text-[var(--sarema-ivory-dim)] italic">
              Guru is thinking…
            </div>
          </div>
        )}
      </div>

      {chatError && <p className="text-[11px] text-[var(--sarema-danger)] px-5 pb-1 shrink-0">{chatError}</p>}

      {exercise && (
        <div className="mx-5 mb-3 rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-bg)]/40 p-4 space-y-3 shrink-0">
          <p className="text-xs text-[var(--sarema-ivory-dim)]">
            Exercise: <span className="text-[var(--sarema-gold)] font-medium">{exercise.raga}</span> — {exercise.phrase_type}
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            {exercise.notes.map((n, i) => (
              <span
                key={i}
                className={`px-2.5 py-1.5 rounded-md border text-sm font-semibold font-mono transition-colors ${
                  playingIdx === i
                    ? "bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] border-[var(--sarema-gold)]"
                    : "border-[var(--sarema-border)] text-[var(--sarema-ivory)]"
                }`}
              >
                {n.sargam}
              </span>
            ))}
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Your Sa</label>
              <select
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1.5 text-sm text-[var(--sarema-ivory)]"
              >
                {NOTE_NAMES.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Octave</label>
              <select
                value={octave}
                onChange={(e) => setOctave(parseInt(e.target.value, 10))}
                className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1.5 text-sm text-[var(--sarema-ivory)]"
              >
                {[2, 3, 4].map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </div>
            <button
              onClick={playPhrase}
              className="flex items-center gap-2 rounded-full bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] px-4 py-2 text-sm font-medium hover:bg-[var(--sarema-gold-soft)]"
            >
              <Play size={14} /> Play phrase
            </button>
            {recorderState === "recording" ? (
              <button
                onClick={stopRecording}
                className="flex items-center gap-2 rounded-full bg-[var(--sarema-danger)] text-white px-4 py-2 text-sm font-medium hover:opacity-90"
              >
                <Square size={12} /> Stop
              </button>
            ) : (
              <button
                disabled={recorderState === "requesting" || recorderState === "evaluating"}
                onClick={startRecording}
                className="flex items-center gap-2 rounded-full border border-[var(--sarema-gold)]/50 bg-[var(--sarema-gold)]/10 text-[var(--sarema-gold)] px-4 py-2 text-sm font-medium hover:bg-[var(--sarema-gold)]/20 disabled:opacity-50"
              >
                <Mic size={14} />
                {recorderState === "requesting" ? "Requesting mic…" : recorderState === "evaluating" ? "Evaluating…" : "Record"}
              </button>
            )}
          </div>

          {recorderError && <p className="text-[11px] text-[var(--sarema-danger)]">{recorderError}</p>}
          {lastResult && (
            <p className="text-xs text-[var(--sarema-ivory-dim)]">
              Scored <span className="text-[var(--sarema-gold)] font-semibold">{Math.round(lastResult.score * 100)}%</span> —
              sent to the guru above.
            </p>
          )}
        </div>
      )}

      {builtTaal && (
        <div className="mx-5 mb-3 rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-bg)]/40 p-4 flex items-center justify-between gap-3 shrink-0">
          <p className="text-xs text-[var(--sarema-ivory-dim)] flex items-center gap-2">
            <Drum size={14} className="text-[var(--sarema-gold)]" />
            Built a <span className="text-[var(--sarema-gold)] font-medium">{builtTaal.length}-beat</span> taal — ready to load.
          </p>
          <button
            onClick={openInTaalBuilder}
            className="flex items-center gap-1.5 rounded-full bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] px-3.5 py-1.5 text-xs font-medium hover:bg-[var(--sarema-gold-soft)] shrink-0"
          >
            <Drum size={12} /> Open in Taal Builder
          </button>
        </div>
      )}

      {pendingImageUrl && (
        <div className="flex items-center gap-2 px-5 pb-2 shrink-0">
          <div className="relative">
            <img src={pendingImageUrl} alt="Attached" className="h-14 w-14 object-cover rounded-md border border-[var(--sarema-border)]" />
            <button
              onClick={clearPendingImage}
              title="Remove image"
              className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-[var(--sarema-danger)] text-white flex items-center justify-center"
            >
              <X size={10} />
            </button>
          </div>
          <p className="text-[11px] text-[var(--sarema-ivory-dim)]/70">
            Image attached — the local vision model will describe it to the guru.
          </p>
        </div>
      )}

      {voiceListening && (
        <div className="flex items-center gap-2 px-5 pb-2 shrink-0">
          <span className="relative flex h-2.5 w-2.5">
            <span className="absolute inline-flex h-full w-full rounded-full bg-[var(--sarema-danger)] opacity-75 animate-ping" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[var(--sarema-danger)]" />
          </span>
          <p className="text-[11px] text-[var(--sarema-danger)]">Microphone is listening — tap the mic again to stop.</p>
        </div>
      )}
      {voiceError && <p className="text-[11px] text-[var(--sarema-danger)] px-5 pb-1 shrink-0">{voiceError}</p>}

      <div className="flex items-center gap-2 px-5 py-3.5 border-t border-[var(--sarema-border)] shrink-0">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            handleImageSelect(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <button
          onClick={() => fileInputRef.current?.click()}
          title="Attach an image"
          className="flex items-center justify-center w-9 h-9 rounded-full border border-[var(--sarema-border)] text-[var(--sarema-ivory-dim)] hover:border-[var(--sarema-gold)]/50 hover:text-[var(--sarema-gold)] shrink-0"
        >
          <ImageIcon size={15} />
        </button>
        {SpeechRecognitionCtor && (
          <button
            onClick={voiceListening ? stopVoiceListening : startVoiceListening}
            title={voiceListening ? "Stop listening" : "Dictate your message (optional, text always works too)"}
            className={`flex items-center justify-center w-9 h-9 rounded-full border shrink-0 ${
              voiceListening
                ? "border-[var(--sarema-danger)] bg-[var(--sarema-danger)]/15 text-[var(--sarema-danger)]"
                : "border-[var(--sarema-border)] text-[var(--sarema-ivory-dim)] hover:border-[var(--sarema-gold)]/50 hover:text-[var(--sarema-gold)]"
            }`}
          >
            {voiceListening ? <Square size={14} /> : <Mic size={15} />}
          </button>
        )}
        {speechSynthesisSupported && (
          <button
            onClick={speaking ? stopSpeaking : () => setSpeakReplies((v) => !v)}
            title={
              speaking
                ? "Stop speaking"
                : speakReplies
                ? "Spoken replies are on — click to turn off"
                : "Turn on spoken replies"
            }
            className={`flex items-center justify-center w-9 h-9 rounded-full border shrink-0 ${
              speaking || speakReplies
                ? "border-[var(--sarema-gold)] bg-[var(--sarema-gold)]/15 text-[var(--sarema-gold)]"
                : "border-[var(--sarema-border)] text-[var(--sarema-ivory-dim)] hover:border-[var(--sarema-gold)]/50 hover:text-[var(--sarema-gold)]"
            }`}
          >
            {speaking ? <VolumeX size={15} /> : speakReplies ? <Volume2 size={15} /> : <Volume2 size={15} className="opacity-50" />}
          </button>
        )}
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") send(input);
          }}
          placeholder={pendingImage ? "Say something about the image (optional)…" : "Ask the guru anything…"}
          className="flex-1 rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-3 py-2 text-sm text-[var(--sarema-ivory)]"
        />
        <button
          onClick={() => send(input)}
          disabled={sending || (!input.trim() && !pendingImage)}
          className="flex items-center gap-1.5 rounded-full bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] px-4 py-2 text-sm font-medium hover:bg-[var(--sarema-gold-soft)] disabled:opacity-50"
        >
          <Send size={14} /> Send
        </button>
      </div>

      {progress.length > 0 && (
        <details className="px-5 pb-3 shrink-0">
          <summary className="text-xs text-[var(--sarema-ivory-dim)] cursor-pointer hover:text-[var(--sarema-gold)]">
            Practice history ({progress.length} attempt{progress.length === 1 ? "" : "s"})
          </summary>
          <div className="mt-2 space-y-1 max-h-32 overflow-y-auto">
            {progress
              .slice()
              .reverse()
              .map((a, i) => (
                <div key={i} className="text-[11px] text-[var(--sarema-ivory-dim)] flex justify-between">
                  <span>
                    {a.raga} ({a.phrase_type})
                  </span>
                  <span className="text-[var(--sarema-gold)]">{Math.round(a.score * 100)}%</span>
                </div>
              ))}
          </div>
        </details>
      )}
    </div>
  );
}
