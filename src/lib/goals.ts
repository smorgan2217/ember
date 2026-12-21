import { addDays, weekOf } from "./day-data/build";
import type { SummaryRow, WeekKey } from "./day-data/types";

/**
 * Goals (Sprint 3.3). A goal has a name, the want behind it, a period (this week, this month or
 * 2027) and a measure: a yes/no milestone, or a habit, counted as the days it was met or as a
 * running total (pages read, meals out), at least or at most. Progress comes from the day
 * summaries plus today's live results, so it always matches the habit data.
 */

export type GoalPeriod = "week" | "month" | "year";
export type GoalMeasure = "yesno" | "days" | "total";

export type GoalRow = {
  id: string;
  title: string;
  why: string;
  period: GoalPeriod;
  period_start: string;
  period_end: string;
  measure: GoalMeasure;
  habit_key: WeekKey | null;
  direction: "at_least" | "at_most";
  target: number;
  sort: number;
  done_at: string | null;
};

export type Goal = {
  id: string;
  title: string;
  why: string;
  period: GoalPeriod;
  periodStart: string;
  periodEnd: string;
  measure: GoalMeasure;
  habitKey: WeekKey | null;
  direction: "at_least" | "at_most";
  target: number;
  done: boolean;
  /** Days met, or the running total, so far in the period (1 or 0 for yes/no). */
  value: number;
  /** 0 to 1 toward the goal. For "at most", how much of the allowance is used. */
  pct: number;
  /** "At most" and already past it. */
  over: boolean;
  /** The period is over. */
  closed: boolean;
};

/** Year goals are for the dashboard's year: 2027, or the current year once 2027 has begun. */
export function goalYear(today: string): number {
  return Math.max(2027, Number(today.slice(0, 4)));
}

export function periodLabel(p: GoalPeriod, today: string): string {
  return p === "week" ? "This week" : p === "month" ? "This month" : String(goalYear(today));
}

/** The period a day falls in. A "year" goal is for the calendar year (2027 for the app's year). */
export function periodOf(period: GoalPeriod, day: string): { start: string; end: string } {
  if (period === "week") {
    const { monday } = weekOf(day);
    return { start: monday, end: addDays(monday, 6) };
  }
  const [y, m] = day.split("-").map(Number);
  if (period === "month") {
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const mm = String(m).padStart(2, "0");
    return { start: `${y}-${mm}-01`, end: `${y}-${mm}-${String(last).padStart(2, "0")}` };
  }
  const year = goalYear(day);
  return { start: `${year}-01-01`, end: `${year}-12-31` };
}

/**
 * Progress for a goal, from closed days' summaries and today's live results. Only days inside the
 * goal's period, and not after today, count.
 */
export function goalProgress(g: GoalRow, today: string, summaries: SummaryRow[], todayRows: SummaryRow[]): Goal {
  const closed = g.period_end < today;
  const target = Number(g.target);
  let value = 0;
  if (g.measure === "yesno") {
    value = g.done_at ? 1 : 0;
  } else if (g.habit_key) {
    const rows = [...summaries.filter((s) => s.day < today), ...todayRows.filter((s) => s.day === today)].filter(
      (s) => s.key === g.habit_key && s.day >= g.period_start && s.day <= g.period_end && s.day <= today,
    );
    value = g.measure === "days" ? rows.filter((s) => s.met).length : rows.reduce((n, s) => n + Number(s.value), 0);
  }
  const atMost = g.direction === "at_most" && g.measure !== "yesno";
  const goalTarget = g.measure === "yesno" ? 1 : target;
  const pct = goalTarget > 0 ? Math.min(1, value / goalTarget) : atMost ? (value > 0 ? 1 : 0) : 1;
  return {
    id: g.id,
    title: g.title,
    why: g.why,
    period: g.period,
    periodStart: g.period_start,
    periodEnd: g.period_end,
    measure: g.measure,
    habitKey: g.habit_key,
    direction: g.direction,
    target: goalTarget,
    done: g.measure === "yesno" ? Boolean(g.done_at) : atMost ? closed && value <= target : value >= target,
    value,
    pct,
    over: atMost && value > target,
    closed,
  };
}

/** How a goal reads in a line: "3 of 4 days", "38 of 100 pages", "1 of at most 3 meals out", "Done". */
export function goalLine(g: Goal, unit?: string | null): string {
  if (g.measure === "yesno") return g.done ? "Done" : "Not yet";
  const u = g.measure === "days" ? (g.target === 1 ? " day" : " days") : unit ? ` ${unit}` : "";
  return g.direction === "at_most" ? `${g.value} of at most ${g.target}${u}` : `${g.value} of ${g.target}${u}`;
}

const WORDS: [RegExp, WeekKey][] = [
  [/\b(water|glass|glasses|hydrat)/i, "water"],
  [/\b(supplement|vitamin|pill)/i, "supplements"],
  [/\b(grateful|gratitude|thankful)/i, "gratitude"],
  [/\b(check[- ]?in|mood)/i, "checkin"],
  [/\b(top ?3|top three|priorit)/i, "top3"],
  [/\b(eat|eating|ate|meal|meals|restaurant|takeout|take-out|cook)/i, "meals"],
  [/\b(workout|workouts|work out|gym|exercise|lift|lifting|train|training|run|runs|ride|rides)/i, "workout"],
];

/**
 * Suggests the habit a new goal is about, from its words: one of your own habits whose name appears
 * in it, or one of the fixed groups. The person confirms or changes it.
 */
export function suggestHabit(title: string, own: { key: WeekKey; name: string }[]): WeekKey | null {
  const t = title.toLowerCase();
  const mine = own
    .filter((h) => {
      const words = h.name.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3);
      return words.some((w) => new RegExp(`\\b${w}`).test(t));
    })
    .sort((a, b) => b.name.length - a.name.length)[0];
  if (mine) return mine.key;
  for (const [re, key] of WORDS) if (re.test(t)) return key;
  return null;
}

/** Order goals for a list: open ones first by sort, then done ones. */
export function sortGoals(goals: Goal[]): Goal[] {
  return [...goals].sort((a, b) => Number(a.done) - Number(b.done));
}
