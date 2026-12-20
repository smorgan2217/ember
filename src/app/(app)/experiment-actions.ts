"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dayKey } from "@/lib/day";
import { loadDay } from "@/lib/day-data/load";
import type { DayData } from "@/lib/day-data/types";
import { dayNumber, IDEA_LIMIT, RUN_DAYS } from "@/lib/experiments";

type Db = Awaited<ReturnType<typeof createClient>>;
type Result = { ok: true; day: DayData } | { ok: false; error: string; day?: DayData };

const NEEDS_0011 = "Ember's database needs update 0011 for workout experiments. Apply it in Supabase, then try again.";
const missing = (e: unknown) => ["42703", "PGRST204", "42P01", "PGRST205"].includes((e as { code?: string } | null)?.code ?? "");
const message = (e: unknown) => String((e as { message?: string } | null)?.message ?? "");
const clean = (s: unknown, max: number) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, max) : "");
const isUuid = (s: unknown) => typeof s === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);

/** Known refusals from the database's rules, in plain words. */
function explain(e: unknown): string | null {
  const m = message(e);
  if (/finished experiment is kept/.test(m)) return "That experiment is finished, so it's kept as it was.";
  if (/holds 15 ideas/.test(m)) return `The idea bank holds ${IDEA_LIMIT} ideas. Remove one to add another.`;
  if (/comes on day 7/.test(m)) return "Keep or tweak comes on day 7.";
  if (/experiments_one_follow_up/.test(m)) return "That tweak's next run has already started.";
  if (/experiments_one_running|duplicate key/.test(m)) return "One experiment runs at a time. Finish the current one first.";
  if (/isn't running/.test(m)) return "That experiment isn't running.";
  if (/removed idea stays removed/.test(m)) return "That idea was removed.";
  return null;
}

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
    if (missing(e)) return { ok: false, error: NEEDS_0011 };
    const known = explain(e);
    if (known) return { ok: false, error: known };
    return { ok: false, error: "That didn't save. Check your connection and try again." };
  }
}

export type IdeaInput = { title: string; why: string; plan: string };

/** Adds an idea to the bank (up to 15). With `start`, it starts today if nothing is running. */
export async function addIdea(input: IdeaInput, start = false): Promise<Result> {
  return run(async (sb) => {
    const title = clean(input?.title, 80);
    if (!title) return "Name the idea.";
    const { count, error: cErr } = await sb.from("experiments").select("id", { count: "exact", head: true }).eq("status", "idea").is("removed_at", null);
    if (cErr) throw cErr;
    if (!start && (count ?? 0) >= IDEA_LIMIT) return `The idea bank holds ${IDEA_LIMIT} ideas. Remove one to add another.`;
    const { error } = await sb.from("experiments").insert({ title, why: clean(input?.why, 200), plan: clean(input?.plan, 300), status: start ? "running" : "idea" });
    if (error) throw error;
  });
}

/** Changes an idea's or the running experiment's name, want or plan. Finished ones stay as they were. */
export async function updateExperiment(id: string, input: Partial<IdeaInput>): Promise<Result> {
  return run(async (sb) => {
    if (!isUuid(id)) return "That experiment wasn't found.";
    const fields: Record<string, string> = {};
    if (input.title !== undefined) {
      const t = clean(input.title, 80);
      if (!t) return "Name it.";
      fields.title = t;
    }
    if (input.why !== undefined) fields.why = clean(input.why, 200);
    if (input.plan !== undefined) fields.plan = clean(input.plan, 300);
    if (!Object.keys(fields).length) return;
    const { data, error } = await sb.from("experiments").update(fields).eq("id", id).in("status", ["idea", "running"]).is("removed_at", null).select("id");
    if (error) throw error;
    if (!data?.length) return "That experiment wasn't found.";
  });
}

/** Takes an idea out of the bank. */
export async function removeIdea(id: string): Promise<Result> {
  return run(async (sb) => {
    if (!isUuid(id)) return "That idea wasn't found.";
    const { error } = await sb.from("experiments").update({ removed_at: new Date().toISOString() }).eq("id", id).eq("status", "idea").is("removed_at", null);
    if (error) throw error;
  });
}

