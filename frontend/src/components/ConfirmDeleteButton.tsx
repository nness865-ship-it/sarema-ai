import { useEffect, useRef, useState } from "react";
import { Trash2, Check, X } from "lucide-react";

const ARM_TIMEOUT_MS = 4000;

interface ConfirmDeleteButtonProps {
  onConfirm: () => void;
  title?: string;
  size?: number;
  className?: string;
}

/** A delete control that needs two clicks: the first arms it (swapping the
 * icon for a confirm/cancel pair for a few seconds), the second actually
 * deletes. Used anywhere a click would otherwise destroy named user content
 * with no undo, instead of a native confirm() dialog. */
export default function ConfirmDeleteButton({ onConfirm, title = "Delete", size = 14, className = "" }: ConfirmDeleteButtonProps) {
  const [armed, setArmed] = useState(false);
  const timeoutRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
    };
  }, []);

  if (!armed) {
    return (
      <button
        onClick={() => {
          setArmed(true);
          timeoutRef.current = window.setTimeout(() => setArmed(false), ARM_TIMEOUT_MS);
        }}
        title={title}
        className={`text-[var(--sarema-ivory-dim)] hover:text-red-400 shrink-0 ${className}`}
      >
        <Trash2 size={size} />
      </button>
    );
  }

  return (
    <span className={`flex items-center gap-1.5 shrink-0 ${className}`}>
      <span className="text-[10px] text-[var(--sarema-danger)]">Delete?</span>
      <button
        onClick={() => {
          if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
          setArmed(false);
          onConfirm();
        }}
        title="Confirm delete"
        className="text-red-400 hover:text-red-300"
      >
        <Check size={size} />
      </button>
      <button
        onClick={() => {
          if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
          setArmed(false);
        }}
        title="Cancel"
        className="text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]"
      >
        <X size={size} />
      </button>
    </span>
  );
}
