"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Card, CardHead } from "./parts";
import { useDay } from "./day-state";
import { addIdea, finishExperiment, startExperiment, updateExperiment, type Finish } from "@/app/(app)/experiment-actions";
import { canLog, dayNumber, IDEA_LIMIT, reviewDue, RUN_DAYS, sessionWeekdays, stats, type Running, type Session } from "@/lib/experiments";
import { WEEKDAY_SHORT } from "@/lib/day-data/types";
import { goalYear } from "@/lib/goals";

/**
 * The Workout experiment card (Sprint 3.4, Seth's pick B: the enjoyment chart). One 7-day
 * experiment at a time; each day's session rated 1–10; from day 7 the card turns into the review
 * (keep, tweak or drop) in place. With nothing running, it offers the next ideas from the bank.
 */
export function ExperimentCard() {
  const { data, sample } = useDay();
  if (data.loadFailed) return null;
  const e = data.experiment;
  if (!e) {
    return (
      <Card label="Workout experiment" className={FIT}>
        <CardHead title="Workout experiment" color="text-accent" sample={sample} />
        <p className="text-xs text-[var(--amber)]">Workout experiments need Ember&apos;s database update 0011.</p>
      </Card>
    );
  }
  if (!e.running) return <NextIdea />;
  return reviewDue(e.running, data.day) ? <Review r={e.running} /> : <RunningCard r={e.running} />;
}

/**
 * This week's workouts against the weekly target, and weeks in a row that met it. With no
 * experiment running, a workout can be logged here (a rated session counts on its own).
 */
function WorkoutLine({ log }: { log?: boolean }) {
  const { data, toggleHabit } = useDay();
  const w = data.workout;
  if (!w) return null;
  if (!w.habitId || !w.target) {
    return (
      <div className="text-xs text-sub">
        Workouts this week: {w.week}.{" "}
        <Link href="/settings#habits" className="underline underline-offset-2">
          Set a weekly target
        </Link>
      </div>
    );
  }
  const met = w.week >= w.target;
  return (
    <div className="flex items-center gap-2 min-h-9">
      <span className="text-xs text-sub flex-1 min-w-0">
        <b className={met ? "text-green" : "text-text"}>
          {w.week} of {w.target}
        </b>{" "}
        workouts this week{w.weeksInARow > 1 ? ` · ${w.weeksInARow} weeks in a row` : ""}
      </span>
      {log && (
        <button
          type="button"
          aria-pressed={w.logged}
          onClick={() => toggleHabit(w.habitId!)}
          className={`min-h-[34px] px-3 rounded-[9px] text-xs font-semibold border shrink-0 ${w.logged ? "bg-green text-[#06210f] border-transparent" : "border-line text-sub"}`}
        >
          {w.logged ? "✓ Worked out" : "Log a workout"}
        </button>
      )}
    </div>
  );
}

/** This week's workouts against the target, small, beside a running experiment's title. */
function WeekCount() {
  const { data } = useDay();
  const w = data.workout;
  if (!w?.target) return null;
  return (
    <span className="ml-auto text-xs text-sub shrink-0" title="Workouts this week">
      <b className={w.week >= w.target ? "text-green" : "text-text"}>
        {w.week}/{w.target}
      </b>{" "}
      this week
    </span>
  );
}

/** On the desktop grid the card can shrink and scroll inside itself when it opens up, so Today still fits. */
const FIT = "min-h-0 overflow-y-auto [&>*]:shrink-0";

