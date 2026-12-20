import type { DayData, DayRaw, HabitRow, StreakKey, SummaryRow, TargetRow } from "./types";
import { DEFAULT_STREAKS } from "./types";

/** Is a habit in use on this day? (Added on or before it, and not retired by it.) */
export function activeOn(h: Pick<HabitRow, "active_from" | "retired_on">, day: string): boolean {
  return h.active_from <= day && (h.retired_on === null || h.retired_on > day);
}

/** The target in force on a day: the newest one that took effect on or before it. */
export function targetOn(targets: TargetRow[], habitId: string, day: string): number | null {
  let best: TargetRow | null = null;
  for (const t of targets) {
    if (t.habit_id !== habitId || t.effective_from > day) continue;
    if (!best || t.effective_from > best.effective_from) best = t;
  }
  return best ? Number(best.target) : null;
}

const listOf = (raw: DayRaw, list: "top3" | "gratitude") => raw.items.filter((i) => (i.list ?? "top3") === list);

/**
 * The day's results per habit group, judged against what was in force that day.
 * A group with nothing set up that day gets no row. The 'day' row marks the day as summarized.
 */
export function summarizeDay(day: string, raw: DayRaw): SummaryRow[] {
  const rows: SummaryRow[] = [{ day, key: "day", value: 0, target: 0, met: true }];
  const active = raw.habits.filter((h) => activeOn(h, day));
  const total = (habitId: string) => raw.logs.filter((l) => l.habit_id === habitId && !l.undone_at).reduce((s, l) => s + Number(l.value), 0);

  const water = active.find((h) => h.card === "water");
  const waterTarget = water ? targetOn(raw.targets, water.id, day) : null;
  if (water && waterTarget) {
    const v = total(water.id);
    rows.push({ day, key: "water", value: v, target: waterTarget, met: v >= waterTarget });
  }

  const supps = active.filter((h) => h.card === "supplements");
  if (supps.length) {
    const taken = supps.filter((h) => total(h.id) > 0).length;
    rows.push({ day, key: "supplements", value: taken, target: supps.length, met: taken === supps.length });
  }

  const grat = active.find((h) => h.card === "gratitude");
  const gratTarget = grat ? targetOn(raw.targets, grat.id, day) : null;
  if (grat && gratTarget) {
    const n = listOf(raw, "gratitude").filter((i) => i.text.trim()).length;
    rows.push({ day, key: "gratitude", value: n, target: gratTarget, met: n >= gratTarget });
  }

  if (raw.checkins.length) {
    rows.push({ day, key: "checkin", value: raw.checkins.length, target: 1, met: true });
  }

  const top = listOf(raw, "top3").filter((i) => i.text.trim());
  if (top.length) {
    const done = top.filter((i) => i.done_at).length;
    rows.push({ day, key: "top3", value: done, target: top.length, met: done === top.length });
  }
  return rows;
}

/** Days between two calendar days, inclusive, as YYYY-MM-DD. */
export function daysFrom(from: string, to: string): string[] {
  const out: string[] = [];
  const d = new Date(`${from}T12:00:00Z`);
  const end = new Date(`${to}T12:00:00Z`);
  while (d <= end) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/**
 * Current and best streak for one group. `metByDay` holds closed days' results (a missing day
 * counts as missed). Today counts only once it is met; until then the streak ending yesterday
 * is still alive.
 */
export function streak(metByDay: Map<string, boolean>, today: string, todayMet: boolean): { current: number; best: number } {
  let current = 0;
  for (let d = addDays(today, -1); metByDay.get(d); d = addDays(d, -1)) current++;
  if (todayMet) current++;

  const days = [...metByDay.keys()].filter((d) => d < today).sort();
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of days) {
    const met = metByDay.get(d);
    run = met && prev && addDays(prev, 1) === d ? run + 1 : met ? 1 : 0;
    prev = met ? d : null;
    best = Math.max(best, run);
  }
  return { current, best: Math.max(best, current) };
}

/** Monday (YYYY-MM-DD) of the week a day is in, and the day's index (0 = Monday). */
export function weekOf(day: string): { monday: string; index: number } {
  const dow = new Date(`${day}T12:00:00Z`).getUTCDay(); // 0 = Sunday
  const index = (dow + 6) % 7;
  return { monday: addDays(day, -index), index };
}

