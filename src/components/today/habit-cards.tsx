"use client";

import Link from "next/link";
import { Card, CardHead } from "./parts";
import { useDay } from "./day-state";
import { MEAL_LABEL, MEALS, TIME_LABEL, WEEKDAY_SHORT, type CustomHabit, type MealState } from "@/lib/day-data/types";
import { mealsResult } from "@/lib/day-data/build";
import { GoalStrip } from "@/components/goals/goals";

/**
 * Sprint 3.2: your own habits (shown in Today's plan, as in the approved design) and the Fuel card
 * with meals (Seth's pick, option A2: today's three meals as buttons, the week as a strip below).
 */

/** Your habits for today, as rows. Used inside Today's plan on the computer and as a card on the phone. */
export function HabitRows({ compact }: { compact?: boolean }) {
  const { data, bumpHabit, toggleHabit, save } = useDay();
  if (!data.habits.length) return null;
  return (
    <ul className="flex flex-col gap-1.5" aria-label="Your habits today">
      {data.habits.map((h) => (
        <li key={h.habitId} className="flex flex-col gap-1">
          <HabitRow h={h} compact={compact} onBump={(d) => bumpHabit(h.habitId, d)} onToggle={() => toggleHabit(h.habitId)} />
          <GoalStrip habitKey={`h:${h.habitId}`} d={data} save={save} />
        </li>
      ))}
    </ul>
  );
}

function HabitRow({ h, compact, onBump, onToggle }: { h: CustomHabit; compact?: boolean; onBump: (d: 1 | -1) => void; onToggle: () => void }) {
  const when = h.timeOfDay && h.timeOfDay !== "any" ? TIME_LABEL[h.timeOfDay] : "";
  if (h.kind === "yesno") {
    const done = h.count > 0;
    return (
      <button
        type="button"
        aria-pressed={done}
        onClick={onToggle}
        className={`w-full flex items-center gap-2.5 rounded-xl px-3 border text-left ${compact ? "min-h-[40px]" : "min-h-[44px]"} ${done ? "border-accent-line bg-accent-soft" : "border-line bg-inset"}`}
      >
        <span aria-hidden="true" className={`w-5 h-5 rounded-md flex items-center justify-center text-[12px] shrink-0 ${done ? "bg-accent text-[#1a0b06]" : "border border-line"}`}>
          {done ? "✓" : ""}
        </span>
        <span className="flex-1 min-w-0">
          <span className={`block text-sm font-semibold truncate ${done ? "text-accent" : ""}`}>{h.name}</span>
          <span className="block text-xs text-sub truncate">{["Habit", when].filter(Boolean).join(" · ")}</span>
        </span>
      </button>
    );
  }
  const limit = h.direction === "at_most";
  const over = limit && h.count > h.target;
  const met = limit ? !over : h.count >= h.target;
  const unit = h.unit ? ` ${h.unit}` : "";
  return (
    <div className={`flex items-center gap-2 rounded-xl px-3 border ${compact ? "min-h-[40px]" : "min-h-[44px]"} ${met && !limit ? "border-accent-line bg-accent-soft" : over ? "border-[var(--amber-line)]" : "border-line bg-inset"}`}>
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-semibold truncate">{h.name}</span>
        <span className={`block text-xs truncate ${over ? "text-[var(--amber)]" : "text-sub"}`}>
          <span className="num">{h.count}</span>
          {limit ? ` of at most ${h.target}${unit}` : ` / ${h.target}${unit}`}
          {when ? ` · ${when}` : ""}
        </span>
      </span>
      <button type="button" aria-label={`One fewer for ${h.name}`} disabled={h.count === 0} onClick={() => onBump(-1)} className="w-9 h-9 rounded-full border border-line text-lg leading-none disabled:opacity-35">
        −
      </button>
      <button type="button" aria-label={`One more for ${h.name}`} onClick={() => onBump(1)} className="w-9 h-9 rounded-full border border-accent-line bg-accent-soft text-accent text-lg leading-none">
        +
      </button>
    </div>
  );
}

/** The phone's card for your habits (on the computer they sit in Today's plan). */
export function HabitsCard() {
  const { data, sample } = useDay();
  if (!data.habits.length) return null;
  return (
    <Card label="Your habits">
      <CardHead title="Habits" sample={sample} right={<Link href="/settings#habits" className="text-xs text-sub">Change</Link>} />
      <HabitRows compact />
    </Card>
  );
}

const MEAL_CHOICES: { state: MealState; label: string }[] = [
  { state: "home", label: "Home" },
  { state: "out", label: "Out" },
  { state: "skip", label: "Skipped" },
];

const DAY_LETTER = ["M", "T", "W", "T", "F", "S", "S"];