/** The bars: one per day of the run, as high as that day's rating, with the average as a dashed line. */
function Bars({ r, today, height = 64 }: { r: Running; today: string; height?: number }) {
  const s = stats(r.sessions);
  const todayIndex = dayNumber(r.startDay, today) - 1;
  const unit = (height - 4) / 10;
  return (
    <div className="relative flex gap-1.5" role="img" aria-label={`Enjoyment by day: ${r.sessions.map((x, i) => `day ${i + 1} ${x ? x.enjoyment : "none"}`).join(", ")}`}>
      {r.sessions.map((x, i) => (
        <div key={i} className="flex-1 flex flex-col items-center gap-0.5 min-w-0">
          <span className="num text-[11px] text-sub h-3.5 leading-none">{x?.enjoyment ?? ""}</span>
          <div className="w-full flex items-end" style={{ height }}>
            <div
              className="w-full rounded-t-[6px] rounded-b-[3px] transition-[height] duration-500"
              style={{
                height: x ? Math.max(6, x.enjoyment * unit) : 6,
                background: x ? "var(--accent)" : i === todayIndex ? "var(--accent-line)" : "var(--track)",
                opacity: x ? 0.88 : 1,
              }}
            />
          </div>
          <span className={`text-[10.5px] leading-none ${i === todayIndex ? "text-accent font-bold" : "text-sub"}`}>{i + 1}</span>
        </div>
      ))}
      {s.average !== null && (
        <div aria-hidden="true" className="absolute left-0 right-0 border-t border-dashed border-accent-line pointer-events-none" style={{ bottom: 14 + s.average * unit }} />
      )}
    </div>
  );
}

function RunningCard({ r }: { r: Running }) {
  const { data, sample } = useDay();
  const [open, setOpen] = useState<"log" | "plan" | null>(null);
  const n = dayNumber(r.startDay, data.day);
  const s = stats(r.sessions);
  const todays = canLog(r, data.day) ? r.sessions[n - 1] : null;
  return (
    <Card label="Workout experiment" className={FIT}>
      <CardHead title="Workout experiment" color="text-accent" sample={sample} right={<span className="font-semibold">Day {n} of {RUN_DAYS}</span>} />
      <div className="flex items-baseline gap-2 min-w-0">
        <span className="text-[17px] font-bold leading-tight truncate">{r.title}</span>
        {s.average !== null && <span className="text-xs text-sub shrink-0">avg {s.average}</span>}
        <WeekCount />
      </div>
      {r.why && open === null && <div className="text-xs text-sub truncate -mt-1.5 [@media(max-height:760px)]:hidden">Why I want this: {r.why}</div>}
      <Bars r={r} today={data.day} height={52} />
      {open === null && (
        <div className="flex gap-2">
          <button type="button" className="btn-accent min-h-9! px-3.5! text-[13px]!" onClick={() => setOpen("log")}>
            {todays ? `Today: ${todays.enjoyment} · change` : "Log session"}
          </button>
          <button type="button" className="btn-quiet min-h-9! text-[13px]!" onClick={() => setOpen("plan")}>
            Change plan
          </button>
        </div>
      )}
      {open === "log" && <LogSession r={r} current={todays} onDone={() => setOpen(null)} />}
      {open === "plan" && <ChangePlan r={r} onDone={() => setOpen(null)} />}
    </Card>
  );
}

/** Rating today's session, in place: 1 to 10 and an optional note. */
function LogSession({ r, current, onDone }: { r: Running; current: Session | null; onDone: () => void }) {
  const { rateSession } = useDay();
  const [value, setValue] = useState<number | null>(current?.enjoyment ?? null);
  const [note, setNote] = useState(current?.note ?? "");
  return (
    <div className="rounded-2xl border border-accent-line bg-inset p-3 flex flex-col gap-2">
      <span className="text-xs text-sub">How much did you enjoy it?</span>
      <div className="grid grid-cols-10 gap-1" role="radiogroup" aria-label="Enjoyment, 1 to 10">
        {Array.from({ length: 10 }, (_, i) => i + 1).map((v) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={value === v}
            onClick={() => setValue(v)}
            className={`num min-h-9 rounded-lg text-[13px] font-bold border ${value === v ? "bg-accent text-[#1a0b06] border-transparent" : "border-line"}`}
          >
            {v}
          </button>
        ))}
      </div>
      <input value={note} maxLength={200} placeholder="Note (optional)" onChange={(e) => setNote(e.target.value)} className="field text-sm!" aria-label="Note" />
      <div className="flex gap-2 items-center">
        {current && (
          <button
            type="button"
            className="btn-quiet min-h-9! text-[13px]! mr-auto"
            onClick={() => {
              rateSession(r.id, null, "");
              onDone();
            }}
          >
            Clear today
          </button>
        )}
        <button type="button" className="btn-quiet min-h-9! text-[13px]! ml-auto" onClick={onDone}>
          Cancel
        </button>
        <button
          type="button"
          disabled={value === null}
          className="btn-accent min-h-9! px-4! text-[13px]!"
          onClick={() => {
            if (value === null) return;
            rateSession(r.id, value, note);
            onDone();
          }}
        >
          Save
        </button>
      </div>
    </div>
  );
}

