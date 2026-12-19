"use client";

import { useState } from "react";
import { Card, CardHead, LockIcon, Ring, SampleTag } from "./parts";
import { SAMPLE } from "./sample";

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
  const [water, setWater] = useState(SAMPLE.water.logged);
  const [top, setTop] = useState(SAMPLE.top3.map((t) => t.done));
  const [supps, setSupps] = useState(SAMPLE.supplements.map((s) => s.taken));
  const [mood, setMood] = useState<number | null>(3);

  const state = {
    water,
    addWater: () => setWater((w) => Math.min(SAMPLE.water.target, w + 1)),
    subWater: () => setWater((w) => Math.max(0, w - 1)),
    top,
    toggleTop: (i: number) => setTop((t) => t.map((v, j) => (j === i ? !v : v))),
    supps,
    toggleSupp: (i: number) => setSupps((s) => s.map((v, j) => (j === i ? !v : v))),
    mood,
    setMood,
  };
  const done = [water >= SAMPLE.water.target, ...top, ...supps].filter(Boolean).length;
  const pct = done / (1 + top.length + supps.length);

  return (
    <>
      {/* Desktop and tablet: the four-column grid of the approved design. */}
      <div className="hidden sm:grid grid-cols-2 min-[1100px]:grid-cols-4 gap-3 items-start min-[1100px]:items-stretch">
        {/* Tablet pairs cards of similar height with `order`; desktop uses the design's own placement. */}
        <Hero {...p} pct={pct} className="col-span-2 order-1 min-[1100px]:order-none" />
        <div className="order-2 min-[1100px]:order-none min-w-0 grid">
          <TopThree {...state} />
        </div>
        <ClaudeColumn className="order-7 self-stretch min-[1100px]:order-none min-[1100px]:col-start-4 min-[1100px]:row-start-1 min-[1100px]:row-span-3" />
        <div className="order-4 min-[1100px]:order-none min-w-0 grid">
          <Plan />
        </div>
        <div className="order-5 min-[1100px]:order-none flex flex-col gap-3 min-w-0 self-stretch">
          <Experiment />
          <Water {...state} />
          <Supplements {...state} grow />
        </div>
        <div className="order-6 min-[1100px]:order-none flex flex-col gap-3 min-w-0 self-stretch">
          <Fuel />
          <CheckIn {...state} />
          <Gratitude />
          <Connection grow />
        </div>
        <div className="order-3 flex flex-col gap-3 min-w-0 min-[1100px]:contents">
          {SAMPLE.streaks.map((s) => (
            <Streak key={s.label} {...s} />
          ))}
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
        <div className="grid grid-cols-3 gap-3">
          {SAMPLE.streaks.map((s) => (
            <Streak key={s.label} {...s} compact />
          ))}
        </div>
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

function ClaudeColumn({ className = "" }: { className?: string }) {
  return (
    <aside aria-label="Claude" className={`card relative overflow-hidden flex flex-col min-h-[420px] border-accent-line! ${className}`}>
      <div aria-hidden="true" className="absolute -right-28 -top-40 w-[380px] h-[340px] rounded-full" style={{ background: "radial-gradient(closest-side, var(--hero-flare), transparent)" }} />
      <div className="relative px-[18px] pt-4 pb-3 flex items-center gap-2.5 border-b border-line">
        <span className="w-[30px] h-[30px] rounded-full bg-[linear-gradient(135deg,#ff8a4d,#e8402a)] shadow-[0_0_20px_var(--glow-sm)]" aria-hidden="true" />
        <div className="flex-1">
          <div className="text-[15px] font-bold flex items-center gap-2">
            Claude <SampleTag />
          </div>
          <div className="text-xs text-sub">Arrives in Milestone 4</div>
        </div>
      </div>
      <div className="relative flex-1 overflow-hidden px-4 py-3.5 flex flex-col justify-end gap-2.5">
        {SAMPLE.chat.map((m, i) => (
          <div
            key={i}
            className={`max-w-[90%] px-3 py-2.5 text-sm leading-snug ${
              m.from === "you" ? "self-end rounded-[16px_16px_4px_16px] bg-[#f0562c] text-[#1a0b06]" : "self-start rounded-[16px_16px_16px_4px] bg-bubble"
            }`}
          >
            {m.text}
          </div>
        ))}
      </div>
      <div className="relative px-4 pb-2.5 flex flex-wrap gap-1.5">
        {SAMPLE.quickReplies.map((q) => (
          <span key={q} className="min-h-8 px-3 inline-flex items-center rounded-full text-xs font-semibold border border-line text-sub">
            {q}
          </span>
        ))}
      </div>
      <div className="relative px-4 pb-4 flex gap-2">
        <label htmlFor="claude-msg" className="sr-only">
          Message Claude
        </label>
        <input id="claude-msg" disabled placeholder="Chat arrives in Milestone 4" className="field rounded-full! text-sm! flex-1 min-w-0 opacity-70" />
        <button type="button" disabled aria-label="Send" className="w-11 h-11 shrink-0 rounded-full bg-[linear-gradient(135deg,#ff8a4d,#e8502a)] text-[#1a0b06] opacity-60 flex items-center justify-center">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 19V5" />
            <path d="M5 12l7-7 7 7" />
          </svg>
        </button>
      </div>
    </aside>
  );
}

function ClaudeNote() {
  return (
    <Card tone="accent" label="Claude">
      <CardHead title="Claude" color="text-accent" />
      <p className="text-sm leading-relaxed">{SAMPLE.chat[SAMPLE.chat.length - 1].text}</p>
    </Card>
  );
}

function Plan() {
  return (
    <Card label="Today's plan" className="gap-1.5!">
      <CardHead title="Today's plan" right="Lock = feed" />
      {SAMPLE.plan.map((ev) => (
        <div key={ev.time + ev.title} className="flex gap-2.5 items-stretch min-h-[36px] flex-1">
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
      <div className="text-xs">Rate enjoyment 1–10 after each session. Day 7: keep, tweak or drop.</div>
    </Card>
  );
}

function Water({ water, addWater, subWater }: { water: number; addWater: () => void; subWater: () => void }) {
  const target = SAMPLE.water.target;
  return (
    <Card label="Water" className="flex-row! items-center gap-4!">
      <div className="w-[50px] h-[80px] rounded-xl border-2 border-track relative overflow-hidden shrink-0 shadow-[0_0_26px_-6px_var(--water)]">
        <div className="absolute inset-x-0 bottom-0 transition-[height] duration-300" style={{ height: `${(water / target) * 100}%`, background: "linear-gradient(180deg, var(--water), var(--water-2))" }} />
      </div>
      <div className="flex-1 min-w-0">
        <CardHead title="Water" color="text-water" />
        <div>
          <span className="num text-[38px] font-bold">{water}</span>
          <span className="num text-base text-sub"> /{target} glasses</span>
        </div>
      </div>
      <div className="flex flex-col gap-2">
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
    <Card label="Supplements" className={grow ? "flex-1" : ""}>
      <CardHead title="Supplements" right={<span className="num">{supps.filter(Boolean).length}/{supps.length}</span>} />
      <div className="grid grid-cols-2 gap-2">
        {SAMPLE.supplements.map((s, i) => (
          <button
            key={s.name}
            type="button"
            aria-pressed={supps[i]}
            onClick={() => toggleSupp(i)}
            className={`min-h-[38px] rounded-xl text-[13px] font-semibold border ${supps[i] ? "bg-accent-soft text-accent border-accent-line" : "border-line"}`}
          >
            {supps[i] ? "✓ " : ""}
            {s.name}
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

function Gratitude() {
  return (
    <Card tone="amber" label="Gratitude">
      <CardHead title="Grateful for · 1 of 3" color="text-amber" />
      <div className="text-sm">{SAMPLE.gratitude}</div>
      <label htmlFor="grateful" className="sr-only">
        Add something you are grateful for
      </label>
      <input id="grateful" disabled placeholder="Saving entries arrives in Sprint 1.4" className="field text-[13px]! min-h-10! opacity-70" />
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

function Streak({ n, label, meta, color, compact }: { n: number; label: string; meta: string; color: string; compact?: boolean }) {
  return (
    <section aria-label={`${label} streak`} className={`card rounded-[18px]! flex items-center ${compact ? "flex-col gap-1 p-3 text-center" : "gap-3.5 px-[18px] py-3"}`}>
      <span className="num font-bold leading-none text-[34px]" style={{ color, textShadow: `0 0 22px ${color}` }}>
        {n}
      </span>
      <div className="min-w-0">
        <div className="text-sm font-semibold">{label}</div>
        {!compact && <div className="text-xs text-sub">{meta} · sample</div>}
      </div>
    </section>
  );
}
