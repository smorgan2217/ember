"use client";

import { useState } from "react";
import { addHabit, renameHabit, retireHabit, setHabitTarget, setMealPrep, setMealsLimit, setWorkoutTarget, updateHabitDetails } from "../day-actions";
import { AREA_LABEL, AREAS, TIME_LABEL, WEEKDAY_SHORT, type Area, type TimeOfDay } from "@/lib/day-data/types";
import type { Act, HabitSettingsData } from "./habits";

/**
 * Sprint 3.2: your own habits (add, change, remove), the most meals out a week, and the meal-prep
 * day. Everything opens in place. A new number applies from today; earlier days keep theirs.
 */

export type OwnHabit = {
  habitId: string;
  name: string;
  kind: "count" | "yesno";
  direction: "at_least" | "at_most";
  target: number;
  unit: string;
  area: Area | null;
  days: number;
  timeOfDay: TimeOfDay;
};

const EVERY_DAY = 127;
const WEEKDAYS = 31;
/** Generic ideas to start from. Nothing here is anyone's own plan. */
const IDEAS: Partial<OwnHabit>[] = [
  { name: "Read", kind: "count", direction: "at_least", target: 10, unit: "pages", area: "mind", timeOfDay: "evening" },
  { name: "Phone down by 9", kind: "yesno", area: "mind", timeOfDay: "evening" },
  { name: "Walk", kind: "count", direction: "at_least", target: 20, unit: "minutes", area: "body", timeOfDay: "any" },
  { name: "Stretch", kind: "yesno", area: "body", timeOfDay: "morning" },
  { name: "Coffee", kind: "count", direction: "at_most", target: 2, unit: "cups", area: "fuel", timeOfDay: "any" },
];

const FULL_DAY = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function daysText(mask: number): string {
  if (mask === EVERY_DAY) return "every day";
  const one = FULL_DAY.findIndex((_, i) => mask === 1 << i);
  if (one >= 0) return FULL_DAY[one];
  if (mask === WEEKDAYS) return "weekdays";
  if (mask === 96) return "weekends";
  return WEEKDAY_SHORT.filter((_, i) => mask & (1 << i)).join(", ");
}

function summary(h: OwnHabit): string {
  const unit = h.unit ? ` ${h.unit}` : "";
  const amount = h.kind === "yesno" ? "Yes or no" : h.direction === "at_most" ? `At most ${h.target}${unit}` : `${h.target}${unit}`;
  return [amount, daysText(h.days), h.timeOfDay !== "any" ? TIME_LABEL[h.timeOfDay] : "", h.area ? AREA_LABEL[h.area] : ""].filter(Boolean).join(" · ");
}

export function OwnHabits({ data, act }: { data: HabitSettingsData; act: Act }) {
  const [adding, setAdding] = useState(false);
  if (data.ready === false) {
    return (
      <div className="border-t border-line pt-4 flex flex-col gap-1">
        <span className="text-sm text-sub">Your habits, meals and meal prep</span>
        <p className="text-sm text-[var(--amber)]">Ember&apos;s database needs update 0009 first. Once it&apos;s applied in Supabase, these appear here.</p>
      </div>
    );
  }
  return (
    <>
      <div className="border-t border-line pt-4 flex flex-col gap-2">
        <div className="flex items-baseline justify-between">
          <span className="text-sm text-sub">Your habits</span>
          <span className="text-xs text-sub">Shown in Today&apos;s plan</span>
        </div>
        {data.own.length === 0 && !adding && <p className="text-sm text-sub">None yet. Reading, a walk, phone down at night: anything you want to keep up.</p>}
        {data.own.map((h) => (
          <OwnRow key={h.habitId} h={h} act={act} />
        ))}
        {adding ? (
          <NewHabit act={act} onDone={() => setAdding(false)} />
        ) : (
          <button type="button" className="btn-quiet self-start" onClick={() => setAdding(true)}>
            + Add a habit
          </button>
        )}
      </div>
      <MealsLimit current={data.mealsLimit} act={act} />
      <WorkoutTarget current={data.workoutTarget ?? null} act={act} />
      <MealPrepDays current={data.mealPrepDays} act={act} />
    </>
  );
}

