import type { ReactNode, Ref } from "react";

/** Shared card frame. `tone` picks the border and background treatment from the design. */
export function Card({
  children,
  className = "",
  tone = "plain",
  label,
  ref,
}: {
  ref?: Ref<HTMLElement>;
  children: ReactNode;
  className?: string;
  tone?: "plain" | "accent" | "amber" | "solid";
  label?: string;
}) {
  const tones: Record<string, string> = {
    plain: "card",
    accent: "card border-accent-line!",
    amber: "card bg-[var(--amber-bg)]! border-[var(--amber-line)]!",
    solid: "rounded-[22px] text-[#1a0b06] bg-[linear-gradient(140deg,#ff8a4d_0%,#f0562c_100%)] shadow-[0_18px_60px_-22px_var(--glow-lg)]",
  };
  return (
    <section ref={ref} aria-label={label} className={`${tones[tone]} px-[18px] py-3 flex flex-col gap-2.5 min-w-0 ${className}`}>
      {children}
    </section>
  );
}

/** The small uppercase heading row of a card, with an optional note on the right. */
export function CardHead({
  title,
  color = "text-sub",
  right,
  sample = true,
}: {
  title: string;
  color?: string;
  right?: ReactNode;
  sample?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="flex items-center gap-2 min-w-0">
        <span className={`label ${color} whitespace-nowrap`}>{title}</span>
        {sample && <SampleTag />}
      </span>
      {right && <span className="text-xs text-current/70 shrink-0">{right}</span>}
    </div>
  );
}

export function SampleTag() {
  return (
    <span className="text-[10px] font-semibold uppercase tracking-wider px-1.5 py-px rounded-full border border-current/25 opacity-75">
      Sample
    </span>
  );
}

/** A progress ring like the design's day ring. `pct` is 0 to 1. */
export function Ring({ pct, size, stroke, children }: { pct: number; size: number; stroke: number; children?: ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" style={{ filter: "drop-shadow(0 0 10px var(--glow-lg))" }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--track)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          opacity={pct > 0 ? 1 : 0}
          className="transition-[stroke-dasharray] duration-500"
          stroke="var(--accent)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${c * pct} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
}

export function LockIcon({ label }: { label: string }) {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" role="img" aria-label={label} className="text-sub shrink-0">
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}
