"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dayKey } from "@/lib/day";
import { loadDay } from "@/lib/day-data/load";
import type { DayData, WeekKey } from "@/lib/day-data/types";
import { periodOf, type GoalMeasure, type GoalPeriod } from "@/lib/goals";

/**
 * Goals (Sprint 3.3). Every action works on the signed-in person's own goals (row rules) and
 * returns the day as saved. A goal from a period that is over can't change (the database refuses).
 */

type Result = { ok: true; day: DayData } | { ok: false; error: string; day?: DayData };
type Db = Awaited<ReturnType<typeof createClient>>;

const NEEDS_0010 = "Ember's database needs update 0010 for goals. Apply it in Supabase, then try again.";
const missing = (e: unknown) => ["42703", "PGRST204", "42P01", "PGRST205"].includes((e as { code?: string } | null)?.code ?? "") || /settings_key_check/.test(String((e as { message?: string } | null)?.message ?? ""));
const over = (e: unknown) => /over is kept|period that is over|stays removed/i.test(String((e as { message?: string } | null)?.message ?? ""));
const days = (start: string, end: string) => Math.round((Date.parse(`${end}T12:00:00Z`) - Date.parse(`${start}T12:00:00Z`)) / 86_400_000) + 1;
/** The number must make sense for the goal: 1 or more for "at least", and no more days than the period has. */
function targetProblem(measure: GoalMeasure, direction: string, t: number, start: string, end: string): string | null {
  if (measure === "yesno") return null;
  if (!Number.isFinite(t) || t < 0 || t > 100000) return "Choose a number.";
  if (direction === "at_least" && t < 1) return "An \"at least\" goal needs 1 or more.";
  if (measure === "days" && t > days(start, end)) return `That period has ${days(start, end)} days.`;
  return null;
}
const clean = (s: string, max: number) => s.replace(/\s+/g, " ").trim().slice(0, max);
const FIXED_KEYS = ["water", "supplements", "gratitude", "checkin", "top3", "meals", "workout"];
const isKey = (k: unknown): k is WeekKey => typeof k === "string" && (FIXED_KEYS.includes(k) || /^h:[0-9a-f-]{36}$/.test(k));

async function run(work: (sb: Db, day: string) => Promise<string | void>): Promise<Result> {
  await requireUser();
  const sb = await createClient();
  const day = dayKey();
  try {
    const problem = await work(sb, day);
    const fresh = await loadDay(sb, day);
    revalidatePath("/", "layout");
    return problem ? { ok: false, error: problem, day: fresh } : { ok: true, day: fresh };
  } catch (e) {
    if (/goals_habit_key_check/.test(String((e as { message?: string } | null)?.message ?? ""))) return { ok: false, error: "Ember's database needs update 0013 for workout goals. Apply it in Supabase, then try again." };
    if (missing(e)) return { ok: false, error: NEEDS_0010 };
    if (over(e)) return { ok: false, error: "That goal's period is over, so it's kept as it was." };
    return { ok: false, error: "That didn't save. Check your connection and try again." };
  }
}

export type GoalInput = {
  title: string;
  why: string;
  period: GoalPeriod;
  measure: GoalMeasure;
  habitKey: WeekKey | null;
  direction: "at_least" | "at_most";
  target: number;
};

function check(g: GoalInput): string | null {
  if (!clean(g.title, 80)) return "Name the goal.";
  if (!["week", "month", "year"].includes(g.period)) return "Pick this week, this month or the year.";
  if (!["yesno", "days", "total"].includes(g.measure)) return "Pick how it's measured.";
  if (g.measure !== "yesno" && !isKey(g.habitKey)) return "Pick the habit it's measured by.";
  if (g.direction !== "at_least" && g.direction !== "at_most") return "Pick at least or at most.";
  return null;
}

/** Adds a goal for this week, this month or the year. */
export async function addGoal(g: GoalInput): Promise<Result> {
  return run(async (sb, day) => {
    const bad = check(g);
    if (bad) return bad;
    const { start, end } = periodOf(g.period, day);
    const badTarget = targetProblem(g.measure, g.direction, Math.round(Number(g.target)), start, end);
    if (badTarget) return badTarget;
    if (g.habitKey?.startsWith("h:")) {
      const { data: h } = await sb.from("habits").select("id").eq("id", g.habitKey.slice(2)).in("card", ["custom", "mealprep"]).maybeSingle();
      if (!h) return "That habit wasn't found.";
    }
    const { count } = await sb.from("goals").select("id", { count: "exact", head: true }).eq("period_start", start).eq("period", g.period).is("removed_at", null);
    if ((count ?? 0) >= 12) return "That's plenty of goals for one period (12).";
    const { error } = await sb.from("goals").insert({
      title: clean(g.title, 80),
      why: clean(g.why, 200),
      period: g.period,
      period_start: start,
      period_end: end,
      measure: g.measure,
      habit_key: g.measure === "yesno" ? null : g.habitKey,
      direction: g.measure === "yesno" ? "at_least" : g.direction,
      target: g.measure === "yesno" ? 1 : Math.round(Number(g.target)),
      sort: (count ?? 0) + 1,
    });
    if (error) throw error;
  });
}

/** Changes a goal's name, want or number while its period runs. How it's measured stays. */
export async function updateGoal(id: string, change: { title?: string; why?: string; target?: number }): Promise<Result> {
  return run(async (sb) => {
    const fields: Record<string, unknown> = {};
    if (change.title !== undefined) {
      const t = clean(change.title, 80);
      if (!t) return "Name the goal.";
      fields.title = t;
    }
    if (change.why !== undefined) fields.why = clean(change.why, 200);
    if (change.target !== undefined) {
      const t = Math.round(Number(change.target));
      const { data: g, error } = await sb.from("goals").select("measure, direction, period_start, period_end").eq("id", id).maybeSingle();
      if (error) throw error;
      if (!g) return "That goal wasn't found.";
      const bad = targetProblem(g.measure as GoalMeasure, g.direction, t, g.period_start, g.period_end);
      if (bad) return bad;
      fields.target = t;
    }
    if (!Object.keys(fields).length) return;
    const { error } = await sb.from("goals").update(fields).eq("id", id).is("removed_at", null);
    if (error) throw error;
  });
}

/** Ticks or unticks a yes/no goal. */
export async function setGoalDone(id: string, done: boolean): Promise<Result> {
  return run(async (sb) => {
    const { error } = await sb.from("goals").update({ done_at: done ? new Date().toISOString() : null }).eq("id", id).eq("measure", "yesno").is("removed_at", null);
    if (error) throw error;
  });
}

/** Removes a goal from a running period. (A goal from a period that is over stays.) */
export async function removeGoal(id: string): Promise<Result> {
  return run(async (sb) => {
    const { error } = await sb.from("goals").update({ removed_at: new Date().toISOString() }).eq("id", id).is("removed_at", null);
    if (error) throw error;
  });
}

/** Whether a habit's goal also shows inside that habit's card on Today. */
export async function setGoalsOnToday(on: boolean): Promise<Result> {
  return run(async (sb, day) => {
    const { data: same } = await sb.from("settings").select("id").eq("key", "habit_goals_on_today").eq("effective_from", day).maybeSingle();
    const { error } = same
      ? await sb.from("settings").update({ value: on }).eq("id", same.id)
      : await sb.from("settings").insert({ key: "habit_goals_on_today", value: on, effective_from: day });
    if (error) throw error;
  });
}
