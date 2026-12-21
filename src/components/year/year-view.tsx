"use client";

import { useDay } from "@/components/today/day-state";
import { SampleTag } from "@/components/today/parts";
import { GoalList, habitOptions } from "@/components/goals/goals";
import { useState } from "react";
import Link from "next/link";
import type { YearData } from "@/lib/day-data/load";
import { weekColor, weekLabel as rowLabel, type WeekKey } from "@/lib/day-data/types";
import { cellsFor, keysIn, records, weeksOf } from "@/lib/year";
import { SavedReview } from "@/components/reviews/review-card";
import { weekLabel as reviewWeekLabel, type Review } from "@/lib/reviews";
import { NewIdea, Text } from "@/components/today/experiment-card";
import { removeIdea, startExperiment, updateExperiment } from "@/app/(app)/experiment-actions";
import { dayNumber, IDEA_LIMIT, OUTCOME_LABEL, RUN_DAYS, stats, type Idea, type PastExperiment } from "@/lib/experiments";

/**
 * The 2027 screen, Seth's pick A (one dashboard): the year's goals and saved weekly reviews, what's
 * running now, each habit's year of days with records, the idea bank and past workout experiments.
 */
export function YearView({ today, year, history = [], yearData }: { today: string; year: number; history?: PastExperiment[]; yearData?: YearData | null }) {
  const { data, save } = useDay();
  const goals = (data.goals ?? []).filter((g) => g.period === "year");
  const before = today < `${year}-01-01`;
  return (
    <main className="flex flex-col gap-3 pb-6">
      <header className="flex items-baseline gap-3 flex-wrap">
        <h1 className="num text-[28px] sm:text-[32px] font-bold leading-none">
          {year} <span className="text-accent text-xl">{before ? "ahead" : "so far"}</span>
        </h1>
        <span className="text-sm text-sub">{before ? `Set the year's goals now; they start on January 1.` : "Goals, habits, experiments and reviews on one screen."}</span>
      </header>
      <div className="grid gap-3 min-[1100px]:grid-cols-[340px_1fr_300px] items-start">
        <section className="card p-4 flex flex-col gap-3" aria-label={`${year} goals`}>
          <h2 className="label text-accent">{year} goals</h2>
          <GoalList goals={goals} habits={habitOptions(data)} save={save} today={today} period="year" empty={`What do you want from ${year}? Add a goal and the reason you want it.`} />
          <SavedReviews reviews={yearData?.reviews ?? []} areas={data.reviews?.areas ?? []} />
        </section>
        <div className="flex flex-col gap-3 min-w-0">
          <NowStrip today={today} />
          <HabitYear data={yearData ?? null} started={!before} year={year} />
        </div>
        <Experiments history={history} today={today} />
      </div>
    </main>
  );
}

const shortDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/** The idea bank (up to 15, edited in place) and finished experiments with their ratings. */
function Experiments({ history, today }: { history: PastExperiment[]; today: string }) {
  const { data, sample } = useDay();
  const e = data.experiment;
  const [adding, setAdding] = useState(false);
  if (!e) {
    return (
      <section className="card p-4 flex flex-col gap-2" aria-label="Idea bank and experiments">
        <h2 className="label text-accent">Idea bank</h2>
        <p className="text-xs text-[var(--amber)]">Workout experiments need Ember&apos;s database update 0011.</p>
      </section>
    );
  }
  const running = e.running;
  return (
    <section className="card p-4 flex flex-col gap-2.5" aria-label="Idea bank and experiments">
      <h2 className="label text-accent flex items-center gap-2">
        Idea bank {sample && <SampleTag />}
        <span className="ml-auto text-xs text-sub normal-case tracking-normal font-normal">
          {e.ideas.length} of {IDEA_LIMIT}
        </span>
      </h2>
      {running && (
        <div className="text-xs text-sub">
          Running: <span className="text-text font-semibold">{running.title}</span>, day {Math.min(dayNumber(running.startDay, today), RUN_DAYS)} of {RUN_DAYS}
        </div>
      )}
      {e.ideas.length === 0 && !adding && <p className="text-xs text-sub">Workout ideas to try for 7 days each. Add the ones you want to enjoy, not the ones you should.</p>}
      <div className="flex flex-col gap-1">
        {e.ideas.map((i) => (
          <IdeaRow key={i.id} idea={i} canStart={!running} />
        ))}
      </div>
      {adding ? (
        <NewIdea onDone={() => setAdding(false)} canBank={e.ideas.length < IDEA_LIMIT} startable={!running} />
      ) : (
        e.ideas.length < IDEA_LIMIT && (
          <button type="button" className="btn-quiet min-h-9! text-[13px]! self-start" onClick={() => setAdding(true)}>
            + Add an idea
          </button>
        )
      )}
      <h2 className="label text-sub pt-2 border-t border-line">Experiments</h2>
      {history.length === 0 ? (
        <p className="text-xs text-sub">Finished experiments show here with their ratings and what you learned.</p>
      ) : (
        <div className="flex flex-col gap-3">
          {history.map((x) => (
            <PastRow key={x.id} x={x} />
          ))}
        </div>
      )}
    </section>
  );
}

