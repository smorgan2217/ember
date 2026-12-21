import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { addDays, buildDay, daysFrom, summarizeDay, weekGrid, weekOf } from "./build";
import type { CheckinRow, DayData, DayRaw, HabitRow, ItemRow, LogRow, MealRow, StreakKey, SummaryRow, TargetRow } from "./types";
import { goalProgress, type GoalRow } from "../goals";
import { buildPeople, type PeopleToday, type PersonRow, type ReachRow } from "../people";
import { cleanAreas, mondayOf, toReview, type Review, type ReviewRow, type ReviewsToday } from "../reviews";
import { buildExperimentToday, buildHistory, type ExperimentRow, type ExperimentToday, type PastExperiment, type SessionRow } from "../experiments";
import { STREAK_KEYS } from "./types";

const BASE_COLS = "id, card, kind, name, time_of_day, sort, active_from, retired_on";
const HABIT_COLS = `${BASE_COLS}, direction, unit, area, days`;
const MEAL_COLS = "meal, state, logged_at, undone_at";
export const EXP_COLS = "id, title, why, plan, status, start_day, end_day, lesson, change, parent_id, created_at";
const PERSON_COLS = "id, name, how, every_days, snoozed_until, sort, added_on";
export const REVIEW_COLS = "week_start, went_well, hard, try_next, ratings, saved_at, updated_at";
const SESSION_COLS = "experiment_id, day, enjoyment, note, logged_at, undone_at";
export const GOAL_COLS = "id, title, why, period, period_start, period_end, measure, habit_key, direction, target, sort, done_at";

type Q<T> = PromiseLike<{ data: T[] | null; error: { message: string; code?: string } | null }>;
/** Missing column or table: migration 0009 isn't applied yet. Ember keeps working without it. */
const notYet = (e: { code?: string } | null) => e?.code === "42703" || e?.code === "42P01" || e?.code === "PGRST205" || e?.code === "PGRST204";

/** Habits with the 0009 columns, or without them if that migration isn't applied yet. */
type Rows<T> = { data: T[] | null; error: { message: string } | null; missing?: boolean };
async function habitRows(make: (cols: string) => Q<HabitRow>): Promise<Rows<HabitRow>> {
  const first = await make(HABIT_COLS);
  if (!notYet(first.error)) return first;
  return { ...(await make(BASE_COLS)), missing: true };
}

/** Meals, or none if migration 0009 isn't applied yet. */
async function mealRows(q: Q<MealRow>): Promise<Rows<MealRow>> {
  const r = await q;
  return notYet(r.error) ? { data: [], error: null, missing: true } : r;
}
const PAGE = 1000; // Supabase returns at most this many rows per request

/** Reads every row of a query, a page at a time, so the API's row limit never cuts results short. */
async function readAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < PAGE) return out;
  }
}
const STREAK_DAYS = 400; // enough history for this year's streaks

