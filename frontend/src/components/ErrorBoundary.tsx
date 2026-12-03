import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle } from "lucide-react";

interface Props {
  children: ReactNode;
  /** false when nested inside the app shell's <main>, so the fallback
   * doesn't force a full viewport height inside an already-smaller area. */
  fullScreen?: boolean;
}

interface State {
  error: Error | null;
}

/** Without this, an uncaught render error anywhere in the tree (a bad API
 * response shape, a null the UI didn't expect) white-screens the entire app
 * with nothing in the DOM and no way back except a manual refresh. This
 * catches it, shows what broke, and offers a reload instead of a blank
 * page — no retry of the broken state, since React won't re-render a
 * subtree that already threw without a full remount. */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Unhandled error in app tree:", error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <div className={`flex items-center justify-center px-6 ${this.props.fullScreen === false ? "py-16" : "min-h-screen"}`}>
          <div className="max-w-md w-full rounded-lg border border-[var(--sarema-danger)]/40 bg-[var(--sarema-surface)] p-6 text-center">
            <AlertTriangle className="mx-auto text-[var(--sarema-danger)] mb-3" size={28} />
            <h1 className="text-base font-medium text-[var(--sarema-ivory)] mb-1.5">Something went wrong</h1>
            <p className="text-sm text-[var(--sarema-ivory-dim)] mb-4">
              This page hit an unexpected error. Your saved data is untouched — this only affects what was on
              screen. Reloading usually fixes it.
            </p>
            <p className="text-xs text-[var(--sarema-ivory-dim)]/70 font-mono mb-4 break-words">{this.state.error.message}</p>
            <button
              onClick={() => window.location.reload()}
              className="rounded-full bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] px-4 py-2 text-sm font-medium"
            >
              Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
