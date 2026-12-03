/** Ch.56: the one place a learner can see, in plain terms, where their data
 * goes and actually exercise export/deletion over their account and its
 * server-side data (uploaded recordings, analysis results) — distinct from
 * My Library's export/delete, which only covers browser-local saved items,
 * and the Guru's own Memory panel (Ch.45), which only covers its session. */
import { useState } from "react";
import { AlertTriangle, Check, Download, HardDrive, Palette, ShieldCheck, Trash2 } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { deleteAccount, getAccountExport } from "../services/api";
import { THEMES, loadTheme, setTheme, type ThemeId } from "../utils/theme";

function ThemePicker() {
  const [active, setActive] = useState<ThemeId>(() => loadTheme());

  return (
    <section className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-5 space-y-3">
      <h2 className="flex items-center gap-2 text-sm font-medium text-[var(--sarema-ivory)]">
        <Palette size={15} className="text-[var(--sarema-gold)]" /> Theme
      </h2>
      <p className="text-sm text-[var(--sarema-ivory-dim)]">Choose how SaReMa AI looks. Applies instantly, everywhere, and is remembered on this device.</p>
      <div className="grid sm:grid-cols-2 gap-2.5">
        {THEMES.map((t) => (
          <button
            key={t.id}
            onClick={() => {
              setTheme(t.id);
              setActive(t.id);
            }}
            className={`flex items-start gap-3 rounded-lg border p-3 text-left transition-colors ${
              active === t.id ? "border-[var(--sarema-gold)] bg-[var(--sarema-gold)]/5" : "border-[var(--sarema-border)] hover:border-[var(--sarema-gold)]/40"
            }`}
          >
            <span className="flex shrink-0 overflow-hidden rounded-md border border-[var(--sarema-border)] w-10 h-10">
              <span className="w-1/2 h-full" style={{ background: t.swatch[0] }} />
              <span className="w-1/4 h-full" style={{ background: t.swatch[1] }} />
              <span className="w-1/4 h-full" style={{ background: t.swatch[2] }} />
            </span>
            <span className="min-w-0">
              <span className="flex items-center gap-1.5 text-sm font-medium text-[var(--sarema-ivory)]">
                {t.name}
                {active === t.id && <Check size={13} className="text-[var(--sarema-gold)]" />}
              </span>
              <span className="block text-xs text-[var(--sarema-ivory-dim)] mt-0.5">{t.description}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

export default function SettingsPage() {
  const { user, logout } = useAuth();
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const exportAccount = async () => {
    setExporting(true);
    setExportError(null);
    try {
      const data = await getAccountExport();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `sarema_account_${user?.username ?? "export"}_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : "Export failed.");
    } finally {
      setExporting(false);
    }
  };

  const confirmDelete = async () => {
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteAccount();
      logout();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Couldn't delete your account.");
      setDeleting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-6 py-8 space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-[var(--sarema-ivory)]">Settings & Data</h1>
        <p className="text-sm text-[var(--sarema-ivory-dim)] mt-1">
          Signed in as <span className="text-[var(--sarema-ivory)]">{user?.displayName}</span>.
        </p>
      </div>

      <ThemePicker />

      <section className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-5 space-y-3">
        <h2 className="flex items-center gap-2 text-sm font-medium text-[var(--sarema-ivory)]">
          <HardDrive size={15} className="text-[var(--sarema-gold)]" /> Where your data is processed
        </h2>
        <ul className="text-sm text-[var(--sarema-ivory-dim)] space-y-1.5 list-disc pl-5">
          <li>
            Audio you upload or record is sent only to SaReMa's own backend, running on this computer — pitch,
            tonic, raga, and taal analysis all run as local signal processing, with no cloud AI provider involved.
          </li>
          <li>
            The Guru tutor's text and image understanding run on a local language model (via Ollama) on this same
            machine — not a paid cloud API, and not sent to any third party.
          </li>
          <li>Your recordings, saved items, and account data are never used to train any model.</li>
          <li>
            Your account's recordings and analysis results are isolated from every other account — only you can
            read, re-analyze, or export them.
          </li>
          <li>Minimal account data is collected: a username, display name, and password — nothing else.</li>
        </ul>
      </section>

      <section className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-5 space-y-3">
        <h2 className="flex items-center gap-2 text-sm font-medium text-[var(--sarema-ivory)]">
          <Download size={15} className="text-[var(--sarema-gold)]" /> Export your account data
        </h2>
        <p className="text-sm text-[var(--sarema-ivory-dim)]">
          Downloads your account record and every analysis job tied to it on this server, as JSON. Phrases, taans,
          bandishes, reflections, and other saved items are kept only in this browser — use "Export everything" on
          the My Library page for those.
        </p>
        <button
          onClick={exportAccount}
          disabled={exporting}
          className="flex items-center gap-1.5 rounded-full border border-[var(--sarema-gold)]/50 bg-[var(--sarema-gold)]/10 text-[var(--sarema-gold)] px-3.5 py-1.5 text-xs font-medium hover:bg-[var(--sarema-gold)]/20 disabled:opacity-50"
        >
          <Download size={13} /> {exporting ? "Exporting…" : "Export account data (JSON)"}
        </button>
        {exportError && <p className="text-xs text-[var(--sarema-danger)]">{exportError}</p>}
      </section>

      <section className="rounded-lg border border-[var(--sarema-danger)]/40 bg-[var(--sarema-surface)] p-5 space-y-3">
        <h2 className="flex items-center gap-2 text-sm font-medium text-[var(--sarema-ivory)]">
          <Trash2 size={15} className="text-[var(--sarema-danger)]" /> Delete your account
        </h2>
        <p className="text-sm text-[var(--sarema-ivory-dim)]">
          Permanently deletes your account, every uploaded recording and analysis result tied to it on this server,
          and logs you out. This cannot be undone. Items saved only in this browser (My Library, Guru memory) are
          not touched by this — clear those separately first if you want them gone too.
        </p>
        {!confirmingDelete ? (
          <button
            onClick={() => setConfirmingDelete(true)}
            className="flex items-center gap-1.5 rounded-full border border-[var(--sarema-danger)]/50 text-[var(--sarema-danger)] px-3.5 py-1.5 text-xs font-medium hover:bg-[var(--sarema-danger)]/10"
          >
            <Trash2 size={13} /> Delete my account
          </button>
        ) : (
          <div className="space-y-2 rounded border border-[var(--sarema-danger)]/40 bg-[var(--sarema-danger)]/5 p-3">
            <p className="flex items-center gap-1.5 text-xs text-[var(--sarema-danger)]">
              <AlertTriangle size={13} /> Are you sure? This permanently deletes account "{user?.username}" and its
              server-side recordings.
            </p>
            <div className="flex gap-2">
              <button
                onClick={confirmDelete}
                disabled={deleting}
                className="rounded-full bg-[var(--sarema-danger)] text-white px-3.5 py-1.5 text-xs font-medium disabled:opacity-50"
              >
                {deleting ? "Deleting…" : "Yes, permanently delete"}
              </button>
              <button
                onClick={() => setConfirmingDelete(false)}
                disabled={deleting}
                className="rounded-full border border-[var(--sarema-border)] px-3.5 py-1.5 text-xs text-[var(--sarema-ivory-dim)]"
              >
                Cancel
              </button>
            </div>
            {deleteError && <p className="text-xs text-[var(--sarema-danger)]">{deleteError}</p>}
          </div>
        )}
      </section>

      <p className="flex items-center gap-1.5 text-xs text-[var(--sarema-ivory-dim)]/70">
        <ShieldCheck size={12} /> Nothing here affects any other account on this installation.
      </p>
    </div>
  );
}