/** Loads one person's day. Row rules limit every query to the signed-in person. */
export async function loadDay(supabase: SupabaseClient, day: string): Promise<DayData> {
  const yesterday = addDays(day, -1);
  const monday = weekOf(day).monday;
  const [habits, targets, logs, items, checkins, summaries, yTop, setting, meals, weekMeals, goals, goalsSetting, experiment, people, reviews, sessions] = await Promise.all([
    habitRows((cols) => supabase.from("habits").select(cols).lte("active_from", day) as unknown as Q<HabitRow>),
    supabase.from("habit_targets").select("habit_id, target, effective_from").lte("effective_from", day),
    supabase.from("log_entries").select("habit_id, value, undone_at").eq("day", day).is("undone_at", null),
    supabase.from("daily_items").select("position, text, done_at, list").eq("day", day),
    supabase.from("checkins").select("part, mood, note").eq("day", day),
    readAll<SummaryRow>((from, to) =>
      supabase.from("day_summaries").select("day, key, value, target, met").gte("day", addDays(day, -STREAK_DAYS)).lt("day", day).order("day", { ascending: false }).order("key").range(from, to),
    ),
    supabase.from("daily_items").select("text, done_at").eq("day", yesterday).eq("list", "top3"),
    supabase.from("settings").select("value").eq("key", "streaks").lte("effective_from", day).order("effective_from", { ascending: false }).limit(1).maybeSingle(),
    mealRows(supabase.from("meal_logs").select(MEAL_COLS).eq("day", day) as unknown as Q<MealRow>),
    mealRows(supabase.from("meal_logs").select(`${MEAL_COLS}, day`).gte("day", monday).lt("day", day).is("undone_at", null).limit(500) as unknown as Q<MealRow>),
    // Running periods; year goals show from setup on, before their year starts.
    supabase.from("goals").select(GOAL_COLS).is("removed_at", null).gte("period_end", day).or(`period_start.lte.${day},period.eq.year`).order("sort").order("created_at"),
    supabase.from("settings").select("value").eq("key", "habit_goals_on_today").lte("effective_from", day).order("effective_from", { ascending: false }).limit(1).maybeSingle(),
    loadExperimentToday(supabase),
    loadPeople(supabase, day),
    loadReviews(supabase, day),
    // Rated workout sessions today (none before 0011).
    supabase
      .from("experiment_sessions")
      .select("day")
      .eq("day", day)
      .is("undone_at", null)
      .then(({ data, error }) => (error ? [] : ((data ?? []) as { day: string }[]))),
  ]);
  const err = habits.error ?? targets.error ?? logs.error ?? items.error ?? checkins.error ?? yTop.error ?? setting.error ?? meals.error ?? weekMeals.error;
  if (err) throw new Error(`Could not load the day: ${err.message}`);

  const needsUpdate = Boolean(habits.missing || meals.missing);
  const chosen = Array.isArray(setting.data?.value) ? (setting.data.value as string[]).filter((k): k is StreakKey => STREAK_KEYS.includes(k as StreakKey)).slice(0, 3) : undefined;
  const built = buildDay(
    day,
    {
      habits: (habits.data ?? []) as HabitRow[],
      targets: (targets.data ?? []) as TargetRow[],
      logs: (logs.data ?? []) as LogRow[],
      items: (items.data ?? []) as ItemRow[],
      checkins: (checkins.data ?? []) as CheckinRow[],
      meals: meals.data ?? [],
      weekMeals: weekMeals.data ?? [],
      sessions,
    },
    {
      summaries: summaries.map((s) => ({ ...s, value: Number(s.value), target: Number(s.target) })),
      yesterdayTop: (yTop.data ?? []).map((t) => ({ text: t.text, done: Boolean(t.done_at) })),
      streakKeys: chosen,
    },
  );
  // Goals (0010): progress from the summaries and today's live results. Missing before 0010.
  if (goals.error && !notYet(goals.error)) throw new Error(`Could not load goals: ${goals.error.message}`);
  const goalRows = goals.error ? [] : ((goals.data ?? []) as GoalRow[]);
  const todayRows = summarizeDay(day, {
    habits: (habits.data ?? []) as HabitRow[],
    targets: (targets.data ?? []) as TargetRow[],
    logs: (logs.data ?? []) as LogRow[],
    items: (items.data ?? []) as ItemRow[],
    checkins: (checkins.data ?? []) as CheckinRow[],
    meals: meals.data ?? [],
    sessions,
  });
  const closedRows = summaries.map((s) => ({ ...s, value: Number(s.value), target: Number(s.target) }));
  const withGoals: DayData = {
    ...built,
    goals: goalRows.map((g) => goalProgress(g, day, closedRows, todayRows)),
    goalsOnToday: goalsSetting.error ? true : goalsSetting.data?.value !== false,
    ...(experiment ? { experiment } : {}),
    ...(people ? { people } : {}),
    ...(reviews ? { reviews } : {}),
  };
  return needsUpdate ? { ...withGoals, needsUpdate } : withGoals;
}

