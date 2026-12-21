/** The 2027 screen's habit year: a map of days per habit and the longest runs (records). */

export type DayResult = { day: string; key: string; met: boolean; value: number };
export type Cell = "met" | "part" | "missed" | null;

const ms = (d: string) => Date.parse(`${d}T12:00:00Z`);
export const addDaysTo = (day: string, n: number) => new Date(ms(day) + n * 86_400_000).toISOString().slice(0, 10);

/** Weeks (Monday first) covering from..to, each a list of seven days; days outside the range are null. */
export function weeksOf(from: string, to: string): (string | null)[][] {
  const wd = (new Date(ms(from)).getUTCDay() + 6) % 7;
  let monday = addDaysTo(from, -wd);
  const out: (string | null)[][] = [];
  while (monday <= to) {
    out.push(Array.from({ length: 7 }, (_, i) => {
      const d = addDaysTo(monday, i);
      return d < from || d > to ? null : d;
    }));
    monday = addDaysTo(monday, 7);
  }
  return out;
}

/** One habit's result for each day: met, partly (something logged), missed, or none recorded. */
export function cellsFor(key: string, rows: DayResult[]): Map<string, Cell> {
  const m = new Map<string, Cell>();
  for (const r of rows) if (r.key === key) m.set(r.day, r.met ? "met" : r.value > 0 ? "part" : "missed");
  return m;
}

/** The habits that have any results in the range, in a steady order (fixed groups first). */
export function keysIn(rows: DayResult[]): string[] {
  const order = ["water", "supplements", "gratitude", "checkin", "top3", "meals", "workout"];
  const keys = [...new Set(rows.map((r) => r.key))].filter((k) => k !== "day");
  return keys.sort((a, b) => {
    const ia = order.indexOf(a);
    const ib = order.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
  });
}

/** The longest run of met days in a row for a habit (days with no result break the run). */
export function longestRun(key: string, rows: DayResult[]): number {
  const met = rows
    .filter((r) => r.key === key && r.met)
    .map((r) => r.day)
    .sort();
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of met) {
    run = prev && addDaysTo(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

/** The habits' best runs, longest first. */
export function records(rows: DayResult[], limit = 4): { key: string; days: number }[] {
  return keysIn(rows)
    .filter((key) => key !== "workout") // workouts aren't daily, so a run of days isn't a record
    .map((key) => ({ key, days: longestRun(key, rows) }))
    .filter((r) => r.days > 0)
    .sort((a, b) => b.days - a.days)
    .slice(0, limit);
}