function IdeaRow({ idea, canStart }: { idea: Idea; canStart: boolean }) {
  const { save } = useDay();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(idea.title);
  const [why, setWhy] = useState(idea.why);
  const [plan, setPlan] = useState(idea.plan);
  const [busy, setBusy] = useState(false);
  const go = async (fn: () => Promise<{ ok: boolean; error?: string }>) => {
    setBusy(true);
    const ok = await save(fn);
    setBusy(false);
    if (ok) setOpen(false);
  };
  return (
    <div className="flex flex-col gap-1.5">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex items-center gap-2 min-h-9 text-left">
        <span className="w-1.5 h-1.5 rounded-full bg-accent shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm truncate">{idea.title}</span>
          {idea.why && !open && <span className="block text-xs text-sub truncate">{idea.why}</span>}
        </span>
      </button>
      {open && (
        <div className="rounded-2xl border border-accent-line bg-inset p-3 flex flex-col gap-2">
          <Text label="Idea" value={title} max={80} onChange={setTitle} />
          <Text label="Why I want this" value={why} max={200} onChange={setWhy} />
          <Text label="Rough plan" value={plan} max={300} onChange={setPlan} />
          <div className="flex gap-2 items-center flex-wrap">
            <button type="button" disabled={busy} className="btn-quiet min-h-9! text-[13px]! text-danger! mr-auto" onClick={() => go(() => removeIdea(idea.id))}>
              Remove
            </button>
            <button type="button" disabled={busy || !title.trim()} className="btn-quiet min-h-9! text-[13px]!" onClick={() => go(() => updateExperiment(idea.id, { title, why, plan }))}>
              Save
            </button>
            {canStart && (
              <button type="button" disabled={busy} className="btn-accent min-h-9! px-3.5! text-[13px]!" onClick={() => go(() => startExperiment(idea.id))}>
                Start today
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function PastRow({ x }: { x: PastExperiment }) {
  const s = stats(x.sessions);
  const tone = x.status === "kept" ? "text-green border-green/40" : x.status === "tweaked" ? "text-accent border-accent-line" : "text-sub border-line";
  return (
    <article className="flex flex-col gap-1">
      <div className="flex items-baseline gap-2 min-w-0">
        <span className="text-sm font-semibold truncate">{x.title}</span>
        <span className={`text-[10px] font-semibold uppercase tracking-wider px-1.5 py-px rounded-full border ${tone}`}>{OUTCOME_LABEL[x.status]}</span>
        <span className="ml-auto text-xs text-sub shrink-0">
          {shortDate(x.startDay)}–{shortDate(x.endDay)}
        </span>
      </div>
      <div className="flex items-end gap-1 h-6" role="img" aria-label={`Ratings: ${x.sessions.map((v) => v?.enjoyment ?? "none").join(", ")}`}>
        {x.sessions.map((v, i) => (
          <span key={i} className="flex-1 rounded-sm" style={{ height: v ? Math.max(3, v.enjoyment * 2.3) : 3, background: v ? "var(--accent)" : "var(--track)", opacity: v ? 0.85 : 1 }} />
        ))}
      </div>
      <div className="text-xs text-sub">
        {s.count} {s.count === 1 ? "session" : "sessions"}
        {s.average !== null && ` · average ${s.average} · best ${s.best}`}
        {x.tweakOf && ` · a tweak of ${x.tweakOf}`}
      </div>
      {x.status === "tweaked" && x.change && <div className="text-xs">Next run&apos;s change: {x.change}</div>}
      {x.lesson && <div className="text-xs">Learned: {x.lesson}</div>}
    </article>
  );
}

/** What's running now: the workout experiment, with a way to Today. */
function NowStrip({ today }: { today: string }) {
  const { data } = useDay();
  const r = data.experiment?.running;
  if (!r) return null;
  const s = stats(r.sessions);
  return (
    <section className="card px-4 py-3 flex items-center gap-3 flex-wrap" aria-label="Now">
      <span className="label text-accent">Now</span>
      <span className="text-sm font-semibold min-w-0 truncate">
        {r.title}, day {Math.min(dayNumber(r.startDay, today), RUN_DAYS)} of {RUN_DAYS}
      </span>
      {s.average !== null && <span className="text-xs text-sub">avg {s.average} so far</span>}
      <Link href="/" className="btn-quiet min-h-9! text-[13px]! ml-auto">
        Open on Today
      </Link>
    </section>
  );
}

const nameOf = (key: string, names: Record<string, string>) => (key.startsWith("h:") ? (names[key] ?? "Habit") : key === "meals" ? "Meals" : key === "workout" ? "Workouts" : rowLabel({ key: key as WeekKey }));
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Each habit's year as a map of days (pick a habit), and the longest runs. */
function HabitYear({ data, started, year }: { data: YearData | null; started: boolean; year: number }) {
  const { sample } = useDay();
  const keys = data ? keysIn(data.summaries) : [];
  const [pick, setPick] = useState<string | null>(null);
  const key = pick && keys.includes(pick) ? pick : (keys[0] ?? null);
  const weeks = data ? weeksOf(data.from, data.to) : [];
  const cells = key && data ? cellsFor(key, data.summaries) : new Map();
  const recs = data ? records(data.summaries) : [];
  const color = key ? weekColor(key as WeekKey) : "var(--accent)";
  return (
    <section className="card p-4 flex flex-col gap-3 min-w-0" aria-label="Habits through the year">
      <h2 className="label text-sub flex items-center gap-2">
        {started ? `Habits through ${year}` : "Habits, the last 12 months"} {sample && <SampleTag />}
      </h2>
      {!data || keys.length === 0 ? (
        <p className="text-xs text-sub">Each habit&apos;s days fill in here as days close: a square per day, brighter when met.</p>
      ) : (
        <>
          <div className="flex gap-1.5 flex-wrap" role="group" aria-label="Habit">
            {keys.map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={k === key}
                onClick={() => setPick(k)}
                className={`min-h-8 px-3 rounded-full text-xs font-semibold border ${k === key ? "bg-accent-soft text-accent border-accent-line" : "border-line text-sub"}`}
              >
                {nameOf(k, data.names)}
              </button>
            ))}
          </div>
          <div className="overflow-x-auto">
            <div className="flex gap-[2px] w-max" role="img" aria-label={`${key ? nameOf(key, data.names) : ""}: one square per day, brighter when met`}>
              {weeks.map((w, i) => {
                const first = w.find((d) => d && d.endsWith("-01"));
                return (
                  <div key={i} className="flex flex-col gap-[2px]">
                    <span className="h-3 w-[9px] overflow-visible text-[9.5px] leading-3 text-sub whitespace-nowrap">{first ? MONTHS[Number(first.slice(5, 7)) - 1] : ""}</span>
                    {w.map((d, j) => {
                      const c = d ? cells.get(d) : null;
                      return (
                        <span
                          key={j}
                          title={d ?? undefined}
                          className="block w-[9px] h-[9px] rounded-[2px]"
                          style={!d ? { opacity: 0 } : c === "met" ? { background: color } : c === "part" ? { background: color, opacity: 0.4 } : { background: "var(--track)", opacity: c === "missed" ? 1 : 0.45 }}
                        />
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
          {recs.length > 0 && (
            <div className="grid grid-cols-2 min-[700px]:grid-cols-4 gap-2">
              {recs.map((r) => (
                <div key={r.key} className="rounded-xl border border-line bg-inset px-3 py-2 flex flex-col">
                  <span className="num text-xl font-bold" style={{ color: weekColor(r.key as WeekKey) }}>
                    {r.days}
                  </span>
                  <span className="text-[11px] text-sub truncate">{nameOf(r.key, data.names)} · best run</span>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}

/** Saved weekly reviews, newest first; tap one to read it. */
function SavedReviews({ reviews, areas }: { reviews: Review[]; areas: string[] }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-1 pt-3 border-t border-line">
      <h2 className="label text-sub flex items-center">
        Weekly reviews <span className="ml-auto text-xs normal-case tracking-normal font-normal">{reviews.length} saved</span>
      </h2>
      {reviews.length === 0 && <p className="text-xs text-sub">Each Sunday&apos;s review is kept here.</p>}
      {reviews.map((r) => {
        const avg = Object.values(r.ratings).filter((v) => typeof v === "number");
        return (
          <div key={r.weekStart} className="flex flex-col gap-1">
            <button type="button" aria-expanded={open === r.weekStart} onClick={() => setOpen(open === r.weekStart ? null : r.weekStart)} className="flex items-center justify-between min-h-9 text-left text-[13px]">
              <span>Week of {reviewWeekLabel(r.weekStart)}</span>
              {avg.length > 0 && <span className="text-xs text-sub">avg {Math.round((avg.reduce((a, b) => a + b, 0) / avg.length) * 10) / 10}</span>}
            </button>
            {open === r.weekStart && <SavedReview r={r} areas={areas} />}
          </div>
        );
      })}
    </div>
  );
}