/** Prep weekdays as words: "Sunday", or "Sat, Sun". */
function prepDays(mask: number): string {
  const names = WEEKDAY_SHORT.filter((_, i) => mask & (1 << i));
  if (names.length === 1) return { Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday", Sat: "Saturday", Sun: "Sunday" }[names[0]] ?? names[0];
  return names.join(", ");
}

/**
 * Fuel: breakfast, lunch and dinner as home, out or skipped (a skipped meal counts neither way).
 * A day is green with no meals out and all three logged, amber with one out, orange with two or
 * more. The week counts meals out against your limit, if you set one in Settings.
 */
export function Fuel() {
  const { data, setMeal, toggleHabit, sample, save } = useDay();
  if (data.loadFailed) return null;
  const limit = data.mealsWeek.limit;
  const over = limit !== null && data.mealsWeek.out > limit;
  return (
    <Card label="Fuel">
      <CardHead
        title="Fuel · today"
        color="text-green"
        sample={sample}
        right={
          <span className={over ? "text-[var(--amber)]" : ""} title="Meals eaten out this week">
            <span className="num">{data.mealsWeek.out}</span>
            {limit !== null ? ` of ${limit}` : ""} out
          </span>
        }
      />
      {data.needsUpdate && <p className="text-xs text-[var(--amber)]">Logging meals needs Ember&apos;s database update 0009.</p>}
      <div className={`flex flex-col gap-1 ${data.needsUpdate ? "hidden" : ""}`}>
        {MEALS.map((m) => (
          <div key={m} className="flex items-center gap-2" role="group" aria-label={MEAL_LABEL[m]}>
            <span className="w-[72px] text-[13px] shrink-0">{MEAL_LABEL[m]}</span>
            {MEAL_CHOICES.map((c) => {
              const on = data.meals[m] === c.state;
              const look = on ? (c.state === "home" ? "bg-green text-[#06210f] border-transparent" : c.state === "out" ? "bg-accent text-[#1a0b06] border-transparent" : "bg-track border-transparent") : "border-line";
              return (
                <button key={c.state} type="button" aria-pressed={on} onClick={() => setMeal(m, c.state)} className={`flex-1 min-h-[30px] rounded-[10px] text-xs font-semibold border ${look}`}>
                  {c.label}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <div className="flex gap-1.5" role="img" aria-label="This week's meals: each day's frame is green with none out, amber with one, orange with two or more">
        {DAY_LETTER.map((l, i) => {
          const m = data.mealsDays[i];
          const r = m ? mealsResult(m) : null;
          const frame = !r || r.logged === 0 ? "1px dashed var(--line)" : r.out >= 2 ? "1.5px solid var(--accent)" : r.out === 1 ? "1.5px solid var(--amber)" : r.met ? "1.5px solid var(--green)" : "1px dashed var(--line)";
          const fill = !r ? "transparent" : r.out >= 2 ? "color-mix(in srgb, var(--accent) 14%, transparent)" : r.out === 1 ? "color-mix(in srgb, var(--amber) 14%, transparent)" : r.met ? "color-mix(in srgb, var(--green) 14%, transparent)" : "transparent";
          return (
            <span key={i} className="flex-1 flex flex-col items-center gap-0.5 min-w-0">
              <span className="w-full rounded-md p-[3px] flex flex-col gap-[2px]" style={{ border: frame, background: fill }}>
                {MEALS.map((k) => {
                  const st = m?.[k] ?? null;
                  return (
                    <span
                      key={k}
                      className="block w-full h-[5px] rounded-sm"
                      style={
                        st === "home" ? { background: "var(--green)" } : st === "out" ? { background: "var(--accent)" } : st === "skip" ? { background: "var(--track)" } : { border: "1px dashed var(--line)", height: 5 }
                      }
                    />
                  );
                })}
              </span>
              <span className={`text-[10px] leading-none ${i === data.weekToday ? "text-accent font-bold" : "text-sub"}`}>{l}</span>
            </span>
          );
        })}
      </div>
      <GoalStrip habitKey="meals" d={data} save={save} />
      {data.mealPrep ? (
        <div className="flex items-center gap-2 pt-1.5 border-t border-line">
          <span className="text-[13px] flex-1 min-w-0 truncate">{data.mealPrep.dueToday ? "Meal prep today" : `Meal prep · ${prepDays(data.mealPrep.days)}`}</span>
          {data.mealPrep.dueToday && (
            <button
              type="button"
              aria-pressed={data.mealPrep.done}
              onClick={() => toggleHabit(data.mealPrep!.habitId)}
              className={`min-h-8 px-3 rounded-[10px] text-xs font-semibold border ${data.mealPrep.done ? "bg-green text-[#06210f] border-transparent" : "border-line"}`}
            >
              {data.mealPrep.done ? "Done ✓" : "Mark done"}
            </button>
          )}
        </div>
      ) : (
        <Link href="/settings#habits" className="text-xs text-sub pt-1 border-t border-line">
          Set a meal-prep day in Settings
        </Link>
      )}
    </Card>
  );
}