/** Starts an idea as today's 7-day experiment. */
export async function startExperiment(id: string): Promise<Result> {
  return run(async (sb) => {
    if (!isUuid(id)) return "That idea wasn't found.";
    const { data: running } = await sb.from("experiments").select("id").eq("status", "running").maybeSingle();
    if (running) return "One experiment runs at a time. Finish the current one first.";
    const { data, error } = await sb.from("experiments").update({ status: "running" }).eq("id", id).eq("status", "idea").is("removed_at", null).select("id");
    if (error) throw error;
    if (!data?.length) return "That idea wasn't found.";
  });
}

export type Finish =
  | { outcome: "keep"; lesson: string; days: number; name: string }
  | { outcome: "tweak"; lesson: string; change: string }
  | { outcome: "drop"; lesson: string };

/**
 * The day 7 review, with one line on what was learned. Keep makes a standing yes/no habit on the
 * chosen days; tweak starts a new 7-day run today with one named change; drop keeps the lesson.
 * Dropping is also how an experiment stops early.
 */
export async function finishExperiment(id: string, f: Finish): Promise<Result> {
  return run(async (sb, day) => {
    if (!isUuid(id) || !f || !["keep", "tweak", "drop"].includes(f.outcome)) return "That experiment wasn't found.";
    const { data: exp, error: lookup } = await sb.from("experiments").select("id, title, why, plan, start_day").eq("id", id).eq("status", "running").maybeSingle();
    if (lookup) throw lookup;
    if (!exp?.start_day) return "That experiment isn't running.";
    const lesson = clean(f.lesson, 200);
    if (f.outcome !== "drop" && dayNumber(exp.start_day, day) < RUN_DAYS) return "Keep or tweak comes on day 7.";
    if (!lesson) return "Add one line on what you learned.";

    if (f.outcome === "keep") {
      const days = Math.round(Number(f.days));
      if (!Number.isFinite(days) || days < 1 || days > 127) return "Pick at least one day.";
      const name = clean(f.name, 40) || clean(exp.title, 40);
      const { count } = await sb.from("habits").select("id", { count: "exact", head: true }).eq("card", "custom").is("retired_on", null);
      if ((count ?? 0) >= 30) return "That's the most habits Ember tracks (30). Remove one in Settings, then keep this.";
      const { data: last } = await sb.from("habits").select("sort").eq("card", "custom").order("sort", { ascending: false }).limit(1).maybeSingle();
      const { data: habit, error: hErr } = await sb
        .from("habits")
        .insert({ card: "custom", kind: "yesno", direction: "at_least", name, unit: null, area: "body", days, time_of_day: "any", sort: (last?.sort ?? 0) + 1, active_from: day })
        .select("id")
        .single();
      if (hErr) throw hErr;
      const { data: kept, error } = await sb.from("experiments").update({ status: "kept", lesson, kept_habit_id: habit.id }).eq("id", id).eq("status", "running").select("id");
      if (error || !kept?.length) {
        // Don't leave a habit behind for an experiment that wasn't kept (same day, so it never shows).
        await sb.from("habits").update({ retired_on: day }).eq("id", habit.id);
        if (error) throw error;
        return "That experiment isn't running.";
      }
      return;
    }

    if (f.outcome === "tweak") {
      const change = clean(f.change, 120);
      if (!change) return "Name the one change for the next run.";
      // One database step: the run finishes and the next one starts, or neither happens.
      const { error } = await sb.rpc("tweak_experiment", { run_id: id, lesson_text: lesson, change_text: change });
      if (error) throw error;
      return;
    }

    const { data: dropped, error } = await sb.from("experiments").update({ status: "dropped", lesson }).eq("id", id).eq("status", "running").select("id");
    if (error) throw error;
    if (!dropped?.length) return "That experiment isn't running.";
  });
}
