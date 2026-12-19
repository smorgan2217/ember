"use client";

import { Card, CardHead, LockIcon, Ring } from "./parts";
import { SAMPLE } from "./sample";
import { useDay } from "./day-state";
import { Supplements, TopThree, Water } from "./live-cards";
import { OPEN_CLAUDE_EVENT } from "@/components/edge-menu/events";

type Props = {
  greeting: string;
  weekday: string;
  month: string;
  day: string;
  daysToNewYear: number;
  nextYear: number;
};

/**
 * The Today screen from the approved Ember design. Top 3, Water and Supplements are real and
 * saved (Sprint 1.3); the other cards show sample content, labelled as sample, until they are built.
 */
export function TodayView(p: Props) {
  const state = useDay();
  const pct = state.total ? state.done / state.total : 0;
  const hint = state.sample
    ? "Sample day shown in the preview."
    : state.data.loadFailed
      ? "Today's data didn't load. Reload the page to try again."
      : state.total === 0
        ? "Set up water, supplements and your top three below to start."
        : "";

  return (
    <>
      {/* Desktop: the four-column grid of the approved design, stretched to fill the window's height
          (never below 640px; shorter windows scroll). Tablet: two columns at natural height. */}
      <div className="hidden sm:grid grid-cols-2 min-[1100px]:grid-cols-4 gap-3 items-start min-[1100px]:items-stretch min-[1100px]:grid-rows-[auto_minmax(0,1fr)] min-[1100px]:h-[max(600px,calc(100dvh-40px))]">
        <Hero {...p} pct={pct} hint={hint} className="col-span-2" />
        <TopThree />
        <ClaudeNote reply />
        <Plan />
        <div className="flex flex-col gap-3 min-w-0 min-h-0 self-stretch">
          <Experiment />
          <Water />
          <Supplements grow />
        </div>
        <div className="flex flex-col gap-3 min-w-0 min-h-0 self-stretch">
          <Fuel />
          <CheckIn {...state} />
          <Gratitude grow />
        </div>
        <div className="flex flex-col gap-3 min-w-0 min-h-0 self-stretch">
          <Connection />
          <ThisWeek />
          <Streaks />
        </div>
      </div>

      {/* Phone: one column, in the order set out in the spec. */}
      <div className="sm:hidden flex flex-col gap-3">
        <Hero {...p} pct={pct} hint={hint} compact />
        <ClaudeNote />
        <TopThree />
        <NextUp />
        <Water />
        <Supplements />
        <Experiment />
        <Fuel />
        <CheckIn {...state} />
        <Gratitude />
        <Connection />
        <Streaks />
      </div>
    </>
  );
}

function Hero({ weekday, month, day, daysToNewYear, nextYear, greeting, pct, hint, compact, className = "" }: Props & { pct: number; hint: string; compact?: boolean; className?: string }) {
  return (
    <section
      aria-label="Today"
      className={`card relative overflow-hidden flex items-center justify-between gap-4 ${compact ? "p-5" : "px-6 py-5"} ${className}`}
      style={{ background: "var(--hero-bg)", borderColor: "var(--accent-line)", boxShadow: "0 20px 70px -30px var(--glow-lg)" }}
    >
      <div aria-hidden="true" className="absolute -right-20 -top-36 w-[460px] h-[420px] rounded-full" style={{ background: "radial-gradient(closest-side, var(--hero-flare), transparent)" }} />
      <div className="relative flex flex-col gap-1 min-w-0">
        <div className="label text-accent">
          {weekday} · {daysToNewYear} days to {nextYear}
        </div>
        <h1 className={`num leading-none tracking-tight ${compact ? "text-[44px]" : "text-[76px]"}`}>
          {month} <span className="text-accent" style={{ textShadow: "0 0 36px var(--glow-lg)" }}>{day}</span>
        </h1>
        <p className="mt-1.5 text-sm text-sub">
          {greeting} {hint && <span className="opacity-80">{hint}</span>}
        </p>
      </div>
      <Ring pct={pct} size={compact ? 64 : 108} stroke={compact ? 6 : 9}>
        <span className={`num font-bold ${compact ? "text-base" : "text-[28px]"}`}>{Math.round(pct * 100)}%</span>
        {!compact && <span className="text-[11px] text-sub">of today</span>}
      </Ring>
    </section>
  );
}

function ClaudeNote({ reply }: { reply?: boolean }) {
  return (
    <Card tone="accent" label="Claude" className="relative overflow-hidden">
      <CardHead title="Claude" color="text-accent" />
      <p className="text-sm leading-relaxed">{SAMPLE.chat[SAMPLE.chat.length - 1].text}</p>
      {reply && (
        <div className="flex gap-2 mt-auto">
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event(OPEN_CLAUDE_EVENT))}
            className="min-h-9 px-3.5 rounded-[10px] text-[13px] font-bold bg-[linear-gradient(135deg,#ff8a4d,#e8502a)] text-[#1a0b06]"
          >
            Reply
          </button>
        </div>
      )}
    </Card>
  );
}