/**
 * Builds the day's state from today's raw rows plus past summaries (for streaks and the week),
 * yesterday's top three (for carrying over), and the chosen streaks.
 */
export function buildDay(
  day: string,
  raw: DayRaw,
  extra: { summaries?: SummaryRow[]; yesterdayTop?: { text: string; done: boolean }[]; streakKeys?: StreakKey[] } = {},
): DayData {
  const active = raw.habits.filter((h) => activeOn(h, day)).sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));
  const total = (habitId: string) => raw.logs.filter((l) => l.habit_id === habitId && !l.undone_at).reduce((s, l) => s + Number(l.value), 0);

  const w = active.find((h) => h.card === "water");
  const target = w ? targetOn(raw.targets, w.id, day) : null;
  const grat = active.find((h) => h.card === "gratitude");
  const top = listOf(raw, "top3");
  const today = summarizeDay(day, raw);
  const todayMet = (k: StreakKey) => today.find((r) => r.key === k)?.met ?? false;

  const summaries = extra.summaries ?? [];
  const keys = extra.streakKeys?.length ? extra.streakKeys : DEFAULT_STREAKS;
  const byKey = (k: StreakKey) => new Map(summaries.filter((s) => s.key === k).map((s) => [s.day, s.met]));

  const { monday, index } = weekOf(day);
  const groups: StreakKey[] = ["water", "supplements", "gratitude", "checkin", "top3"];
  const week = groups
    .map((key) => ({ key, days: Array.from({ length: 7 }, (_, i) => weekCell(key, addDays(monday, i), day, today, summaries)) }))
    .filter((r) => r.days.some((d) => d !== null));

  const todayTexts = new Set(top.map((t) => t.text.trim().toLowerCase()).filter(Boolean));
  return {
    day,
    water: w && target ? { habitId: w.id, name: w.name, target, count: total(w.id) } : null,
    supplements: active
      .filter((h) => h.card === "supplements")
      .map((h) => ({ habitId: h.id, name: h.name, timeOfDay: h.time_of_day, taken: total(h.id) > 0 })),
    top3: ([1, 2, 3] as const).map((position) => {
      const it = top.find((i) => i.position === position);
      return { position, text: it?.text ?? "", done: Boolean(it?.done_at) };
    }),
    gratitude: {
      target: grat ? targetOn(raw.targets, grat.id, day) : null,
      entries: listOf(raw, "gratitude")
        .filter((i) => i.text.trim())
        .sort((a, b) => a.position - b.position)
        .map((i) => ({ position: i.position, text: i.text })),
    },
    checkins: [...raw.checkins].sort((a, b) => ["morning", "afternoon", "evening"].indexOf(a.part) - ["morning", "afternoon", "evening"].indexOf(b.part)),
    carryOver: (extra.yesterdayTop ?? []).filter((t) => t.text.trim() && !t.done && !todayTexts.has(t.text.trim().toLowerCase())).map((t) => t.text),
    streaks: keys.map((key) => ({ key, ...streak(byKey(key), day, todayMet(key)) })),
    week,
    weekToday: index,
  };
}

/**
 * The habit grid for any week (Monday first), from day summaries, for the Week view. Today's
 * squares come from today's live rows when the week includes today; future days are empty.
 */
export function weekGrid(monday: string, today: string, summaries: SummaryRow[], todayRows: SummaryRow[] = []): DayData["week"] {
  const groups: StreakKey[] = ["water", "supplements", "gratitude", "checkin", "top3"];
  return groups
    .map((key) => ({ key, days: Array.from({ length: 7 }, (_, i) => weekCell(key, addDays(monday, i), today, todayRows, summaries)) }))
    .filter((r) => r.days.some((d) => d !== null));
}

/**
 * One square of the week: met, partly done, missed, or nothing (a future day, or the habit wasn't
 * set up). A day with no check-in counts as missed once check-ins have started.
 */
function weekCell(key: StreakKey, d: string, day: string, today: SummaryRow[], summaries: SummaryRow[]): DayData["week"][number]["days"][number] {
  if (d > day) return null;
  const row = d === day ? today.find((r) => r.key === key) : summaries.find((s) => s.day === d && s.key === key);
  if (row) return row.met ? "met" : row.value > 0 ? "part" : d === day ? null : "missed"; // today isn't over yet
  if (d === day) return null;
  const summarized = summaries.some((s) => s.day === d && s.key === "day");
  if (key === "checkin" && summarized && summaries.some((s) => s.key === "checkin" && s.day < d)) return "missed";
  return null;
}

