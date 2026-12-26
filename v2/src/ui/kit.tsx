import type { ButtonHTMLAttributes, ReactNode } from "react";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

export function Panel({ children, className, title, aside }: { children: ReactNode; className?: string; title?: ReactNode; aside?: ReactNode }) {
  return (
    <section className={cx("relative rounded-2xl border border-line bg-ink-1/80 backdrop-blur-sm", className)}>
      {(title || aside) && (
        <header className="flex items-center justify-between px-5 pt-4 pb-1">
          <h3 className="text-[11px] font-medium uppercase tracking-[0.14em] text-fg-faint">{title}</h3>
          {aside}
        </header>
      )}
      <div className="p-5 pt-3">{children}</div>
    </section>
  );
}

type Variant = "primary" | "ghost" | "outline" | "accent";

export function Button({ variant = "outline", className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      {...rest}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-full px-4 h-9 text-[13px] font-medium transition-all duration-150 select-none",
        "disabled:opacity-40 disabled:pointer-events-none active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg/30",
        variant === "primary" && "bg-fg text-ink hover:bg-white",
        variant === "accent" && "bg-saffron text-ink hover:bg-saffron-soft shadow-[0_0_24px_-4px_rgb(255_157_60/0.5)]",
        variant === "outline" && "border border-line-strong text-fg hover:bg-ink-3 hover:border-fg/25",
        variant === "ghost" && "text-fg-dim hover:text-fg hover:bg-ink-3",
        className,
      )}
    />
  );
}

export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  className,
  size = "md",
}: {
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (v: T) => void;
  className?: string;
  size?: "sm" | "md";
}) {
  return (
    <div role="radiogroup" className={cx("inline-flex rounded-full border border-line bg-ink-2 p-0.5", className)}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={cx(
            "rounded-full font-medium transition-colors",
            size === "sm" ? "px-2.5 h-6 text-[11px]" : "px-3.5 h-7 text-[12px]",
            o.value === value ? "bg-fg text-ink" : "text-fg-dim hover:text-fg",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Slider({
  label,
  value,
  min = 0,
  max = 1,
  step = 0.01,
  onChange,
  format = (v) => `${Math.round(v * 100)}%`,
}: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
}) {
  const fill = ((value - min) / (max - min)) * 100;
  return (
    <label className="block">
      <div className="mb-1.5 flex items-baseline justify-between">
        <span className="text-[12px] text-fg-dim">{label}</span>
        <span className="font-mono text-[11px] tabular-nums text-fg">{format(value)}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ ["--fill" as string]: `${fill}%` }}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}

export function PageHeader({ eyebrow, title, children }: { eyebrow?: string; title: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow && <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.18em] text-fg-faint">{eyebrow}</p>}
        <h1 className="display text-[44px] leading-none text-fg">{title}</h1>
      </div>
      {children}
    </div>
  );
}

export function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div>
      <div className="text-[11px] uppercase tracking-[0.14em] text-fg-faint">{label}</div>
      <div className="mt-1 font-mono text-[15px] tabular-nums text-fg">{value}</div>
      {sub && <div className="text-[11px] text-fg-faint">{sub}</div>}
    </div>
  );
}
