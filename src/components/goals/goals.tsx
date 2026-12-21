"use client";

import { useState } from "react";
import { addGoal, removeGoal, setGoalDone, updateGoal, type GoalInput } from "@/app/(app)/goal-actions";
import type { DayData, WeekKey } from "@/lib/day-data/types";
import { goalLine, periodLabel, sortGoals, suggestHabit, type Goal, type GoalPeriod } from "@/lib/goals";
import { weekColor, weekLabel } from "@/lib/day-data/types";

/**
 * Goals (Sprint 3.3, Seth's pick A): a goals card on Week and the 2027 screen, each goal with its
 * want and a progress bar, edited in place. Optionally (a setting, on by default) a habit's goal
 * also shows as a strip inside that habit's card on Today (option C).
 */

type Save = (fn: () => Promise<{ ok: boolean; error?: string; day?: DayData }>) => Promise<boolean>;
export type HabitOption = { key: WeekKey; name: string; unit?: string | null };

/** The habits a goal can be measured by, from what the day knows. */
export function habitOptions(d: DayData): HabitOption[] {
  const out: HabitOption[] = [];
  if (d.water) out.push({ key: "water", name: d.water.name, unit: "glasses" });
  if (d.supplements.length) out.push({ key: "supplements", name: "Supplements" });
  out.push({ key: "gratitude", name: "Gratitude", unit: "entries" }, { key: "checkin", name: "Check-in" }, { key: "top3", name: "Top 3" });
  if (!d.needsUpdate) out.push({ key: "meals", name: "Meals", unit: "meals out" });
  if (d.workout) out.push({ key: "workout", name: "Workout", unit: "workouts" });
  const seen = new Set(out.map((o) => o.key));
  for (const h of d.habits) {
    const key = `h:${h.habitId}` as WeekKey;
    if (seen.has(key)) continue;
    out.push({ key, name: h.name, unit: h.unit });
    seen.add(key);
  }
  for (const r of d.week) {
    if (!r.key.startsWith("h:") || seen.has(r.key)) continue;
    out.push({ key: r.key, name: weekLabel(r) });
    seen.add(r.key);
  }
  if (d.mealPrep && !seen.has(`h:${d.mealPrep.habitId}`)) out.push({ key: `h:${d.mealPrep.habitId}`, name: "Meal prep" });
  return out;
}

const unitOf = (g: Goal, habits: HabitOption[]) => (g.measure === "total" ? habits.find((h) => h.key === g.habitKey)?.unit : null);

