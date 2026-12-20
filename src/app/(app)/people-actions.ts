"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dayKey } from "@/lib/day";
import { loadDay } from "@/lib/day-data/load";
import type { DayData } from "@/lib/day-data/types";
import { addDaysTo } from "@/lib/people";
import { cleanAreas, denverHour, MAX_AREAS, openWeek } from "@/lib/reviews";

type Db = Awaited<ReturnType<typeof createClient>>;
type Result = { ok: true; day: DayData } | { ok: false; error: string; day?: DayData };

const NEEDS_0012 = "Ember's database needs update 0012 for this. Apply it in Supabase, then try again.";
const missing = (e: unknown) =>
  ["42703", "PGRST204", "42P01", "PGRST205"].includes((e as { code?: string } | null)?.code ?? "") || /settings_key_check/.test(String((e as { message?: string } | null)?.message ?? ""));
const message = (e: unknown) => String((e as { message?: string } | null)?.message ?? "");
const clean = (s: unknown, max: number) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, max) : "");
const isUuid = (s: unknown) => typeof s === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const isDay = (s: unknown) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && addDaysTo(s, 0) === s;

function explain(e: unknown): string | null {
  const m = message(e);
  if (/up to 40 people/.test(m)) return "Ember keeps up to 40 people.";
  if (/removed person stays removed/.test(m)) return "That person was removed.";
  if (/written from its Sunday/.test(m)) return "A week's review can be written from its Sunday until the Saturday after.";
  if (/rated 1 to 10|Too many life areas/.test(m)) return "Rate each area from 1 to 10.";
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
    if (missing(e)) return { ok: false, error: NEEDS_0012 };
    const known = explain(e);
    if (known) return { ok: false, error: known };
    return { ok: false, error: "That didn't save. Check your connection and try again." };
  }
}

const everyOk = (n: unknown) => typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 365;

export type PersonInput = { name: string; how: string; everyDays: number };

/** Adds someone to stay in touch with. */
export async function addPerson(input: PersonInput): Promise<Result> {
  return run(async (sb) => {
    const name = clean(input?.name, 40);
    if (!name) return "Type a name.";
    if (!everyOk(input?.everyDays)) return "Choose how often, from every day to once a year.";
    const { data: last } = await sb.from("people").select("sort").order("sort", { ascending: false }).limit(1).maybeSingle();
    const { error } = await sb.from("people").insert({ name, how: clean(input.how, 20), every_days: input.everyDays, sort: (last?.sort ?? 0) + 1 });
    if (error) throw error;
  });
}

/** Changes a person's name, how or how often. */
export async function updatePerson(id: string, input: Partial<PersonInput>): Promise<Result> {
  return run(async (sb) => {
    if (!isUuid(id)) return "That person wasn't found.";
    const fields: Record<string, unknown> = {};
    if (input.name !== undefined) {
      const n = clean(input.name, 40);
      if (!n) return "Type a name.";
      fields.name = n;
    }
    if (input.how !== undefined) fields.how = clean(input.how, 20);
    if (input.everyDays !== undefined) {
      if (!everyOk(input.everyDays)) return "Choose how often, from every day to once a year.";
      fields.every_days = input.everyDays;
    }
    if (!Object.keys(fields).length) return;
    const { data, error } = await sb.from("people").update(fields).eq("id", id).is("removed_at", null).select("id");
    if (error) throw error;
    if (!data?.length) return "That person wasn't found.";
  });
}

/** Snoozes a person for a week (or clears the snooze). */
export async function snoozePerson(id: string, on: boolean): Promise<Result> {
  return run(async (sb, day) => {
    if (!isUuid(id)) return "That person wasn't found.";
    const { data, error } = await sb
      .from("people")
      .update({ snoozed_until: on ? addDaysTo(day, 7) : null })
      .eq("id", id)
      .is("removed_at", null)
      .select("id");
    if (error) throw error;
    if (!data?.length) return "That person wasn't found.";
  });
}

/** Takes a person off the list. Their reach-outs stay. */
export async function removePerson(id: string): Promise<Result> {
  return run(async (sb) => {
    if (!isUuid(id)) return "That person wasn't found.";
    const { error } = await sb.from("people").update({ removed_at: new Date().toISOString() }).eq("id", id).is("removed_at", null);
    if (error) throw error;
  });
}

export type ReviewInput = { wentWell: string; hard: string; tryNext: string; ratings: Record<string, number> };

/** Saves (or changes) a week's review, while it's open: from its Sunday to the Saturday after. */
export async function saveReview(weekStart: string, input: ReviewInput): Promise<Result> {
  return run(async (sb, day) => {
    if (!isDay(weekStart)) return "That week wasn't found.";
    const open = openWeek(day, denverHour());
    // Sunday before 6 pm the database would also take this week's review; the app opens it at 6 pm.
    if (!open || open.weekStart !== weekStart) return "A week's review can be written from its Sunday at 6 pm until the Saturday after.";
    const ratings: Record<string, number> = {};
    for (const [k, v] of Object.entries(input?.ratings ?? {})) {
      const name = clean(k, 30);
      if (!name || typeof v !== "number" || !Number.isInteger(v) || v < 1 || v > 10) continue;
      if (Object.keys(ratings).length >= 12) break;
      ratings[name] = v;
    }
    const row = { went_well: clean(input?.wentWell, 1000), hard: clean(input?.hard, 1000), try_next: clean(input?.tryNext, 280), ratings };
    // Add it; if it's already there (saved before, or another device at the same moment), change it.
    const { error: addErr } = await sb.from("weekly_reviews").insert({ week_start: weekStart, ...row });
    if (!addErr) return;
    if (addErr.code !== "23505") throw addErr;
    const { error } = await sb.from("weekly_reviews").update(row).eq("week_start", weekStart);
    if (error) throw error;
  });
}

/** The life areas rated in the review, from today on (earlier reviews keep their own names). */
export async function setLifeAreas(areas: string[]): Promise<Result> {
  return run(async (sb, day) => {
    if (!Array.isArray(areas)) return "Name at least one area.";
    const list = cleanAreas(areas.filter((a) => typeof a === "string" && a.trim()));
    if (!areas.some((a) => typeof a === "string" && a.trim())) return "Name at least one area.";
    if (areas.length > MAX_AREAS) return `Up to ${MAX_AREAS} areas.`;
    const { data: same } = await sb.from("settings").select("id").eq("key", "life_areas").eq("effective_from", day).maybeSingle();
    const { error } = same
      ? await sb.from("settings").update({ value: list }).eq("id", same.id)
      : await sb.from("settings").insert({ key: "life_areas", value: list, effective_from: day });
    if (error) throw error;
  });
}