function OwnRow({ h, act }: { h: OwnHabit; act: Act }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(h.name);
  const [target, setTarget] = useState(h.target);
  const [unit, setUnit] = useState(h.unit);
  const [time, setTime] = useState<TimeOfDay>(h.timeOfDay);
  const [area, setArea] = useState<Area | null>(h.area);
  const [confirm, setConfirm] = useState(false);
  const reset = () => {
    setName(h.name);
    setTarget(h.target);
    setUnit(h.unit);
    setTime(h.timeOfDay);
    setArea(h.area);
    setConfirm(false);
  };
  const save = () => {
    setOpen(false);
    act(async () => {
      if (name.trim() && name.trim() !== h.name) {
        const r = await renameHabit(h.habitId, name);
        if (!r.ok) return r;
      }
      if (h.kind === "count" && target !== h.target) {
        const r = await setHabitTarget(h.habitId, target);
        if (!r.ok) return r;
      }
      const change: Parameters<typeof updateHabitDetails>[1] = {};
      if (unit.trim() !== h.unit) change.unit = unit;
      if (area !== h.area) change.area = area;
      if (time !== h.timeOfDay) change.timeOfDay = time;
      return Object.keys(change).length ? updateHabitDetails(h.habitId, change) : { ok: true };
    });
  };
  return (
    <div className="rounded-xl border border-line px-3 py-2 flex flex-col gap-2">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          reset();
          setOpen(!open);
        }}
        className="flex items-center gap-2 min-h-10 text-left"
      >
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-semibold truncate">{h.name}</span>
          <span className="block text-xs text-sub truncate">{summary(h)}</span>
        </span>
        <span className="text-sub text-sm">{open ? "Close" : "Change"}</span>
      </button>
      {open && (
        <div className="flex flex-col gap-3 pb-1">
          <label className="flex flex-col gap-1 text-sm text-sub">
            Name
            <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} className="field" />
          </label>
          {h.kind === "count" && (
            <>
              <Stepper label={h.direction === "at_most" ? "At most, each day" : "Each day"} value={target} min={1} max={999} onChange={setTarget} />
              <label className="flex flex-col gap-1 text-sm text-sub">
                Unit (optional)
                <input value={unit} maxLength={20} placeholder="pages, minutes, cups" onChange={(e) => setUnit(e.target.value)} className="field" />
              </label>
              <p className="text-xs text-sub -mt-1">A new number applies from today. Earlier days keep the number they had.</p>
            </>
          )}
          <Choice label="Time of day" options={(Object.keys(TIME_LABEL) as TimeOfDay[]).map((t) => [t, TIME_LABEL[t]])} value={time} onChange={(v) => setTime(v as TimeOfDay)} />
          <Choice label="Area" options={[["none", "None"], ...AREAS.map((a) => [a, AREA_LABEL[a]] as [string, string])]} value={area ?? "none"} onChange={(v) => setArea(v === "none" ? null : (v as Area))} />
          <p className="text-xs text-sub">Days ({daysText(h.days)}) and whether it&apos;s &ldquo;at least&rdquo; or &ldquo;at most&rdquo; stay as they were, so past days are judged fairly. To change them, remove this habit and add a new one.</p>
          <div className="flex gap-2 flex-wrap">
            <button type="button" className="btn-accent" onClick={save}>
              Save
            </button>
            <button type="button" className="btn-quiet" onClick={() => setOpen(false)}>
              Cancel
            </button>
            {!confirm && (
              <button type="button" className="btn-quiet ml-auto" onClick={() => setConfirm(true)}>
                Remove
              </button>
            )}
          </div>
          {confirm && (
            <div className="flex items-center gap-2 text-sm">
              <span className="flex-1 text-sub">Remove {h.name} from today on? Past days keep it.</span>
              <button
                type="button"
                className="btn-accent min-h-9! py-0!"
                onClick={() => {
                  setOpen(false);
                  act(() => retireHabit(h.habitId));
                }}
              >
                Remove
              </button>
              <button type="button" className="btn-quiet min-h-9! py-0!" onClick={() => setConfirm(false)}>
                Keep
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function NewHabit({ act, onDone }: { act: Act; onDone: () => void }) {
  const blank: OwnHabit = { habitId: "", name: "", kind: "count", direction: "at_least", target: 1, unit: "", area: null, days: EVERY_DAY, timeOfDay: "any" };
  const [h, setH] = useState<OwnHabit>(blank);
  const set = <K extends keyof OwnHabit>(k: K, v: OwnHabit[K]) => setH((x) => ({ ...x, [k]: v }));
  const toggleDay = (i: number) => set("days", h.days & (1 << i) ? h.days & ~(1 << i) : h.days | (1 << i));
  const submit = () => {
    if (!h.name.trim() || !h.days) return;
    onDone();
    act(() => addHabit({ name: h.name, kind: h.kind, direction: h.direction, target: h.target, unit: h.unit, area: h.area, days: h.days, timeOfDay: h.timeOfDay }));
  };
  return (
    <div className="rounded-2xl border border-accent-line p-3 flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <span className="text-xs text-sub">Start from an idea, or type your own</span>
        <div className="flex flex-wrap gap-1.5">
          {IDEAS.map((idea) => (
            <button key={idea.name} type="button" onClick={() => setH({ ...blank, ...idea } as OwnHabit)} className="min-h-9 px-3 rounded-full border border-line text-xs font-semibold">
              {idea.name}
            </button>
          ))}
        </div>
      </div>
      <label className="flex flex-col gap-1 text-sm text-sub">
        Name
        <input autoFocus value={h.name} maxLength={60} onChange={(e) => set("name", e.target.value)} className="field" />
      </label>
      <Choice
        label="Kind"
        options={[
          ["count", "A number"],
          ["yesno", "Yes or no"],
        ]}
        value={h.kind}
        onChange={(v) => set("kind", v as OwnHabit["kind"])}
      />
      {h.kind === "count" && (
        <>
          <Choice
            label="Goal"
            options={[
              ["at_least", "At least"],
              ["at_most", "At most"],
            ]}
            value={h.direction}
            onChange={(v) => set("direction", v as OwnHabit["direction"])}
          />
          <Stepper label={h.direction === "at_most" ? "At most, each day" : "Each day"} value={h.target} min={1} max={999} onChange={(n) => set("target", n)} />
          <label className="flex flex-col gap-1 text-sm text-sub">
            Unit (optional)
            <input value={h.unit} maxLength={20} placeholder="pages, minutes, cups" onChange={(e) => set("unit", e.target.value)} className="field" />
          </label>
        </>
      )}
      <div className="flex flex-col gap-1.5">
        <span className="text-sm text-sub">Days</span>
        <div className="flex gap-1">
          {WEEKDAY_SHORT.map((d, i) => {
            const on = Boolean(h.days & (1 << i));
            return (
              <button key={d} type="button" aria-pressed={on} onClick={() => toggleDay(i)} className={`flex-1 min-h-10 rounded-lg text-xs font-semibold border ${on ? "bg-accent-soft text-accent border-accent-line" : "border-line"}`}>
                {d}
              </button>
            );
          })}
        </div>
      </div>
      <Choice label="Time of day" options={(Object.keys(TIME_LABEL) as TimeOfDay[]).map((t) => [t, TIME_LABEL[t]])} value={h.timeOfDay} onChange={(v) => set("timeOfDay", v as TimeOfDay)} />
      <Choice label="Area" options={[["none", "None"], ...AREAS.map((a) => [a, AREA_LABEL[a]] as [string, string])]} value={h.area ?? "none"} onChange={(v) => set("area", v === "none" ? null : (v as Area))} />
      <div className="flex gap-2">
        <button type="button" className="btn-accent" disabled={!h.name.trim() || !h.days} onClick={submit}>
          Add habit
        </button>
        <button type="button" className="btn-quiet" onClick={onDone}>
          Cancel
        </button>
      </div>
    </div>
  );
}

/** Workouts a week: a rated experiment session or a logged workout counts. */
function WorkoutTarget({ current, act }: { current: number | null; act: Act }) {
  const value = current ?? 3;
  return (
    <div className="border-t border-line pt-4 flex items-center justify-between gap-3 min-h-11">
      <div>
        <div className="text-sm text-sub">Workouts</div>
        <div className="text-[15px] font-semibold">{current === null ? "No weekly target yet" : `${value} a week`}</div>
      </div>
      <div className="flex items-center gap-2">
        {current === null ? (
          <button type="button" className="btn-quiet" onClick={() => act(() => setWorkoutTarget(3))}>
            Set a target
          </button>
        ) : (
          <>
            <button type="button" aria-label="Fewer workouts a week" disabled={value <= 1} onClick={() => act(() => setWorkoutTarget(value - 1))} className="w-11 h-11 rounded-full border border-line text-xl disabled:opacity-30">
              −
            </button>
            <button type="button" aria-label="More workouts a week" disabled={value >= 7} onClick={() => act(() => setWorkoutTarget(value + 1))} className="w-11 h-11 rounded-full border border-line text-xl disabled:opacity-30">
              +
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function MealsLimit({ current, act }: { current: number | null; act: Act }) {
  const value = current ?? 4;
  return (
    <div className="border-t border-line pt-4 flex items-center justify-between gap-3 min-h-11">
      <div>
        <div className="text-sm text-sub">Meals out</div>
        <div className="text-[15px] font-semibold">{current === null ? "No weekly limit yet" : `At most ${value} a week`}</div>
      </div>
      <div className="flex items-center gap-2">
        {current === null ? (
          <button type="button" className="btn-quiet" onClick={() => act(() => setMealsLimit(4))}>
            Set a limit
          </button>
        ) : (
          <>
            <button type="button" aria-label="Fewer meals out" disabled={value <= 1} onClick={() => act(() => setMealsLimit(value - 1))} className="w-11 h-11 rounded-full border border-line text-xl disabled:opacity-30">
              −
            </button>
            <button type="button" aria-label="More meals out" disabled={value >= 21} onClick={() => act(() => setMealsLimit(value + 1))} className="w-11 h-11 rounded-full border border-line text-xl disabled:opacity-30">
              +
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function MealPrepDays({ current, act }: { current: number; act: Act }) {
  const [open, setOpen] = useState(false);
  const [days, setDays] = useState(current);
  return (
    <div className="border-t border-line pt-4 flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3 min-h-11">
        <div>
          <div className="text-sm text-sub">Meal prep</div>
          <div className="text-[15px] font-semibold">{current ? `On ${daysText(current)}` : "Off"}</div>
        </div>
        {!open && (
          <button
            type="button"
            className="btn-quiet"
            onClick={() => {
              setDays(current || 64);
              setOpen(true);
            }}
          >
            {current ? "Change" : "Set a day"}
          </button>
        )}
      </div>
      {open && (
        <div className="rounded-2xl border border-line p-3 flex flex-col gap-3">
          <span className="text-sm text-sub">Prep on</span>
          <div className="flex gap-1">
            {WEEKDAY_SHORT.map((d, i) => {
              const on = Boolean(days & (1 << i));
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setDays(on ? days & ~(1 << i) : days | (1 << i))}
                  className={`flex-1 min-h-10 rounded-lg text-xs font-semibold border ${on ? "bg-accent-soft text-accent border-accent-line" : "border-line"}`}
                >
                  {d}
                </button>
              );
            })}
          </div>
          <p className="text-xs text-sub">The Fuel card shows a tick to mark prep done on these days. A change applies from today.</p>
          <div className="flex gap-2 flex-wrap">
            <button
              type="button"
              className="btn-accent"
              disabled={!days}
              onClick={() => {
                setOpen(false);
                act(() => setMealPrep(days));
              }}
            >
              Save
            </button>
            <button type="button" className="btn-quiet" onClick={() => setOpen(false)}>
              Cancel
            </button>
            {current > 0 && (
              <button
                type="button"
                className="btn-quiet ml-auto"
                onClick={() => {
                  setOpen(false);
                  act(() => setMealPrep(0));
                }}
              >
                Turn off
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  return (
    <div className="flex items-center gap-3">
      <span className="text-sm text-sub flex-1">{label}</span>
      <button type="button" aria-label="Less" disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))} className="w-11 h-11 rounded-full border border-line text-xl disabled:opacity-30">
        −
      </button>
      <span className="num text-2xl font-bold w-12 text-center">{value}</span>
      <button type="button" aria-label="More" disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))} className="w-11 h-11 rounded-full border border-line text-xl disabled:opacity-30">
        +
      </button>
    </div>
  );
}

function Choice({ label, options, value, onChange }: { label: string; options: [string, string][]; value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-col gap-1.5" role="radiogroup" aria-label={label}>
      <span className="text-sm text-sub">{label}</span>
      <div className="flex flex-wrap gap-1.5">
        {options.map(([v, l]) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={value === v}
            onClick={() => onChange(v)}
            className={`min-h-9 px-3 rounded-full border text-xs font-semibold ${value === v ? "bg-accent-soft text-accent border-accent-line" : "border-line"}`}
          >
            {l}
          </button>
        ))}
      </div>
    </div>
  );
}
