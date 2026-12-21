"use client";

import { useRef, useState, useTransition } from "react";
import { addSupplement, moveSupplement, renameHabit, retireSupplement, setGratitudeGoal, setStreaks, setSupplementTime, setWaterGoal } from "../day-actions";
import { OwnHabits, type OwnHabit } from "./own-habits";
import { setGoalsOnToday } from "../goal-actions";
import { DEFAULT_STREAKS, STREAK_KEYS, STREAK_LABEL, TIME_LABEL, type StreakKey, type TimeOfDay } from "@/lib/day-data/types";

export type HabitSettingsData = {
  water: { habitId: string; name: string; history: { target: number; from: string }[] } | null;
  supplements: { habitId: string; name: string; timeOfDay: TimeOfDay | null }[];
  gratitudeTarget: number | null;
  streaks: StreakKey[];
  /** False until database update 0009 is applied (your own habits, meals and meal prep need it). */
  ready?: boolean;
  own: OwnHabit[];
  mealsLimit: number | null;
  /** Workouts a week (null: not set yet). */
  workoutTarget?: number | null;
  mealPrepDays: number;
  /** A habit's goal also shows inside its card on Today. */
  goalsOnToday: boolean;
};

const fmt = (day: string) =>
  new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));

/** Habits in Settings: the water goal with its history, and the supplement list. Edits open in place. */
export function HabitSettings({ data, preview = false }: { data: HabitSettingsData; preview?: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const act = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      if (preview) return; // the layout preview never saves
      setError(null);
      const r = await fn().catch(() => ({ ok: false, error: "That didn't save. Try again." }));
      if (!r.ok) setError(r.error ?? "That didn't save.");
    });

  return (
    <div className={`flex flex-col gap-5 ${pending ? "opacity-80" : ""}`}>
      <WaterGoal data={data.water} act={act} />
      <div className="border-t border-line pt-4 flex flex-col gap-2">
        <div className="flex items-baseline justify-between">
          <span className="text-sm text-sub">Supplements</span>
          <span className="text-xs text-sub">Removing one keeps its past days</span>
        </div>
        {data.supplements.length === 0 && <p className="text-sm text-sub">None yet.</p>}
        {data.supplements.map((s, i) => (
          <SupplementRow key={s.habitId} s={s} first={i === 0} last={i === data.supplements.length - 1} act={act} />
        ))}
        <NewSupplement act={act} />
      </div>
      <GratitudeGoal current={data.gratitudeTarget} act={act} />
      <OwnHabits data={data} act={act} />
      <StreakChoice current={data.streaks} act={act} />
      <GoalsOnToday on={data.goalsOnToday} act={act} />
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export type Act = (fn: () => Promise<{ ok: boolean; error?: string }>) => void;

function WaterGoal({ data, act }: { data: HabitSettingsData["water"]; act: Act }) {
  const current = data?.history[0]?.target ?? 8;
  const [editing, setEditing] = useState(false);
  const [target, setTarget] = useState(current);
  const [name, setName] = useState(data?.name ?? "Water");
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3 min-h-11">
        <div>
          <div className="text-sm text-sub">{data?.name ?? "Water"} goal</div>
          <div className="text-[15px] font-semibold">{data ? `${current} glasses a day` : "Not set"}</div>
        </div>
        {!editing && (
          <button
            type="button"
            className="btn-quiet"
            onClick={() => {
              setTarget(current);
              setName(data?.name ?? "Water");
              setEditing(true);
            }}
          >
            {data ? "Change" : "Set"}
          </button>
        )}
      </div>
      {editing && (
        <div className="flex flex-col gap-3 rounded-2xl border border-line p-3">
          <label className="flex flex-col gap-1 text-sm text-sub">
            Name
            <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} className="field" />
          </label>
          <div className="flex items-center gap-3">
            <span className="text-sm text-sub">Glasses a day</span>
            <button type="button" aria-label="Fewer" onClick={() => setTarget((t) => Math.max(1, t - 1))} className="w-11 h-11 rounded-full border border-line text-xl">
              −
            </button>
            <span className="num text-2xl font-bold w-8 text-center">{target}</span>
            <button type="button" aria-label="More" onClick={() => setTarget((t) => Math.min(40, t + 1))} className="w-11 h-11 rounded-full border border-line text-xl">
              +
            </button>
          </div>
          <p className="text-xs text-sub">A new goal applies from today. Earlier days keep the goal they had.</p>
          <div className="flex gap-2">
            <button
              type="button"
              className="btn-accent"
              onClick={() => {
                setEditing(false);
                act(async () => {
                  // Save only what changed, so a rename doesn't add a goal-history entry.
                  if (!data) return setWaterGoal(target, name);
                  if (target !== current) {
                    const r = await setWaterGoal(target);
                    if (!r.ok) return r;
                  }
                  if (name.trim() && name.trim() !== data.name) return renameHabit(data.habitId, name);
                  return { ok: true };
                });
              }}
            >
              Save
            </button>
            <button type="button" className="btn-quiet" onClick={() => setEditing(false)}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {data && data.history.length > 1 && (
        <details className="text-xs text-sub">
          <summary className="cursor-pointer min-h-8 flex items-center">Goal history</summary>
          <ul className="mt-1 flex flex-col gap-1">
            {data.history.map((h) => (
              <li key={h.from}>
                {h.target} glasses from {fmt(h.from)}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function SupplementRow({ s, first, last, act }: { s: HabitSettingsData["supplements"][number]; first: boolean; last: boolean; act: Act }) {
  const [editing, setEditing] = useState(false);
  const done = useRef(false); // set once Enter or Escape has handled the edit, so the blur after it does nothing
  const [name, setName] = useState(s.name);
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-line px-3 py-2">
      <div className="flex items-center gap-2 min-h-10">
        {editing ? (
          <input
            autoFocus
            value={name}
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                done.current = true;
                setEditing(false);
                if (name.trim() && name.trim() !== s.name) act(() => renameHabit(s.habitId, name));
              }
              if (e.key === "Escape") {
                done.current = true;
                setName(s.name);
                setEditing(false);
              }
            }}
            onBlur={() => {
              if (done.current) return;
              setEditing(false);
              if (name.trim() && name.trim() !== s.name) act(() => renameHabit(s.habitId, name));
            }}
            aria-label="Supplement name"
            className="field min-h-9! py-1! text-sm! flex-1 min-w-0"
          />
        ) : (
          <button
            type="button"
            onClick={() => {
              done.current = false;
              setEditing(true);
            }}
            className="flex-1 min-w-0 text-left text-sm font-semibold truncate"
            title="Rename"
          >
            {s.name}
          </button>
        )}
        <select
          value={s.timeOfDay ?? "any"}
          onChange={(e) => act(() => setSupplementTime(s.habitId, e.target.value as TimeOfDay))}
          aria-label={`Time of day for ${s.name}`}
          className="field min-h-9! py-1! text-xs! w-auto!"
        >
          {(Object.keys(TIME_LABEL) as TimeOfDay[]).map((t) => (
            <option key={t} value={t}>
              {TIME_LABEL[t]}
            </option>
          ))}
        </select>
        <button type="button" aria-label={`Move ${s.name} up`} disabled={first} onClick={() => act(() => moveSupplement(s.habitId, -1))} className="w-9 h-9 rounded-lg border border-line disabled:opacity-30">
          ↑
        </button>
        <button type="button" aria-label={`Move ${s.name} down`} disabled={last} onClick={() => act(() => moveSupplement(s.habitId, 1))} className="w-9 h-9 rounded-lg border border-line disabled:opacity-30">
          ↓
        </button>
        {!confirm && (
          <button type="button" aria-label={`Remove ${s.name}`} onClick={() => setConfirm(true)} className="w-9 h-9 rounded-lg border border-line text-sub">
            ×
          </button>
        )}
      </div>
      {confirm && (
        <div className="flex items-center gap-2 text-sm pb-1">
          <span className="flex-1 text-sub">Remove {s.name} from today on? Past days keep it.</span>
          <button type="button" className="btn-accent min-h-9! py-0!" onClick={() => act(() => retireSupplement(s.habitId))}>
            Remove
          </button>
          <button type="button" className="btn-quiet min-h-9! py-0!" onClick={() => setConfirm(false)}>
            Keep
          </button>
        </div>
      )}
    </div>
  );
}

function NewSupplement({ act }: { act: Act }) {
  const [name, setName] = useState("");
  const [time, setTime] = useState<TimeOfDay>("morning");
  const submit = () => {
    if (!name.trim()) return;
    const n = name;
    setName("");
    act(() => addSupplement(n, time));
  };
  return (
    <div className="flex gap-2">
      <input
        value={name}
        maxLength={60}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && submit()}
        placeholder="Add a supplement"
        aria-label="New supplement name"
        className="field text-sm! flex-1 min-w-0"
      />
      <select value={time} onChange={(e) => setTime(e.target.value as TimeOfDay)} aria-label="Time of day" className="field text-sm! w-auto!">
        {(Object.keys(TIME_LABEL) as TimeOfDay[]).map((t) => (
          <option key={t} value={t}>
            {TIME_LABEL[t]}
          </option>
        ))}
      </select>
      <button type="button" onClick={submit} disabled={!name.trim()} className="btn-quiet">
        Add
      </button>
    </div>
  );
}

function GratitudeGoal({ current, act }: { current: number | null; act: Act }) {
  const value = current ?? 3;
  return (
    <div className="border-t border-line pt-4 flex items-center justify-between gap-3 min-h-11">
      <div>
        <div className="text-sm text-sub">Gratitude</div>
        <div className="text-[15px] font-semibold">
          {value} {value === 1 ? "entry" : "entries"} a day{current === null ? " (starting goal)" : ""}
        </div>
      </div>
      <div className="flex items-center gap-2">
        <button type="button" aria-label="Fewer entries" disabled={value <= 1} onClick={() => act(() => setGratitudeGoal(value - 1))} className="w-11 h-11 rounded-full border border-line text-xl disabled:opacity-30">
          −
        </button>
        <button type="button" aria-label="More entries" disabled={value >= 10} onClick={() => act(() => setGratitudeGoal(value + 1))} className="w-11 h-11 rounded-full border border-line text-xl disabled:opacity-30">
          +
        </button>
      </div>
    </div>
  );
}

function StreakChoice({ current, act }: { current: StreakKey[]; act: Act }) {
  const [chosen, setChosen] = useState<StreakKey[]>(current.length === 3 ? current : DEFAULT_STREAKS);
  const toggle = (k: StreakKey) => {
    const next = chosen.includes(k) ? chosen.filter((c) => c !== k) : chosen.length < 3 ? [...chosen, k] : [...chosen.slice(1), k];
    setChosen(next);
    if (next.length === 3) act(() => setStreaks(next));
  };
  return (
    <div className="border-t border-line pt-4 flex flex-col gap-2">
      <div className="flex items-baseline justify-between">
        <span className="text-sm text-sub">Streaks on Today</span>
        <span className="text-xs text-sub">{chosen.length === 3 ? "Pick three" : `Pick ${3 - chosen.length} more to save`}</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {STREAK_KEYS.map((k) => {
          const on = chosen.includes(k);
          return (
            <button
              key={k}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(k)}
              className={`min-h-10 px-3.5 rounded-full border text-sm font-semibold ${on ? "bg-accent-soft text-accent border-accent-line" : "border-line"}`}
            >
              {on ? "✓ " : ""}
              {STREAK_LABEL[k]}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function GoalsOnToday({ on, act }: { on: boolean; act: Act }) {
  const [value, setValue] = useState(on);
  return (
    <label className="border-t border-line pt-4 flex items-center justify-between gap-3 min-h-11 cursor-pointer">
      <span>
        <span className="block text-sm text-sub">Goals on Today</span>
        <span className="block text-[15px] font-semibold">Show a habit&apos;s goal inside its card</span>
        <span className="block text-xs text-sub">Goals always show on Week and 2027.</span>
      </span>
      <input
        type="checkbox"
        role="switch"
        className="w-5 h-5 accent-[var(--accent)]"
        checked={value}
        onChange={(e) => {
          setValue(e.target.checked);
          const next = e.target.checked;
          act(async () => {
            const r = await setGoalsOnToday(next);
            return r.ok ? { ok: true } : { ok: false, error: r.error };
          });
        }}
      />
    </label>
  );
}
