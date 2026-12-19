"use client";

import { Card, CardHead, LockIcon, Ring } from "./parts";
import { SAMPLE } from "./sample";
import { useSampleDay } from "./sample-day";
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
 * The Today screen from the approved Ember design. Until each card is wired to real data
 * (Sprints 1.3, 1.4 and later milestones), it shows sample content, labelled as sample,
 * and taps only change this screen.
 */
export function TodayView(p: Props) {
  const state = useSampleDay();
  const pct = state.done / state.total;

  return (
    <>
      {/* Desktop: the four-column grid of the approved design, stretched to fill the window's height
          (never below 640px; shorter windows scroll). Tablet: two columns at natural height. */}
      <div className="hidden sm:grid grid-cols-2 min-[1100px]:grid-cols-4 gap-3 items-start min-[1100px]:items-stretch min-[1100px]:grid-rows-[auto_minmax(0,1fr)] min-[1100px]:h-[max(600px,calc(100dvh-40px))]">
        <Hero {...p} pct={pct} className="col-span-2" />
        <TopThree {...state} />
        <ClaudeNote reply />
        <Plan />
        <div className="flex flex-col gap-3 min-w-0 min-h-0 self-stretch">
          <Experiment />
          <Water {...state} />
          <Supplements {...state} grow />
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
        <Hero {...p} pct={pct} compact />
        <ClaudeNote />
        <TopThree {...state} />
        <NextUp />
        <Water {...state} />
        <Supplements {...state} />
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

function Hero({ weekday, month, day, daysToNewYear, nextYear, greeting, pct, compact, className = "" }: Props & { pct: number; compact?: boolean; className?: string }) {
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
          {greeting} <span className="opacity-80">Sample day shown until your habits are set up.</span>
        </p>
      </div>
      <Ring pct={pct} size={compact ? 64 : 108} stroke={compact ? 6 : 9}>
        <span className={`num font-bold ${compact ? "text-base" : "text-[28px]"}`}>{Math.round(pct * 100)}%</span>
        {!compact && <span className="text-[11px] text-sub">of today</span>}
      </Ring>
    </section>
  );
}

function TopThree({ top, toggleTop }: { top: boolean[]; toggleTop: (i: number) => void }) {
  return (
    <Card label="Top three">
      <CardHead title="Top 3" right={<span className="num">{top.filter(Boolean).length}/3</span>} />
      {SAMPLE.top3.map((t, i) => (
        <label key={t.text} className="flex items-center gap-3 text-sm min-h-8 cursor-pointer">
          <input type="checkbox" checked={top[i]} onChange={() => toggleTop(i)} className="w-[18px] h-[18px] accent-[var(--accent)]" />
          <span className={top[i] ? "text-sub line-through" : ""}>{t.text}</span>
        </label>
      ))}
    </Card>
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

function Water({ water, addWater, subWater }: { water: number; addWater: () => void; subWater: () => void }) {
  const target = SAMPLE.water.target;
  return (
    <Card label="Water" className="flex-row! items-center gap-4!">
      <div className="w-[46px] h-[80px] min-[1100px]:h-[64px] rounded-xl border-2 border-track relative overflow-hidden shrink-0 shadow-[0_0_26px_-6px_var(--water)]">
        <div className="absolute inset-x-0 bottom-0 transition-[height] duration-300" style={{ height: `${(water / target) * 100}%`, background: "linear-gradient(180deg, var(--water), var(--water-2))" }} />
      </div>
      <div className="flex-1 min-w-0">
        <CardHead title="Water" color="text-water" />
        <div>
          <span className="num text-[38px] font-bold">{water}</span>
          <span className="num text-base text-sub"> /{target} glasses</span>
        </div>
      </div>
      <div className="flex flex-col min-[1100px]:flex-row-reverse gap-2">
        <button type="button" aria-label="Add a glass" onClick={addWater} className="w-11 h-11 rounded-full bg-water text-[#06202e] text-[22px] font-bold">
          +
        </button>
        <button type="button" aria-label="Remove a glass" onClick={subWater} className="w-11 h-11 rounded-full border border-line text-[22px]">
          −
        </button>
      </div>
    </Card>
  );
}

function Supplements({ supps, toggleSupp, grow }: { supps: boolean[]; toggleSupp: (i: number) => void; grow?: boolean }) {
  return (
    <Card label="Supplements" className={grow ? "flex-1 min-h-0" : ""}>
      <CardHead title="Supplements" right={<span className="num">{supps.filter(Boolean).length}/{supps.length}</span>} />
      <div className={grow ? "flex-1 min-h-0 flex flex-col gap-2 overflow-y-auto -mx-1 px-1" : "grid grid-cols-2 gap-2"}>
        {SAMPLE.supplements.map((s, i) => (
          <button
            key={s.name}
            type="button"
            aria-pressed={supps[i]}
            onClick={() => toggleSupp(i)}
            className={`rounded-xl px-3 text-[13px] font-semibold border flex items-center ${grow ? "flex-1 min-h-[34px] max-h-[54px] justify-between" : "min-h-[38px] justify-center"} ${
              supps[i] ? "bg-accent-soft text-accent border-accent-line" : "border-line"
            }`}
          >
            <span>
              {supps[i] ? "✓ " : ""}
              {s.name}
            </span>
            {grow && <span className="text-xs font-medium text-sub">{s.when}</span>}
          </button>
        ))}
      </div>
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
      <div className="text-sm min-h-[30px] flex items-center border-b border-[var(--amber-line)]">{SAMPLE.gratitude}</div>
      {grow && (
        <>
          <div aria-hidden="true" className="flex-1 min-h-0 max-h-[44px] border-b border-dashed border-[var(--amber-line)]" />
          <div aria-hidden="true" className="flex-1 min-h-0 max-h-[44px] border-b border-dashed border-[var(--amber-line)]" />
          <div aria-hidden="true" className="flex-1" />
        </>
      )}
      <label htmlFor={grow ? "grateful" : "grateful-phone"} className="sr-only">
        Add something you are grateful for
      </label>
      <input id={grow ? "grateful" : "grateful-phone"} disabled placeholder="Saving entries arrives in Sprint 1.4" className="field text-[13px]! min-h-10! opacity-70" />
    </Card>
  );
}

function Connection({ grow }: { grow?: boolean }) {
  return (
    <Card label="Connection" className={grow ? "flex-1" : ""}>
      <CardHead title="Connection" right="2 this week" />
      {SAMPLE.people.map((p) => (
        <div key={p.name} className="flex items-center justify-between gap-2 min-h-10">
          <div className="min-w-0">
            <div className="text-sm font-semibold">{p.name}</div>
            <div className="text-xs text-sub">{p.meta}</div>
          </div>
          <span className="min-h-[34px] px-3 inline-flex items-center rounded-[9px] text-xs font-semibold border border-line text-sub">{p.cta}</span>
        </div>
      ))}
    </Card>
  );
}

const DAYS = ["M", "T", "W", "T", "F", "S", "S"];

/** The week at a glance: one square per day for each habit. Fills the spare height on desktop. */
function ThisWeek() {
  const rows = SAMPLE.week.map((r) => ({ ...r, color: `var(--${r.color})` }));
  return (
    <Card label="This week" className="flex-1 min-h-0 gap-1.5! overflow-hidden">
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
