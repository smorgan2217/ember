import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { addDays, buildDay, daysFrom, summarizeDay, weekGrid } from "./build";
import type { CheckinRow, DayData, DayRaw, HabitRow, ItemRow, LogRow, StreakKey, SummaryRow, TargetRow } from "./types";
import { STREAK_KEYS } from "./types";

const HABIT_COLS = "id, card, name, time_of_day, sort, active_from, retired_on";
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
  const [habits, targets, logs, items, checkins, summaries, yTop, setting] = await Promise.all([
    supabase.from("habits").select(HABIT_COLS).lte("active_from", day),
    supabase.from("habit_targets").select("habit_id, target, effective_from").lte("effective_from", day),
    supabase.from("log_entries").select("habit_id, value, undone_at").eq("day", day).is("undone_at", null),
    supabase.from("daily_items").select("position, text, done_at, list").eq("day", day),
    supabase.from("checkins").select("part, mood, note").eq("day", day),
    readAll<SummaryRow>((from, to) =>
      supabase.from("day_summaries").select("day, key, value, target, met").gte("day", addDays(day, -STREAK_DAYS)).lt("day", day).order("day", { ascending: false }).order("key").range(from, to),
    ),
    supabase.from("daily_items").select("text, done_at").eq("day", yesterday).eq("list", "top3"),
    supabase.from("settings").select("value").eq("key", "streaks").lte("effective_from", day).order("effective_from", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const err = habits.error ?? targets.error ?? logs.error ?? items.error ?? checkins.error ?? yTop.error ?? setting.error;
  if (err) throw new Error(`Could not load the day: ${err.message}`);

  const chosen = Array.isArray(setting.data?.value) ? (setting.data.value as string[]).filter((k): k is StreakKey => STREAK_KEYS.includes(k as StreakKey)).slice(0, 3) : undefined;
  return buildDay(
    day,
    {
      habits: (habits.data ?? []) as HabitRow[],
      targets: (targets.data ?? []) as TargetRow[],
      logs: (logs.data ?? []) as LogRow[],
      items: (items.data ?? []) as ItemRow[],
      checkins: (checkins.data ?? []) as CheckinRow[],
    },
    {
      summaries: summaries.map((s) => ({ ...s, value: Number(s.value), target: Number(s.target) })),
      yesterdayTop: (yTop.data ?? []).map((t) => ({ text: t.text, done: Boolean(t.done_at) })),
      streakKeys: chosen,
    },
  );
}

/** The habit grid for a week that isn't this one (from day summaries; row rules limit it to the person). */
export async function loadWeekGrid(supabase: SupabaseClient, monday: string, today: string): Promise<DayData["week"]> {
  const rows = await readAll<SummaryRow>((from, to) =>
    supabase.from("day_summaries").select("day, key, value, target, met").gte("day", monday).lte("day", addDays(monday, 6)).order("day").order("key").range(from, to),
  );
  return weekGrid(monday, today, rows.map((s) => ({ ...s, value: Number(s.value), target: Number(s.target) })));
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
    readAll<HabitRow>((f, t) => db.from("habits").select(HABIT_COLS).eq("user_id", userId).lte("active_from", yesterday).order("id").range(f, t)),
    readAll<TargetRow>((f, t) => db.from("habit_targets").select("habit_id, target, effective_from").eq("user_id", userId).lte("effective_from", yesterday).order("id").range(f, t)),
  ]);

  // Two weeks at a time, so no single read gets large; each batch saves its day markers last,
  // so a batch that fails part-way is simply done again next time.
  const days = daysFrom(start, yesterday);
  for (let i = 0; i < days.length; i += 14) {
    const batch = days.slice(i, i + 14);
    const first = batch[0];
    const last = batch[batch.length - 1];
    const [logs, items, checkins] = await Promise.all([
      readAll<LogRow>((f, t) =>
        db.from("log_entries").select("habit_id, value, undone_at, day").eq("user_id", userId).gte("day", first).lte("day", last).is("undone_at", null).order("id").range(f, t),
      ),
      readAll<ItemRow>((f, t) => db.from("daily_items").select("position, text, done_at, list, day").eq("user_id", userId).gte("day", first).lte("day", last).order("id").range(f, t)),
      readAll<CheckinRow>((f, t) => db.from("checkins").select("part, mood, note, day").eq("user_id", userId).gte("day", first).lte("day", last).order("id").range(f, t)),
    ]);

    const rows: (SummaryRow & { user_id: string })[] = [];
    for (const d of batch) {
      const raw: DayRaw = {
        habits,
        targets,
        logs: logs.filter((l) => l.day === d),
        items: items.filter((it) => it.day === d),
        checkins: checkins.filter((c) => c.day === d),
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
