import { useCallback, useRef, useState } from "react";
import { UploadCloud, AlertCircle, ShieldCheck } from "lucide-react";

const ACCEPTED = [".wav", ".mp3", ".flac", ".m4a", ".ogg"];

interface Props {
  onFileSelected: (file: File) => void;
  disabled?: boolean;
}

export default function Uploader({ onFileSelected, disabled }: Props) {
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const validateAndSelect = useCallback(
    (file: File) => {
      const ext = "." + (file.name.split(".").pop() ?? "").toLowerCase();
      if (!ACCEPTED.includes(ext)) {
        setError(`Unsupported format "${ext}". Allowed: ${ACCEPTED.join(", ")}`);
        return;
      }
      setError(null);
      setPendingFile(file);
    },
    []
  );

  // Ch.56: nothing is sent anywhere until the learner explicitly confirms,
  // and the confirmation names exactly where it's going.
  if (pendingFile) {
    return (
      <div className="w-full rounded-lg border border-[var(--sarema-gold)]/40 bg-[var(--sarema-surface)] px-6 py-6 text-center space-y-3">
        <ShieldCheck size={28} className="mx-auto text-[var(--sarema-gold)]" />
        <p className="text-[var(--sarema-ivory)] font-medium">Upload "{pendingFile.name}" for analysis?</p>
        <p className="text-sm text-[var(--sarema-ivory-dim)] max-w-sm mx-auto">
          This file will be sent to SaReMa's own backend, running on this computer, for pitch/raga/taal analysis.
          It is not sent to any cloud AI provider, and it is not used to train any model. It stays stored on this
          machine, tied only to your account, until you delete it.
        </p>
        <div className="flex items-center justify-center gap-3 pt-1">
          <button
            onClick={() => setPendingFile(null)}
            className="px-4 py-1.5 rounded-full text-sm border border-[var(--sarema-border)] text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]"
          >
            Cancel
          </button>
          <button
            onClick={() => {
              onFileSelected(pendingFile);
              setPendingFile(null);
            }}
            className="px-4 py-1.5 rounded-full text-sm bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] font-medium"
          >
            Upload for analysis
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          if (disabled) return;
          const file = e.dataTransfer.files?.[0];
          if (file) validateAndSelect(file);
        }}
        onClick={() => !disabled && inputRef.current?.click()}
        className={`flex flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed px-8 py-14 text-center transition-colors cursor-pointer
          ${dragOver ? "border-[var(--sarema-gold)] bg-[var(--sarema-surface-2)]" : "border-[var(--sarema-border)] bg-[var(--sarema-surface)]"}
          ${disabled ? "opacity-50 cursor-not-allowed" : "hover:border-[var(--sarema-gold)]/60"}`}
      >
        <UploadCloud size={36} className="text-[var(--sarema-gold)]" />
        <div>
          <p className="text-[var(--sarema-ivory)] font-medium">
            Drop a recording here, or click to browse
          </p>
          <p className="text-sm text-[var(--sarema-ivory-dim)] mt-1">
            WAV, MP3, FLAC, M4A, OGG — up to 300 MB
          </p>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED.join(",")}
          className="hidden"
          disabled={disabled}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) validateAndSelect(file);
            e.target.value = "";
          }}
        />
      </div>
      {error && (
        <div className="mt-3 flex items-center gap-2 text-sm text-[var(--sarema-danger)]">
          <AlertCircle size={16} />
          {error}
        </div>
      )}
    </div>
  );
}
