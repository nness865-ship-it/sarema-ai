import { HARMONIUM_KEY, NOTE_NAMES } from "@/core/music/swar";
import { saHz, useSession } from "@/core/session";
import { Segmented, Slider, cx } from "@/ui/kit";

const BLACK = new Set(["C#", "D#", "F#", "G#", "A#"]);

/** Choose the singer's Sa: key, octave and fine cents. Shared by every tool. */
export function SaPicker({ compact = false }: { compact?: boolean }) {
  const { sa, setSa } = useSession();
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-12 gap-1.5">
        {NOTE_NAMES.map((n) => {
          const active = n === sa.note;
          return (
            <button
              key={n}
              onClick={() => setSa({ note: n })}
              title={HARMONIUM_KEY[n]}
              className={cx(
                "group relative flex flex-col items-center justify-end rounded-lg border transition-all",
                compact ? "h-12 pb-1.5" : "h-20 pb-2.5",
                active
                  ? "border-saffron/60 bg-saffron/10 text-fg shadow-[0_0_30px_-8px_rgb(255_157_60/0.6)]"
                  : BLACK.has(n)
                    ? "border-line bg-ink-1 text-fg-dim hover:border-line-strong hover:text-fg"
                    : "border-line bg-ink-3 text-fg-dim hover:border-line-strong hover:text-fg",
              )}
            >
              {active && <span className="absolute top-2 h-1 w-1 rounded-full bg-saffron" />}
              <span className="text-[13px] font-medium">{n}</span>
              {!compact && <span className="mt-0.5 text-[9px] text-fg-faint">{HARMONIUM_KEY[n].replace("Safed ", "S").replace("Kali ", "K")}</span>}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-6">
        <div>
          <div className="mb-1.5 text-[12px] text-fg-dim">Octave</div>
          <Segmented
            value={sa.octave}
            onChange={(octave) => setSa({ octave })}
            options={[1, 2, 3, 4].map((o) => ({ value: o, label: String(o) }))}
          />
        </div>
        <div className="min-w-48 flex-1">
          <Slider
            label="Fine tune"
            value={sa.cents}
            min={-50}
            max={50}
            step={1}
            onChange={(cents) => setSa({ cents })}
            format={(v) => `${v > 0 ? "+" : ""}${v}¢ · ${saHz({ ...sa, cents: v }).toFixed(2)} Hz`}
          />
        </div>
      </div>
    </div>
  );
}