function Plan() {
  return (
    <Card label="Today's plan" className="gap-1.5! min-h-0">
      <CardHead title="Today's plan" right="Lock = feed" />
      <div className="flex-1 min-h-0 flex flex-col gap-1.5 overflow-y-auto">
      {SAMPLE.plan.map((ev) => (
        <div key={ev.time + ev.title} className="flex gap-2.5 items-stretch min-h-[44px] max-h-[72px] flex-1 shrink-0">
          <div className="num w-10 shrink-0 text-[13px] text-sub self-center">{ev.time}</div>
          <div
            className={`flex-1 min-w-0 rounded-xl px-3 py-1 flex items-center justify-between gap-2 border ${
              ev.kind === "suggested" ? "bg-accent-soft border-accent-line shadow-[0_0_26px_-8px_var(--glow-lg)]" : ev.kind === "feed" ? "border-line" : "bg-inset border-line"
            }`}
          >
            <div className="min-w-0">
              <div className="text-sm font-semibold truncate">{ev.title}</div>
              <div className="text-xs text-sub truncate">{ev.meta}</div>
            </div>
            {ev.kind === "feed" && <LockIcon label="Read-only feed event" />}
          </div>
        </div>
      ))}
      </div>
    </Card>
  );
}

function NextUp() {
  const items = SAMPLE.plan.filter((e) => e.kind !== "own").slice(0, 2);
  return (
    <Card label="Next up">
      <CardHead title="Next up" />
      {items.map((ev) => (
        <div key={ev.title} className="flex items-center justify-between gap-2 min-h-9">
          <div className="min-w-0">
            <div className="text-sm font-semibold">{ev.title}</div>
            <div className="text-xs text-sub">
              {ev.time} · {ev.meta}
            </div>
          </div>
          {ev.kind === "feed" && <LockIcon label="Read-only feed event" />}
        </div>
      ))}
    </Card>
  );
}

function Experiment() {
  const e = SAMPLE.experiment;
  return (
    <Card tone="solid" label="Workout experiment">
      <CardHead title={`Move · Exp ${e.number} of 15`} color="text-[#1a0b06]" right={<span className="font-semibold text-[#1a0b06]">Day {e.day} of 7</span>} />
      <div className="text-xl font-bold leading-tight">{e.name}</div>
      <div className="text-[13px] leading-snug">Why I want this: {e.why}</div>
      <div className="flex gap-1.5" role="img" aria-label={`Enjoyment ratings so far: ${e.ratings.join(", ")}`}>
        {Array.from({ length: 7 }, (_, i) => {
          const v = e.ratings[i];
          const isToday = i === e.ratings.length;
          return (
            <div key={i} className={`num flex-1 h-8 rounded-lg flex items-center justify-center text-xs font-bold ${v ? "bg-[#1a0b06] text-[#ffd9c7]" : isToday ? "bg-[#1a0b06]/30" : "bg-[#1a0b06]/12"}`}>
              {v ?? (isToday ? <span className="text-[10px] uppercase tracking-wide">next</span> : "·")}
            </div>
          );
        })}
      </div>
      <div className="text-xs min-[1100px]:hidden">Rate enjoyment 1–10 after each session. Day 7: keep, tweak or drop.</div>
    </Card>
  );
}

function Fuel() {
  return (
    <Card label="Fuel this week">
      <CardHead title="Fuel · this week" color="text-green" right={`Eat out ≤ ${SAMPLE.fuel.limit}`} />
      <div className="flex gap-1.5">
        {SAMPLE.fuel.week.map((d, i) => (
          <div key={i} className="flex-1 flex flex-col items-center gap-1">
            <div
              className={`w-full h-[30px] rounded-lg ${d.kind === "home" ? "bg-green shadow-[0_0_14px_-4px_var(--green)]" : d.kind === "out" ? "bg-accent" : "bg-track"}`}
              title={d.kind === "home" ? "Ate at home" : d.kind === "out" ? "Ate out" : "Not logged"}
            />
            <span className="text-[11px] text-sub">{d.day}</span>
          </div>
        ))}
      </div>
      <div className="flex gap-3.5 text-[13px]">
        <span>
          <b className="num">{SAMPLE.fuel.week.filter((d) => d.kind === "home").length}</b> home
        </span>
        <span>
          <b className="num">{SAMPLE.fuel.week.filter((d) => d.kind === "out").length}</b> eaten out
        </span>
        <span className="text-sub">{SAMPLE.fuel.prep}</span>
      </div>
    </Card>
  );
}

const MOODS = ["Rough", "Low", "Okay", "Good", "Great"];

