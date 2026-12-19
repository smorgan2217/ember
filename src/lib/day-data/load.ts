import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { buildDay } from "./build";
import type { DayData, HabitRow, ItemRow, LogRow, TargetRow } from "./types";

/** Loads one person's day. Row rules limit every query to the signed-in person. */
export async function loadDay(supabase: SupabaseClient, day: string): Promise<DayData> {
  const [habits, targets, logs, items] = await Promise.all([
    supabase.from("habits").select("id, card, name, time_of_day, sort, active_from, retired_on").lte("active_from", day),
    supabase.from("habit_targets").select("habit_id, target, effective_from").lte("effective_from", day),
    supabase.from("log_entries").select("habit_id, value, undone_at").eq("day", day).is("undone_at", null),
    supabase.from("daily_items").select("position, text, done_at").eq("day", day).eq("list", "top3"),
  ]);
  const err = habits.error ?? targets.error ?? logs.error ?? items.error;
  if (err) throw new Error(`Could not load the day: ${err.message}`);
  return buildDay(day, (habits.data ?? []) as HabitRow[], (targets.data ?? []) as TargetRow[], (logs.data ?? []) as LogRow[], (items.data ?? []) as ItemRow[]);
}