/** One goal: name, want, progress. Tap to change it in place. */
export function GoalRow({ g, habits, save, today, editable = true, compact }: { g: Goal; habits: HabitOption[]; save: Save; today: string; editable?: boolean; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const color = g.habitKey ? weekColor(g.habitKey) : "var(--accent)";
  const bar = g.over ? "var(--amber)" : g.done ? "var(--green)" : color;
  const canEdit = editable && !g.closed;
  return (
    <div className="flex flex-col gap-1.5">
      <button type="button" disabled={!canEdit} aria-expanded={open} onClick={() => setOpen(!open)} className="flex flex-col gap-1 text-left disabled:cursor-default">
        <span className="flex items-baseline justify-between gap-2 w-full">
          <span className={`font-semibold min-w-0 truncate ${compact ? "text-[13px]" : "text-sm"}`}>
            {g.measure === "yesno" && g.done ? "✓ " : ""}
            {g.title}
          </span>
          <span className={`text-xs shrink-0 ${g.over ? "text-[var(--amber)]" : "text-sub"}`}>{goalLine(g, unitOf(g, habits))}</span>
        </span>
        {g.why && <span className="text-xs text-sub truncate w-full">Why: {g.why}</span>}
        <span className="h-1.5 rounded bg-track w-full" aria-hidden="true">
          <span className="block h-1.5 rounded transition-[width] duration-500" style={{ width: `${Math.round(g.pct * 100)}%`, background: bar }} />
        </span>
      </button>
      {open && canEdit && <GoalEditor g={g} habits={habits} save={save} today={today} onDone={() => setOpen(false)} />}
    </div>
  );
}

/** Changing a goal, in place: name, want, the number; yes/no goals get a tick. How it's measured stays. */
function GoalEditor({ g, habits, save, today, onDone }: { g: Goal; habits: HabitOption[]; save: Save; today: string; onDone: () => void }) {
  const [title, setTitle] = useState(g.title);
  const [why, setWhy] = useState(g.why);
  const [target, setTarget] = useState(g.target);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const habit = habits.find((h) => h.key === g.habitKey);
  const go = async (fn: () => Promise<{ ok: boolean; error?: string; day?: DayData }>) => {
    setBusy(true);
    const ok = await save(fn);
    setBusy(false);
    if (ok) onDone();
  };
  return (
    <div className="rounded-2xl border border-accent-line bg-inset p-3 flex flex-col gap-2.5">
      <Field label="Goal" value={title} max={80} onChange={setTitle} />
      <Field label="Why I want it" value={why} max={200} onChange={setWhy} />
      {g.measure === "yesno" ? (
        <button
          type="button"
          aria-pressed={g.done}
          onClick={() => go(() => setGoalDone(g.id, !g.done))}
          className={`min-h-10 rounded-xl border text-sm font-semibold ${g.done ? "bg-green text-[#06210f] border-transparent" : "border-line"}`}
        >
          {g.done ? "Done ✓ (tap to undo)" : "Mark done"}
        </button>
      ) : (
        <NumberRow
          label={`${g.direction === "at_most" ? "At most" : "At least"} · ${g.measure === "days" ? "days met" : (habit?.unit ?? "total")}${habit ? ` (${habit.name})` : ""}`}
          value={target}
          onChange={setTarget}
        />
      )}
      <p className="text-xs text-sub">
        {periodLabel(g.period, today)}. How it&apos;s measured stays as it is; to change that, remove this goal and add a new one.
      </p>
      <div className="flex gap-2 flex-wrap">
        <button
          type="button"
          className="btn-accent"
          disabled={busy || !title.trim()}
          onClick={() => go(() => updateGoal(g.id, { title: title !== g.title ? title : undefined, why: why !== g.why ? why : undefined, target: target !== g.target && g.measure !== "yesno" ? target : undefined }))}
        >
          Save
        </button>
        <button type="button" className="btn-quiet" onClick={onDone}>
          Cancel
        </button>
        {!confirm ? (
          <button type="button" className="btn-quiet ml-auto" onClick={() => setConfirm(true)}>
            Remove
          </button>
        ) : (
          <button type="button" className="btn-quiet ml-auto text-danger!" onClick={() => go(() => removeGoal(g.id))}>
            Remove this goal
          </button>
        )}
      </div>
    </div>
  );
}

/** Adding a goal, in place. Ember suggests the habit from the goal's words; you confirm or change it. */
export function NewGoal({ habits, save, today, period: fixedPeriod, onDone }: { habits: HabitOption[]; save: Save; today: string; period?: GoalPeriod; onDone: () => void }) {
  const [g, setG] = useState<GoalInput>({ title: "", why: "", period: fixedPeriod ?? "week", measure: "days", habitKey: null, direction: "at_least", target: 3 });
  const [picked, setPicked] = useState(false); // the person chose the habit themselves
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof GoalInput>(k: K, v: GoalInput[K]) => setG((x) => ({ ...x, [k]: v }));
  const suggested = picked ? g.habitKey : suggestHabit(g.title, habits.map((h) => ({ key: h.key, name: h.name })));
  const habitKey = g.measure === "yesno" ? null : (suggested ?? g.habitKey);
  const habit = habits.find((h) => h.key === habitKey);
  const ready = g.title.trim() && (g.measure === "yesno" || habitKey);
  const submit = async () => {
    if (!ready) return;
    setBusy(true);
    const ok = await save(() => addGoal({ ...g, habitKey }));
    setBusy(false);
    if (ok) onDone();
  };
  return (
    <div className="rounded-2xl border border-accent-line bg-inset p-3 flex flex-col gap-2.5">
      <Field label="Goal" value={g.title} max={80} placeholder="Lift 3 times, read 300 pages…" onChange={(v) => set("title", v)} autoFocus />
      <Field label="Why I want it" value={g.why} max={200} placeholder="In your words" onChange={(v) => set("why", v)} />
      {!fixedPeriod && (
        <Chips
          label="For"
          options={(["week", "month", "year"] as GoalPeriod[]).map((p) => [p, periodLabel(p, today)])}
          value={g.period}
          onChange={(v) => set("period", v as GoalPeriod)}
        />
      )}
      <Chips
        label="Measured by"
        options={[
          ["days", "Days a habit is met"],
          ["total", "A habit's total"],
          ["yesno", "Yes / no"],
        ]}
        value={g.measure}
        onChange={(v) => set("measure", v as GoalInput["measure"])}
      />
      {g.measure !== "yesno" && (
        <>
          <Chips
            label={suggested && !picked ? "Habit (suggested from your words)" : "Habit"}
            options={habits.map((h) => [h.key, h.name])}
            value={habitKey ?? ""}
            onChange={(v) => {
              setPicked(true);
              set("habitKey", v as WeekKey);
            }}
          />
          <Chips
            label="Goal is"
            options={[
              ["at_least", "At least"],
              ["at_most", "At most"],
            ]}
            value={g.direction}
            onChange={(v) => set("direction", v as GoalInput["direction"])}
          />
          <NumberRow label={g.measure === "days" ? "Days" : (habit?.unit ?? "Total")} value={g.target} onChange={(n) => set("target", n)} />
        </>
      )}
      <div className="flex gap-2">
        <button type="button" className="btn-accent" disabled={busy || !ready} onClick={submit}>
          Add goal
        </button>
        <button type="button" className="btn-quiet" onClick={onDone}>
          Cancel
        </button>
      </div>
    </div>
  );
}

/** A list of goals with "+ Add a goal". */
export function GoalList({
  goals,
  habits,
  save,
  today,
  period,
  editable = true,
  empty,
}: {
  goals: Goal[];
  habits: HabitOption[];
  save: Save;
  today: string;
  period?: GoalPeriod;
  editable?: boolean;
  empty?: string;
}) {
  const [adding, setAdding] = useState(false);
  return (
    <div className="flex flex-col gap-3 [&>*]:shrink-0">
      {goals.length === 0 && !adding && <p className="text-sm text-sub">{empty ?? "No goals yet."}</p>}
      {sortGoals(goals).map((g) => (
        <GoalRow key={g.id} g={g} habits={habits} save={save} today={today} editable={editable} />
      ))}
      {editable &&
        (adding ? (
          <NewGoal habits={habits} save={save} today={today} period={period} onDone={() => setAdding(false)} />
        ) : (
          <button type="button" className="text-sm font-semibold text-accent self-start min-h-9" onClick={() => setAdding(true)}>
            + Add a goal
          </button>
        ))}
    </div>
  );
}

/** A habit's goal as a strip inside its card on Today (option C). Tap to change it in place. */
export function GoalStrip({ habitKey, d, save }: { habitKey: WeekKey; d: DayData; save: Save }) {
  const [open, setOpen] = useState<string | null>(null);
  if (d.goalsOnToday === false) return null;
  const goals = (d.goals ?? []).filter((g) => g.habitKey === habitKey && g.period !== "year" && !g.closed);
  if (!goals.length) return null;
  const habits = habitOptions(d);
  return (
    <div className="flex flex-col gap-1.5">
      {goals.map((g) => (
        <div key={g.id} className="flex flex-col gap-1.5">
          <button
            type="button"
            aria-expanded={open === g.id}
            onClick={() => setOpen(open === g.id ? null : g.id)}
            className={`flex items-center gap-2 rounded-xl px-2.5 min-h-8 text-left border ${g.over ? "border-[var(--amber-line)]" : "border-accent-line bg-accent-soft"}`}
          >
            <span className="text-[10px] font-bold tracking-wider text-accent shrink-0">GOAL</span>
            <span className="text-xs truncate flex-1 min-w-0">
              {g.title} · {goalLine(g, unitOf(g, habits))}
            </span>
          </button>
          {open === g.id && <GoalEditor g={g} habits={habits} save={save} today={d.day} onDone={() => setOpen(null)} />}
        </div>
      ))}
    </div>
  );
}

function Field({ label, value, max, placeholder, onChange, autoFocus }: { label: string; value: string; max: number; placeholder?: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  return (
    <label className="flex flex-col gap-1 text-xs text-sub">
      {label}
      <input autoFocus={autoFocus} value={value} maxLength={max} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className="field text-sm!" />
    </label>
  );
}

function NumberRow({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-sub flex-1 min-w-0">{label}</span>
      <button type="button" aria-label="Less" disabled={value <= 0} onClick={() => onChange(Math.max(0, value - 1))} className="w-10 h-10 rounded-full border border-line text-lg disabled:opacity-30">
        −
      </button>
      <input
        inputMode="numeric"
        aria-label={label}
        value={String(value)}
        onChange={(e) => {
          const n = Number(e.target.value.replace(/[^0-9]/g, ""));
          if (Number.isFinite(n)) onChange(Math.min(100000, n));
        }}
        className="field num w-16! text-center text-base! font-bold px-1!"
      />
      <button type="button" aria-label="More" onClick={() => onChange(Math.min(100000, value + 1))} className="w-10 h-10 rounded-full border border-line text-lg">
        +
      </button>
    </div>
  );
}

function Chips({ label, options, value, onChange }: { label: string; options: [string, string][]; value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-col gap-1" role="radiogroup" aria-label={label}>
      <span className="text-xs text-sub">{label}</span>
      <div className="flex flex-wrap gap-1.5">
        {options.map(([v, l]) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={value === v}
            onClick={() => onChange(v)}
            className={`min-h-8 px-3 rounded-full border text-xs font-semibold ${value === v ? "bg-accent-soft text-accent border-accent-line" : "border-line"}`}
          >
            {l}
          </button>
        ))}
      </div>
    </div>
  );
}