/** Changing the running experiment's name, want or plan, in place; or stopping it early. */
function ChangePlan({ r, onDone }: { r: Running; onDone: () => void }) {
  const { save } = useDay();
  const [title, setTitle] = useState(r.title);
  const [why, setWhy] = useState(r.why);
  const [plan, setPlan] = useState(r.plan);
  const [stop, setStop] = useState(false);
  const [lesson, setLesson] = useState("");
  const [busy, setBusy] = useState(false);
  const go = async (fn: () => Promise<{ ok: boolean; error?: string }>) => {
    setBusy(true);
    const ok = await save(fn);
    setBusy(false);
    if (ok) onDone();
  };
  if (stop) {
    return (
      <div className="rounded-2xl border border-accent-line bg-inset p-3 flex flex-col gap-2">
        <span className="text-sm">Stop this experiment early? It&apos;s kept with what you learned, as dropped.</span>
        <Text label="What I learned" value={lesson} max={200} onChange={setLesson} autoFocus />
        <div className="flex gap-2 justify-end">
          <button type="button" className="btn-quiet min-h-9! text-[13px]!" onClick={() => setStop(false)}>
            Keep going
          </button>
          <button type="button" disabled={busy || !lesson.trim()} className="btn-accent min-h-9! px-4! text-[13px]!" onClick={() => go(() => finishExperiment(r.id, { outcome: "drop", lesson }))}>
            Stop it
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className="rounded-2xl border border-accent-line bg-inset p-3 flex flex-col gap-2">
      <Text label="Experiment" value={title} max={80} onChange={setTitle} />
      <Text label="Why I want this" value={why} max={200} onChange={setWhy} />
      <Text label="Plan" value={plan} max={300} onChange={setPlan} />
      <div className="flex gap-2 items-center">
        <button type="button" className="btn-quiet min-h-9! text-[13px]! text-danger! mr-auto" onClick={() => setStop(true)}>
          Stop early
        </button>
        <button type="button" className="btn-quiet min-h-9! text-[13px]!" onClick={onDone}>
          Cancel
        </button>
        <button type="button" disabled={busy || !title.trim()} className="btn-accent min-h-9! px-4! text-[13px]!" onClick={() => go(() => updateExperiment(r.id, { title, why, plan }))}>
          Save
        </button>
      </div>
    </div>
  );
}

/** Day 7 on: the review, in place. Keep makes a habit, tweak starts a new run, drop keeps the lesson. */
function Review({ r }: { r: Running }) {
  const { data, save, sample } = useDay();
  const [choice, setChoice] = useState<Finish["outcome"] | null>(null);
  const [logging, setLogging] = useState(false);
  const [lesson, setLesson] = useState("");
  const [change, setChange] = useState("");
  const [name, setName] = useState(r.title.slice(0, 40));
  const [days, setDays] = useState(() => sessionWeekdays(r.startDay, r.sessions));
  const [busy, setBusy] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  // The card scrolls inside itself on desktop: bring the chosen outcome's fields into view.
  useEffect(() => {
    if (choice) panel.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [choice]);
  const s = stats(r.sessions);
  const todays = canLog(r, data.day) ? r.sessions[dayNumber(r.startDay, data.day) - 1] : null;
  const ready = Boolean(lesson.trim()) && (choice === "keep" ? days > 0 && Boolean(name.trim()) : choice === "tweak" ? Boolean(change.trim()) : choice === "drop");
  const finish = async () => {
    if (!choice) return;
    const f: Finish = choice === "keep" ? { outcome: "keep", lesson, days, name } : choice === "tweak" ? { outcome: "tweak", lesson, change } : { outcome: "drop", lesson };
    setBusy(true);
    await save(() => finishExperiment(r.id, f));
    setBusy(false);
  };
  return (
    <Card label="Workout experiment review" tone="accent" className={FIT}>
      <CardHead title="Day 7 review" color="text-accent" sample={sample} right={<span className="font-semibold truncate max-w-[160px] inline-block align-bottom">{r.title}</span>} />
      <Bars r={r} today={data.day} height={48} />
      <div className="text-[13px]">
        {s.count} {s.count === 1 ? "session" : "sessions"}
        {s.average !== null && ` · average ${s.average} · best ${s.best}`}
      </div>
      {s.notes.length > 0 && <div className="text-xs text-sub line-clamp-2">Your notes: {s.notes.map((n) => `“${n}”`).join(", ")}</div>}
      {canLog(r, data.day) && !logging && (
        <button type="button" className="btn-quiet min-h-9! text-[13px]! self-start" onClick={() => setLogging(true)}>
          {todays ? `Today: ${todays.enjoyment} · change` : "Log today's session first"}
        </button>
      )}
      {logging && <LogSession r={r} current={todays} onDone={() => setLogging(false)} />}
      <div className="flex gap-2" role="radiogroup" aria-label="Keep, tweak or drop">
        {(
          [
            ["keep", "Keep", "make it a habit"],
            ["tweak", "Tweak", "one change"],
            ["drop", "Drop", "keep the lesson"],
          ] as const
        ).map(([k, label, hint]) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={choice === k}
            onClick={() => setChoice(k)}
            className={`flex-1 min-h-11 rounded-xl flex flex-col items-center justify-center border text-[13px] font-bold ${choice === k ? "bg-accent text-[#1a0b06] border-transparent" : "border-line"}`}
          >
            {label}
            <span className="text-[10px] font-medium opacity-75">{hint}</span>
          </button>
        ))}
      </div>
      {choice && (
        <div ref={panel} className="rounded-2xl border border-accent-line bg-inset p-3 flex flex-col gap-2">
          {choice === "keep" && (
            <>
              <Text label="Habit name" value={name} max={40} onChange={setName} />
              <span className="text-xs text-sub">On these days</span>
              <div className="flex gap-1">
                {WEEKDAY_SHORT.map((d, i) => {
                  const on = Boolean(days & (1 << i));
                  return (
                    <button key={d} type="button" aria-pressed={on} onClick={() => setDays(on ? days & ~(1 << i) : days | (1 << i))} className={`flex-1 min-h-9 rounded-lg text-[11px] font-semibold border ${on ? "bg-accent-soft text-accent border-accent-line" : "border-line"}`}>
                      {d}
                    </button>
                  );
                })}
              </div>
            </>
          )}
          {choice === "tweak" && <Text label="The one change for the next 7 days" value={change} max={120} onChange={setChange} autoFocus />}
          <Text label="What I learned" value={lesson} max={200} onChange={setLesson} />
          <button type="button" disabled={busy || !ready} className="btn-accent min-h-10! text-[13px]!" onClick={finish}>
            {choice === "keep" ? "Keep it as a habit" : choice === "tweak" ? "Start the tweaked run today" : "Drop it, keep the lesson"}
          </button>
        </div>
      )}
    </Card>
  );
}

/** Nothing running: the next ideas from the bank, each ready to start; or add one. */
function NextIdea() {
  const { data, save, sample } = useDay();
  const ideas = data.experiment?.ideas ?? [];
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const start = async (id: string) => {
    setBusy(true);
    await save(() => startExperiment(id));
    setBusy(false);
  };
  return (
    <Card label="Workout experiment" className={FIT}>
      <CardHead title="Workout experiment" color="text-accent" sample={sample} right={ideas.length ? `${ideas.length} of ${IDEA_LIMIT} ideas` : undefined} />
      <p className="text-[13px] text-sub -mt-1">
        {ideas.length ? "Pick the next 7 days to try. Judge it by how much you enjoy it." : "Add a workout idea to try for 7 days, judged by how much you enjoy it."}
      </p>
      <WorkoutLine log />
      {!adding && (
        <div className="flex flex-col gap-1.5 min-h-0 overflow-y-auto">
          {ideas.slice(0, 3).map((i) => (
            <div key={i.id} className="flex items-center gap-2 min-h-10">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold truncate">{i.title}</div>
                {i.why && <div className="text-xs text-sub truncate">{i.why}</div>}
              </div>
              <button type="button" disabled={busy} className="btn-accent min-h-9! px-3! text-[13px]!" onClick={() => start(i.id)}>
                Start
              </button>
            </div>
          ))}
        </div>
      )}
      {adding ? (
        <NewIdea onDone={() => setAdding(false)} canBank={ideas.length < IDEA_LIMIT} />
      ) : (
        <div className="flex items-center gap-3">
          <button type="button" className="btn-quiet min-h-9! text-[13px]!" onClick={() => setAdding(true)}>
            + Add an idea
          </button>
          {ideas.length > 3 && (
            <Link href="/year" className="text-xs text-sub underline underline-offset-2">
              All ideas on {goalYear(data.day)}
            </Link>
          )}
        </div>
      )}
    </Card>
  );
}

/** A new idea, in place: save it to the bank or start it now. */
export function NewIdea({ onDone, canBank, startable = true }: { onDone: () => void; canBank: boolean; startable?: boolean }) {
  const { save } = useDay();
  const [title, setTitle] = useState("");
  const [why, setWhy] = useState("");
  const [plan, setPlan] = useState("");
  const [busy, setBusy] = useState(false);
  const go = async (start: boolean) => {
    setBusy(true);
    const ok = await save(() => addIdea({ title, why, plan }, start));
    setBusy(false);
    if (ok) onDone();
  };
  return (
    <div className="rounded-2xl border border-accent-line bg-inset p-3 flex flex-col gap-2">
      <Text label="Idea" value={title} max={80} placeholder="Morning rides" onChange={setTitle} autoFocus />
      <Text label="Why I want this" value={why} max={200} placeholder="feel strong for the ski trip" onChange={setWhy} />
      <Text label="Rough plan" value={plan} max={300} placeholder="20 minutes, bike ready the night before" onChange={setPlan} />
      <div className="flex gap-2 justify-end flex-wrap">
        <button type="button" className="btn-quiet min-h-9! text-[13px]!" onClick={onDone}>
          Cancel
        </button>
        {canBank && (
          <button type="button" disabled={busy || !title.trim()} className="btn-quiet min-h-9! text-[13px]!" onClick={() => go(false)}>
            Add to ideas
          </button>
        )}
        {startable && (
          <button type="button" disabled={busy || !title.trim()} className="btn-accent min-h-9! px-4! text-[13px]!" onClick={() => go(true)}>
            Start today
          </button>
        )}
      </div>
    </div>
  );
}

export function Text({ label, value, max, placeholder, onChange, autoFocus }: { label: string; value: string; max: number; placeholder?: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  return (
    <label className="flex flex-col gap-1 text-xs text-sub">
      {label}
      <input autoFocus={autoFocus} value={value} maxLength={max} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className="field text-sm!" />
    </label>
  );
}