function CheckIn({ mood, setMood }: { mood: number | null; setMood: (m: number) => void }) {
  return (
    <Card label="Check-in">
      <CardHead title="Check-in · how's it going?" />
      <div className="flex gap-1.5" role="radiogroup" aria-label="Mood">
        {MOODS.map((m, i) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={mood === i}
            onClick={() => setMood(i)}
            className={`flex-1 min-h-10 rounded-[10px] text-xs font-semibold border ${mood === i ? "bg-[#f0562c] text-[#1a0b06] border-transparent shadow-[0_0_22px_-4px_var(--glow-lg)]" : "border-line"}`}
          >
            {m}
          </button>
        ))}
      </div>
    </Card>
  );
}

function Gratitude({ grow }: { grow?: boolean }) {
  return (
    <Card tone="amber" label="Gratitude" className={grow ? "flex-1 min-h-0" : ""}>
      <CardHead title="Grateful for · 1 of 3" color="text-amber" />
      <div className={grow ? "flex-1 min-h-0 overflow-y-auto flex flex-col" : "flex flex-col"}>
        <div className="text-sm min-h-[34px] shrink-0 flex items-center border-b border-[var(--amber-line)]">{SAMPLE.gratitude}</div>
        {grow && (
          <>
            <div aria-hidden="true" className="min-h-[34px] max-h-[44px] flex-1 shrink-0 border-b border-dashed border-[var(--amber-line)]" />
            <div aria-hidden="true" className="min-h-[34px] max-h-[44px] flex-1 shrink-0 border-b border-dashed border-[var(--amber-line)]" />
          </>
        )}
      </div>
      <label htmlFor={grow ? "grateful" : "grateful-phone"} className="sr-only">
        Add something you are grateful for
      </label>
      <input id={grow ? "grateful" : "grateful-phone"} disabled placeholder="Saving entries arrives in Sprint 1.4" className="field text-[13px]! min-h-10! opacity-70" />
    </Card>
  );
}

function Connection({ grow }: { grow?: boolean }) {
  return (
    <Card label="Connection" className={grow ? "flex-1 min-h-0" : "min-h-0 max-h-[45%]"}>
      <CardHead title="Connection" right="2 this week" />
      <div className="min-h-0 overflow-y-auto flex flex-col">
      {SAMPLE.people.map((p) => (
        <div key={p.name} className="flex items-center justify-between gap-2 min-h-10">
          <div className="min-w-0">
            <div className="text-sm font-semibold">{p.name}</div>
            <div className="text-xs text-sub">{p.meta}</div>
          </div>
          <span className="min-h-[34px] px-3 inline-flex items-center rounded-[9px] text-xs font-semibold border border-line text-sub">{p.cta}</span>
        </div>
      ))}
      </div>
    </Card>
  );
}

const DAYS = ["M", "T", "W", "T", "F", "S", "S"];

/** The week at a glance: one square per day for each habit. Fills the spare height on desktop. */
function ThisWeek() {
  const rows = SAMPLE.week.map((r) => ({ ...r, color: `var(--${r.color})` }));
  return (
    <Card label="This week" className="flex-1 min-h-0 gap-1.5! overflow-y-auto">
      <CardHead title="This week" right="Mon–Sun" />
      <div className="grid grid-cols-[62px_repeat(7,minmax(0,1fr))] gap-1 text-[11px] text-sub">
        <span />
        {DAYS.map((d, i) => (
          <span key={i} className={`text-center ${i === SAMPLE.weekToday ? "font-bold text-accent" : ""}`}>
            {d}
          </span>
        ))}
      </div>
      {rows.map((r) => (
        <div key={r.label} className="flex-1 min-h-[18px] max-h-10 grid grid-cols-[62px_repeat(7,minmax(0,1fr))] gap-1" role="img" aria-label={`${r.label}: ${r.days.filter((d) => d === "y").length} days this week`}>
          <span className="text-xs font-semibold self-center">{r.label}</span>
          {r.days.map((d, i) => (
            <span key={i} className="rounded-md" style={{ background: d === "y" ? r.color : d === "p" ? "var(--accent-soft)" : "var(--track)" }} />
          ))}
        </div>
      ))}
    </Card>
  );
}

/** The three streak counts in one compact card. */
function Streaks() {
  return (
    <section aria-label="Streaks" className="card rounded-[18px]! px-3.5 py-2.5 grid grid-cols-3 gap-1.5">
      {SAMPLE.streaks.map((s) => (
        <div key={s.label} className="flex flex-col items-center text-center">
          <span className="num font-bold leading-tight text-[26px]" style={{ color: s.color, textShadow: `0 0 22px ${s.color}` }}>
            {s.n}
          </span>
          <span className="text-[11px] text-sub leading-snug">{s.short}</span>
        </div>
      ))}
    </section>
  );
}