/** The running experiment (with its ratings) and the idea bank. Undefined before database update 0011. */
export async function loadExperimentToday(supabase: SupabaseClient): Promise<ExperimentToday | undefined> {
  const { data, error } = await supabase.from("experiments").select(EXP_COLS).in("status", ["idea", "running"]).is("removed_at", null).order("created_at");
  if (error) {
    if (notYet(error)) return undefined;
    throw new Error(`Could not load experiments: ${error.message}`);
  }
  const rows = (data ?? []) as ExperimentRow[];
  const run = rows.find((r) => r.status === "running");
  if (!run?.start_day) return buildExperimentToday(rows, []);
  const [sessions, parent] = await Promise.all([
    supabase.from("experiment_sessions").select(SESSION_COLS).eq("experiment_id", run.id).gte("day", run.start_day).lte("day", addDays(run.start_day, 6)),
    run.parent_id ? supabase.from("experiments").select(EXP_COLS).eq("id", run.parent_id).maybeSingle() : Promise.resolve({ data: null, error: null }),
  ]);
  if (sessions.error) throw new Error(`Could not load sessions: ${sessions.error.message}`);
  return buildExperimentToday(rows, (sessions.data ?? []) as SessionRow[], parent.data ? [parent.data as ExperimentRow] : []);
}

/** People and their last contacts (a year back covers the longest gap). Undefined before update 0012. */
export async function loadPeople(supabase: SupabaseClient, day: string): Promise<PeopleToday | undefined> {
  const { data, error } = await supabase.from("people").select(PERSON_COLS).is("removed_at", null).order("sort").order("created_at");
  if (error) {
    if (notYet(error)) return undefined;
    throw new Error(`Could not load people: ${error.message}`);
  }
  const rows = (data ?? []) as PersonRow[];
  if (!rows.length) return { list: [], weekCount: 0 };
  const reaches = await readAll<ReachRow>((from, to) =>
    supabase.from("reach_outs").select("person_id, day, logged_at, undone_at").is("undone_at", null).gte("day", addDays(day, -400)).lte("day", day).order("day").range(from, to),
  );
  return buildPeople(rows, reaches, day, weekOf(day).monday);
}

