"use client";

import { useDay } from "@/components/today/day-state";
import { SampleTag } from "@/components/today/parts";
import { GoalList, habitOptions } from "@/components/goals/goals";
import { useState } from "react";
import { NewIdea, Text } from "@/components/today/experiment-card";
import { removeIdea, startExperiment, updateExperiment } from "@/app/(app)/experiment-actions";
import { dayNumber, IDEA_LIMIT, OUTCOME_LABEL, RUN_DAYS, stats, type Idea, type PastExperiment } from "@/lib/experiments";

/**
 * The 2027 screen, Seth's pick A (one dashboard): the year's goals (3.3), the idea bank and past
 * workout experiments (3.4); the habit heat maps and records (3.5) show as a labelled sample.
 */
export function YearView({ today, year, history = [] }: { today: string; year: number; history?: PastExperiment[] }) {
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
        </section>
        <section className="card p-4 flex flex-col gap-3 opacity-90" aria-label="Habits through the year">
          <h2 className="label text-sub flex items-center gap-2">
            Habits through the year <SampleTag />
          </h2>
          <HeatSample />
          <p className="text-xs text-sub">A year of days for each habit, streak records and saved weekly reviews arrive in Sprint 3.5.</p>
        </section>
        <Experiments history={history} today={today} />
      </div>
    </main>
  );
}

/** A faint sample of the year heat map (no real data). */
function HeatSample() {
  return (
    <div className="flex gap-[3px] overflow-hidden" aria-hidden="true">
      {Array.from({ length: 52 }, (_, w) => (
        <span key={w} className="flex flex-col gap-[3px]">
          {Array.from({ length: 7 }, (_, d) => {
            const v = (w * 7 + d) % 5;
            return <span key={d} className="block w-2 h-2 rounded-[2px]" style={{ background: w < 26 && v ? "var(--water)" : "var(--track)", opacity: w < 26 ? 0.25 + v * 0.18 : 0.4 }} />;
          })}
        </span>
      ))}
    </div>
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