/** How many of today's habits are met, out of how many: water, each supplement, each top-three item with text, gratitude, a check-in. */
export function dayProgress(d: DayData): { done: number; total: number } {
  let done = 0;
  let total = 0;
  if (d.water) {
    total++;
    if (d.water.count >= d.water.target) done++;
  }
  for (const s of d.supplements) {
    total++;
    if (s.taken) done++;
  }
  for (const t of d.top3) {
    if (!t.text.trim()) continue;
    total++;
    if (t.done) done++;
  }
  if (d.gratitude.target) {
    total++;
    if (d.gratitude.entries.length >= d.gratitude.target) done++;
  }
  if (d.checkins.length > 0 || d.water || d.supplements.length) {
    total++;
    if (d.checkins.length > 0) done++;
  }
  return { done, total };
}

/** A day with nothing set up. `loadFailed` marks one shown because loading failed. */
export function emptyDay(day: string, loadFailed = false): DayData {
  return {
    day,
    water: null,
    supplements: [],
    top3: ([1, 2, 3] as const).map((position) => ({ position, text: "", done: false })),
    gratitude: { target: null, entries: [] },
    checkins: [],
    carryOver: [],
    streaks: DEFAULT_STREAKS.map((key) => ({ key, current: 0, best: 0 })),
    week: [],
    weekToday: weekOf(day).index,
    ...(loadFailed ? { loadFailed } : {}),
  };
}

/** Was each habit group met on the day shown? Used to carry streaks over when the device starts a new day. */
function metOnDay(d: DayData): Partial<Record<StreakKey, "met" | "part" | "missed">> {
  const mark = (met: boolean, some: boolean) => (met ? "met" : some ? "part" : "missed");
  const out: Partial<Record<StreakKey, "met" | "part" | "missed">> = {};
  if (d.water) out.water = mark(d.water.count >= d.water.target, d.water.count > 0);
  if (d.supplements.length) {
    const n = d.supplements.filter((s) => s.taken).length;
    out.supplements = mark(n === d.supplements.length, n > 0);
  }
  if (d.gratitude.target) out.gratitude = mark(d.gratitude.entries.length >= d.gratitude.target, d.gratitude.entries.length > 0);
  if (d.checkins.length) out.checkin = "met";
  const top = d.top3.filter((t) => t.text.trim());
  if (top.length) {
    const n = top.filter((t) => t.done).length;
    out.top3 = mark(n === top.length, n > 0);
  }
  return out;
}

/**
 * Starts the next day on the device, for when midnight passes without a connection: today's logs
 * start empty with the same habits and goals, unfinished top-three items become carry-overs,
 * and streaks and the week move on as best the device can tell. The server's day replaces this
 * as soon as the connection is back.
 */
export function rollDay(d: DayData, next: string): DayData {
  if (next <= d.day) return d;
  const results = metOnDay(d);
  const gap = daysFrom(d.day, next).length - 1; // 1 normally; more if the device slept through days
  const { index } = weekOf(next);
  const sameWeek = weekOf(d.day).monday === weekOf(next).monday;
  return {
    ...d,
    day: next,
    loadFailed: undefined,
    water: d.water ? { ...d.water, count: 0 } : null,
    supplements: d.supplements.map((s) => ({ ...s, taken: false })),
    top3: d.top3.map((t) => ({ ...t, text: "", done: false })),
    gratitude: { ...d.gratitude, entries: [] },
    checkins: [],
    carryOver: gap === 1 ? d.top3.filter((t) => t.text.trim() && !t.done).map((t) => t.text) : [],
    streaks: d.streaks.map((s) => {
      const alive = gap === 1 && results[s.key] === "met";
      return { ...s, current: alive ? s.current : 0, best: s.best };
    }),
    week: d.week.map((r) => {
      if (!sameWeek) return { ...r, days: r.days.map(() => null) };
      const days = [...r.days];
      const done = results[r.key];
      days[d.weekToday] = done ?? (days[d.weekToday] === null ? null : days[d.weekToday]);
      return { ...r, days };
    }),
    weekToday: index,
  };
}