/** The life areas and the two reviews that can be open (this week's and last week's). Undefined before update 0012. */
export async function loadReviews(supabase: SupabaseClient, day: string): Promise<ReviewsToday | undefined> {
  const monday = mondayOf(day);
  const last = addDays(monday, -7);
  const [rows, areas] = await Promise.all([
    supabase.from("weekly_reviews").select(REVIEW_COLS).in("week_start", [monday, last]),
    supabase.from("settings").select("value").eq("key", "life_areas").lte("effective_from", day).order("effective_from", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (rows.error) {
    if (notYet(rows.error)) return undefined;
    throw new Error(`Could not load reviews: ${rows.error.message}`);
  }
  const list = ((rows.data ?? []) as ReviewRow[]).map(toReview);
  return {
    areas: cleanAreas(areas.error ? null : areas.data?.value),
    thisWeek: list.find((r) => r.weekStart === monday) ?? null,
    lastWeek: list.find((r) => r.weekStart === last) ?? null,
  };
}

/** One week's saved review, for Week's other weeks. Null if none (or before update 0012). */
export async function loadWeekReview(supabase: SupabaseClient, monday: string): Promise<Review | null> {
  const { data, error } = await supabase.from("weekly_reviews").select(REVIEW_COLS).eq("week_start", monday).maybeSingle();
  if (error || !data) return null;
  return toReview(data as ReviewRow);
}

export type YearData = {
  from: string;
  to: string;
  summaries: { day: string; key: string; met: boolean; value: number }[];
  names: Record<string, string>;
  reviews: Review[];
};

/**
 * The 2027 screen's year: each habit's day results (from day summaries) and the saved weekly
 * reviews. Before the year starts, the last 52 weeks are shown instead.
 */
export async function loadYear(supabase: SupabaseClient, today: string, year: number): Promise<YearData> {
  const started = today >= `${year}-01-01`;
  const from = started ? `${year}-01-01` : weekOf(addDays(today, -7 * 51)).monday;
  const to = started ? `${year}-12-31` : addDays(today, -1);
  const [summaries, habits, reviews] = await Promise.all([
    readAll<SummaryRow>((f, t) => supabase.from("day_summaries").select("day, key, value, target, met").gte("day", from).lte("day", to).neq("key", "day").order("day").order("key").range(f, t)),
    habitRows((cols) => supabase.from("habits").select(cols).in("card", ["custom", "mealprep"]) as unknown as Q<HabitRow>),
    supabase.from("weekly_reviews").select(REVIEW_COLS).order("week_start", { ascending: false }).limit(120),
  ]);
  const names: Record<string, string> = {};
  for (const h of (habits.data ?? []) as HabitRow[]) names[`h:${h.id}`] = h.card === "mealprep" ? "Meal prep" : h.name;
  return {
    from,
    to,
    summaries: summaries.map((r) => ({ day: r.day, key: r.key, met: r.met, value: Number(r.value) })),
    names,
    reviews: reviews.error ? [] : ((reviews.data ?? []) as ReviewRow[]).map(toReview),
  };
}

/** Finished experiments with their ratings, for the 2027 screen. Empty before database update 0011. */
export async function loadExperimentHistory(supabase: SupabaseClient): Promise<PastExperiment[]> {
  const { data, error } = await supabase.from("experiments").select(EXP_COLS).in("status", ["kept", "tweaked", "dropped"]).order("end_day", { ascending: false }).limit(200);
  if (error) {
    if (notYet(error)) return [];
    throw new Error(`Could not load experiments: ${error.message}`);
  }
  const rows = (data ?? []) as ExperimentRow[];
  if (!rows.length) return [];
  const sessions = await readAll<SessionRow>((from, to) =>
    supabase
      .from("experiment_sessions")
      .select(SESSION_COLS)
      .in(
        "experiment_id",
        rows.map((r) => r.id),
      )
      .is("undone_at", null)
      .order("day")
      .range(from, to),
  );
  return buildHistory(rows, sessions);
}

/** The habit grid for a week that isn't this one (from day summaries; row rules limit it to the person). */
export async function loadWeekGrid(supabase: SupabaseClient, monday: string, today: string): Promise<DayData["week"]> {
  const [rows, habits] = await Promise.all([
    readAll<SummaryRow>((from, to) =>
      supabase.from("day_summaries").select("day, key, value, target, met").gte("day", monday).lte("day", addDays(monday, 6)).order("day").order("key").range(from, to),
    ),
    habitRows((cols) => supabase.from("habits").select(cols).in("card", ["custom", "mealprep"]) as unknown as Q<HabitRow>),
  ]);
  return weekGrid(
    monday,
    today,
    rows.map((s) => ({ ...s, value: Number(s.value), target: Number(s.target) })),
    [],
    habits.data ?? [],
  );
}

/**
 * The day rollover. Writes a summary for every closed day (up to yesterday) that doesn't have one
 * yet, judged against the targets in force on that day. Runs with the secret key, because people
 * can read their summaries but not write them; callers must have checked the person with
 * requireUser() first, and every query here is limited to that person's user ID.
 * Safe to run again: existing summaries are never changed.
 */
export async function closePastDays(userId: string, today: string): Promise<void> {
  const db = createAdminClient();
  const yesterday = addDays(today, -1);

  const { data: last } = await db.from("day_summaries").select("day").eq("user_id", userId).eq("key", "day").order("day", { ascending: false }).limit(1).maybeSingle();
  let start: string;
  if (last) {
    start = addDays(last.day, 1);
  } else {
    // First run: from the first day anything was set up or recorded.
    const firsts = await Promise.all([
      db.from("habits").select("active_from").eq("user_id", userId).order("active_from").limit(1).maybeSingle(),
      db.from("daily_items").select("day").eq("user_id", userId).order("day").limit(1).maybeSingle(),
      db.from("checkins").select("day").eq("user_id", userId).order("day").limit(1).maybeSingle(),
    ]);
    const candidates = [firsts[0].data?.active_from, firsts[1].data?.day, firsts[2].data?.day].filter(Boolean) as string[];
    if (!candidates.length) return;
    start = candidates.sort()[0];
  }
  start = start < addDays(today, -STREAK_DAYS) ? addDays(today, -STREAK_DAYS) : start;
  if (start > yesterday) return;

  const [habits, targets] = await Promise.all([
    allHabits(db, userId, yesterday),
    readAll<TargetRow>((f, t) => db.from("habit_targets").select("habit_id, target, effective_from").eq("user_id", userId).lte("effective_from", yesterday).order("id").range(f, t)),
  ]);

  // Two weeks at a time, so no single read gets large; each batch saves its day markers last,
  // so a batch that fails part-way is simply done again next time.
  const days = daysFrom(start, yesterday);
  for (let i = 0; i < days.length; i += 14) {
    const batch = days.slice(i, i + 14);
    const first = batch[0];
    const last = batch[batch.length - 1];
    const [logs, items, checkins, meals, sessions] = await Promise.all([
      readAll<LogRow>((f, t) =>
        db.from("log_entries").select("habit_id, value, undone_at, day").eq("user_id", userId).gte("day", first).lte("day", last).is("undone_at", null).order("id").range(f, t),
      ),
      readAll<ItemRow>((f, t) => db.from("daily_items").select("position, text, done_at, list, day").eq("user_id", userId).gte("day", first).lte("day", last).order("id").range(f, t)),
      readAll<CheckinRow>((f, t) => db.from("checkins").select("part, mood, note, day").eq("user_id", userId).gte("day", first).lte("day", last).order("id").range(f, t)),
      allMeals(db, userId, first, last),
      allSessions(db, userId, first, last),
    ]);

    const rows: (SummaryRow & { user_id: string })[] = [];
    for (const d of batch) {
      const raw: DayRaw = {
        habits,
        targets,
        logs: logs.filter((l) => l.day === d),
        items: items.filter((it) => it.day === d),
        checkins: checkins.filter((c) => c.day === d),
        meals: meals.filter((m) => m.day === d),
        sessions: sessions.filter((x) => x.day === d),
      };
      for (const r of summarizeDay(d, raw)) rows.push({ ...r, user_id: userId });
    }
    const results = rows.filter((r) => r.key !== "day");
    const markers = rows.filter((r) => r.key === "day");
    for (const group of [results, markers]) {
      if (!group.length) continue;
      const { error } = await db.from("day_summaries").upsert(group, { onConflict: "user_id,day,key", ignoreDuplicates: true });
      if (error) throw new Error(`Could not save summaries: ${error.message}`);
    }
  }
}

type Admin = ReturnType<typeof createAdminClient>;

/** Every habit of one person up to a day (secret key; limited to that person). */
export async function allHabits(db: Admin, userId: string, upTo: string): Promise<HabitRow[]> {
  try {
    return await readAll<HabitRow>((f, t) => db.from("habits").select(HABIT_COLS).eq("user_id", userId).lte("active_from", upTo).order("id").range(f, t));
  } catch (e) {
    if (!/column/i.test(String((e as Error).message))) throw e;
    return readAll<HabitRow>((f, t) => db.from("habits").select(BASE_COLS).eq("user_id", userId).lte("active_from", upTo).order("id").range(f, t));
  }
}

/** One person's meals for a range of days (secret key; limited to that person). None before 0009. */
export async function allMeals(db: Admin, userId: string, from: string, to: string): Promise<MealRow[]> {
  try {
    return await readAll<MealRow>((f, t) => db.from("meal_logs").select(`${MEAL_COLS}, day`).eq("user_id", userId).gte("day", from).lte("day", to).order("id").range(f, t));
  } catch (e) {
    if (/meal_logs|relation|schema cache/i.test(String((e as Error).message))) return [];
    throw e;
  }
}

/** One person's rated workout sessions (not undone) for a range of days (secret key; limited to that person). None before 0011. */
export async function allSessions(db: Admin, userId: string, from: string, to: string): Promise<{ day: string }[]> {
  const { data, error } = await db.from("experiment_sessions").select("day").eq("user_id", userId).gte("day", from).lte("day", to).is("undone_at", null).limit(5000);
  if (error) {
    if (notYet(error)) return [];
    throw error;
  }
  return (data ?? []) as { day: string }[];
}

/** A past or future week's goals with their progress (row rules limit it to the person). None before 0010. */
export async function loadWeekGoals(supabase: SupabaseClient, monday: string, today: string): Promise<import("../goals").Goal[]> {
  const { data, error } = await supabase.from("goals").select(GOAL_COLS).is("removed_at", null).eq("period", "week").eq("period_start", monday).order("sort");
  if (error) return [];
  const rows = await readAll<SummaryRow>((from, to) =>
    supabase.from("day_summaries").select("day, key, value, target, met").gte("day", monday).lte("day", addDays(monday, 6)).order("day").order("key").range(from, to),
  ).catch(() => []);
  const closed = rows.map((s) => ({ ...s, value: Number(s.value), target: Number(s.target) }));
  return ((data ?? []) as GoalRow[]).map((g) => goalProgress(g, today, closed, []));
}
