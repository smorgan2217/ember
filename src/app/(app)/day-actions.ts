"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { dayKey } from "@/lib/day";
import { closePastDays, loadDay } from "@/lib/day-data/load";
import type { DayData, DayPart, StreakKey, TimeOfDay } from "@/lib/day-data/types";
import { LATE_ENTRY_DAYS, STREAK_KEYS } from "@/lib/day-data/types";
import { checkLate, cleanText, isValidTap, type Tap } from "@/lib/day-data/taps";
import { rescoreDay, saveLateTap } from "@/lib/day-data/late";
import { CLAUDE_SOURCE, type ClaudeBy } from "@/lib/claude/source-token";

/**
 * Logging on Today. Every action works on the signed-in person's own rows (row rules enforce it)
 * and on today in Mountain Time, and returns the day as saved, so the screen can settle on it.
 * Undo never erases: it marks the entry undone.
 */

type Result = { ok: true; day: DayData } | { ok: false; error: string; day?: DayData; retry?: boolean };

async function withDay(work: (sb: Awaited<ReturnType<typeof createClient>>, day: string, userId: string) => Promise<string | void>): Promise<Result> {
  const user = await requireUser();
  const supabase = await createClient();
  const day = dayKey();
  try {
    const problem = await work(supabase, day, user.id);
    const fresh = await loadDay(supabase, day);
    return problem ? { ok: false, error: problem, day: fresh } : { ok: true, day: fresh };
  } catch {
    const fresh = await loadDay(supabase, day).catch(() => undefined);
    // The database didn't take it (often a passing problem): the device keeps the tap and tries again.
    return { ok: false, error: "That didn't save. Check your connection and try again.", day: fresh, retry: true };
  }
}

const TIMES: TimeOfDay[] = ["morning", "midday", "evening", "any"];
const cleanName = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, 60);

/** Today as saved; used when the window regains focus, to pick up taps from another device. */
export async function getToday(): Promise<Result> {
  const user = await requireUser();
  // After midnight this also closes yesterday, so streaks move on.
  await closePastDays(user.id, dayKey()).catch((e) => console.error("Day rollover failed", e));
  return withDay(async () => {});
}

export async function changeWater(delta: 1 | -1): Promise<Result> {
  return withDay(async (sb, day) => {
    const { data: habit, error: lookup } = await sb.from("habits").select("id").eq("card", "water").maybeSingle();
    if (lookup) throw lookup;
    if (!habit) return "Set a water goal first.";
    if (delta === 1) {
      const { error } = await sb.from("log_entries").insert({ habit_id: habit.id, day });
      if (error) throw error;
      return;
    }
    const { data: last } = await sb
      .from("log_entries")
      .select("id")
      .eq("habit_id", habit.id)
      .eq("day", day)
      .is("undone_at", null)
      .order("logged_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!last) return;
    const { error } = await sb.from("log_entries").update({ undone_at: new Date().toISOString() }).eq("id", last.id);
    if (error) throw error;
  });
}

export async function setSupplement(habitId: string, taken: boolean): Promise<Result> {
  return withDay(async (sb, day) => {
    const { data: habit, error: lookup } = await sb.from("habits").select("id").eq("id", habitId).eq("card", "supplements").maybeSingle();
    if (lookup) throw lookup;
    if (!habit) return "That supplement wasn't found.";
    const { data: active, error: listError } = await sb.from("log_entries").select("id").eq("habit_id", habitId).eq("day", day).is("undone_at", null);
    if (listError) throw listError;
    if (taken) {
      if (active && active.length > 0) return;
      const { error } = await sb.from("log_entries").insert({ habit_id: habitId, day });
      if (error) throw error;
    } else if (active && active.length > 0) {
      const { error } = await sb
        .from("log_entries")
        .update({ undone_at: new Date().toISOString() })
        .in(
          "id",
          active.map((a) => a.id),
        );
      if (error) throw error;
    }
  });
}

async function saveItem(sb: Awaited<ReturnType<typeof createClient>>, day: string, position: number, change: { text?: string; done?: boolean }) {
  if (![1, 2, 3].includes(position)) return "Unknown item.";
  const { data: existing } = await sb.from("daily_items").select("id").eq("day", day).eq("list", "top3").eq("position", position).maybeSingle();
  const fields: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (change.text !== undefined) fields.text = change.text.replace(/\s+/g, " ").trim().slice(0, 120);
  if (change.done !== undefined) fields.done_at = change.done ? new Date().toISOString() : null;
  const { error } = existing
    ? await sb.from("daily_items").update(fields).eq("id", existing.id)
    : await sb.from("daily_items").insert({ day, list: "top3", position, text: "", ...fields });
  if (error) throw error;
}

export async function setTopText(position: number, text: string): Promise<Result> {
  return withDay((sb, day) => saveItem(sb, day, position, { text }));
}

export async function setTopDone(position: number, done: boolean): Promise<Result> {
  return withDay((sb, day) => saveItem(sb, day, position, { done }));
}

// ---- Setting up and changing habits (on Today's empty cards and in Settings) ----

/** Sets the daily water goal from today on. Earlier days keep the goal they had. */
export async function setWaterGoal(target: number, name?: string): Promise<Result> {
  const result = await withDay(async (sb, day) => {
    const t = Math.round(Number(target));
    if (!Number.isFinite(t) || t < 1 || t > 40) return "Choose between 1 and 40 glasses.";
    const found = await sb.from("habits").select("id").eq("card", "water").maybeSingle();
    if (found.error) throw found.error;
    let habit = found.data;
    if (!habit) {
      const { data, error } = await sb
        .from("habits")
        .insert({ card: "water", kind: "count", name: cleanName(name ?? "") || "Water", active_from: day })
        .select("id")
        .single();
      if (error) throw error;
      habit = data;
    }
    // Nothing to record if this goal is already the one in force.
    const { data: inForce } = await sb
      .from("habit_targets")
      .select("target")
      .eq("habit_id", habit.id)
      .lte("effective_from", day)
      .order("effective_from", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (inForce && Number(inForce.target) === t) return;
    const { data: same } = await sb.from("habit_targets").select("id").eq("habit_id", habit.id).eq("effective_from", day).maybeSingle();
    const { error } = same
      ? await sb.from("habit_targets").update({ target: t }).eq("id", same.id)
      : await sb.from("habit_targets").insert({ habit_id: habit.id, target: t, effective_from: day });
    if (error) throw error;
  });
  revalidatePath("/", "layout");
  return result;
}

export async function addSupplement(name: string, timeOfDay: TimeOfDay): Promise<Result> {
  const result = await withDay(async (sb, day) => {
    const n = cleanName(name);
    if (!n) return "Type a name.";
    if (!TIMES.includes(timeOfDay)) return "Pick a time of day.";
    const { count } = await sb.from("habits").select("id", { count: "exact", head: true }).eq("card", "supplements").is("retired_on", null);
    if ((count ?? 0) >= 30) return "That's the most supplements Ember tracks (30).";
    const { data: last } = await sb.from("habits").select("sort").eq("card", "supplements").order("sort", { ascending: false }).limit(1).maybeSingle();
    const { error } = await sb
      .from("habits")
      .insert({ card: "supplements", kind: "yesno", name: n, time_of_day: timeOfDay, sort: (last?.sort ?? 0) + 1, active_from: day });
    if (error) throw error;
  });
  revalidatePath("/", "layout");
  return result;
}

/** Renames a habit. Its history stays with it. */
export async function renameHabit(habitId: string, name: string): Promise<Result> {
  const result = await withDay(async (sb) => {
    const n = cleanName(name);
    if (!n) return "Type a name.";
    const { error } = await sb.from("habits").update({ name: n }).eq("id", habitId);
    if (error) throw error;
  });
  revalidatePath("/", "layout");
  return result;
}

export async function setSupplementTime(habitId: string, timeOfDay: TimeOfDay): Promise<Result> {
  const result = await withDay(async (sb) => {
    if (!TIMES.includes(timeOfDay)) return "Pick a time of day.";
    const { error } = await sb.from("habits").update({ time_of_day: timeOfDay }).eq("id", habitId).eq("card", "supplements");
    if (error) throw error;
  });
  revalidatePath("/", "layout");
  return result;
}

/** Moves a supplement up or down the list. */
export async function moveSupplement(habitId: string, direction: -1 | 1): Promise<Result> {
  const result = await withDay(async (sb, day) => {
    const { data } = await sb.from("habits").select("id, sort, active_from, retired_on").eq("card", "supplements").order("sort");
    const list = (data ?? []).filter((h) => h.active_from <= day && (h.retired_on === null || h.retired_on > day));
    const i = list.findIndex((h) => h.id === habitId);
    const j = i + direction;
    if (i < 0 || j < 0 || j >= list.length) return;
    // Renumber the whole list so ties can't stick.
    const order = list.map((h) => h.id);
    [order[i], order[j]] = [order[j], order[i]];
    for (let k = 0; k < order.length; k++) {
      const { error } = await sb.from("habits").update({ sort: k + 1 }).eq("id", order[k]);
      if (error) throw error;
    }
  });
  revalidatePath("/", "layout");
  return result;
}

/** Removes a supplement from today on. Its past days are kept. */
export async function retireSupplement(habitId: string): Promise<Result> {
  const result = await withDay(async (sb, day) => {
    const { error } = await sb.from("habits").update({ retired_on: day }).eq("id", habitId).eq("card", "supplements").is("retired_on", null);
    if (error) throw error;
  });
  revalidatePath("/", "layout");
  return result;
}

// ---- Sprint 1.4: check-in, gratitude, top three order and carry-over, streak choice ----

const PARTS: DayPart[] = ["morning", "afternoon", "evening"];

/** Saves the mood (1 Rough to 5 Great) and note for a part of today. */
export async function saveCheckin(part: DayPart, mood: number, note: string): Promise<Result> {
  return withDay(async (sb, day) => {
    if (!PARTS.includes(part)) return "Unknown part of the day.";
    const m = Math.round(mood);
    if (m < 1 || m > 5) return "Pick a mood.";
    const n = note.replace(/\s+/g, " ").trim().slice(0, 280);
    const { data: existing, error: lookup } = await sb.from("checkins").select("id").eq("day", day).eq("part", part).maybeSingle();
    if (lookup) throw lookup;
    const { error } = existing
      ? await sb.from("checkins").update({ mood: m, note: n, updated_at: new Date().toISOString() }).eq("id", existing.id)
      : await sb.from("checkins").insert({ day, part, mood: m, note: n });
    if (error) throw error;
  });
}

/** Makes sure the meals habit exists (it holds the weekly limit on meals out, if one is set). */
async function ensureMeals(sb: Awaited<ReturnType<typeof createClient>>, day: string) {
  const found = await sb.from("habits").select("id").eq("card", "meals").maybeSingle();
  if (found.error) throw found.error;
  if (found.data) return found.data.id as string;
  const { data, error } = await sb.from("habits").insert({ card: "meals", kind: "count", direction: "at_most", name: "Meals", active_from: day }).select("id").single();
  if (error && !isDuplicate(error)) throw error;
  if (data) return data.id as string;
  const again = await sb.from("habits").select("id").eq("card", "meals").single();
  if (again.error) throw again.error;
  return again.data.id as string;
}

/** Makes sure the gratitude habit exists, with a starting target of 3 entries a day. */
async function ensureGratitude(sb: Awaited<ReturnType<typeof createClient>>, day: string) {
  const found = await sb.from("habits").select("id").eq("card", "gratitude").maybeSingle();
  if (found.error) throw found.error;
  if (found.data) return found.data.id as string;
  const { data, error } = await sb.from("habits").insert({ card: "gratitude", kind: "count", name: "Gratitude", active_from: day }).select("id").single();
  if (error) throw error;
  const { error: tErr } = await sb.from("habit_targets").insert({ habit_id: data.id, target: 3, effective_from: day });
  if (tErr) throw tErr;
  return data.id as string;
}

export async function addGratitude(text: string): Promise<Result> {
  return withDay(async (sb, day) => {
    const t = text.replace(/\s+/g, " ").trim().slice(0, 120);
    if (!t) return;
    await ensureGratitude(sb, day);
    const { data: rows, error: lookup } = await sb.from("daily_items").select("id, position, text").eq("day", day).eq("list", "gratitude");
    if (lookup) throw lookup;
    const blank = (rows ?? []).filter((r) => !r.text.trim()).sort((a, b) => a.position - b.position)[0];
    const used = new Set((rows ?? []).map((r) => r.position));
    const free = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].find((p) => !used.has(p));
    if (!blank && !free) return "That's ten for today. Lovely.";
    const { error } = blank
      ? await sb.from("daily_items").update({ text: t, updated_at: new Date().toISOString() }).eq("id", blank.id)
      : await sb.from("daily_items").insert({ day, list: "gratitude", position: free, text: t });
    if (error) throw error;
  });
}

/** Changes or clears (empty text) one of today's gratitude entries. */
export async function editGratitude(position: number, text: string): Promise<Result> {
  return withDay(async (sb, day) => {
    const t = text.replace(/\s+/g, " ").trim().slice(0, 120);
    const { error } = await sb
      .from("daily_items")
      .update({ text: t, updated_at: new Date().toISOString() })
      .eq("day", day)
      .eq("list", "gratitude")
      .eq("position", position);
    if (error) throw error;
  });
}

/** Swaps two of today's top-three slots (text and tick move together), in one database step. */
export async function swapTop(a: number, b: number): Promise<Result> {
  return withDay(async (sb) => {
    if (![1, 2, 3].includes(a) || ![1, 2, 3].includes(b) || a === b) return;
    const { error } = await sb.rpc("swap_top3", { a, b });
    if (error) throw error;
  });
}

async function saveItemRaw(sb: Awaited<ReturnType<typeof createClient>>, day: string, position: number, text: string, doneAt: string | null) {
  const { data: existing, error: lookup } = await sb.from("daily_items").select("id").eq("day", day).eq("list", "top3").eq("position", position).maybeSingle();
  if (lookup) throw lookup;
  const fields = { text, done_at: doneAt, updated_at: new Date().toISOString() };
  const { error } = existing
    ? await sb.from("daily_items").update(fields).eq("id", existing.id)
    : await sb.from("daily_items").insert({ day, list: "top3", position, ...fields });
  if (error) throw error;
}

/** Puts one of yesterday's unfinished items into today's first empty top-three slot. */
export async function carryToToday(text: string): Promise<Result> {
  return withDay(async (sb, day) => {
    const t = text.replace(/\s+/g, " ").trim().slice(0, 120);
    if (!t) return;
    const { data, error: lookup } = await sb.from("daily_items").select("position, text").eq("day", day).eq("list", "top3");
    if (lookup) throw lookup;
    const taken = new Set((data ?? []).filter((r) => r.text.trim()).map((r) => r.position));
    const free = [1, 2, 3].find((p) => !taken.has(p));
    if (!free) return "Today's top three is full. Clear one first.";
    await saveItemRaw(sb, day, free, t, null);
  });
}

/** Sets the daily gratitude target from today on. */
export async function setGratitudeGoal(target: number): Promise<Result> {
  const result = await withDay(async (sb, day) => {
    const t = Math.round(Number(target));
    if (!Number.isFinite(t) || t < 1 || t > 10) return "Choose between 1 and 10.";
    const id = await ensureGratitude(sb, day);
    const { data: same } = await sb.from("habit_targets").select("id").eq("habit_id", id).eq("effective_from", day).maybeSingle();
    const { error } = same
      ? await sb.from("habit_targets").update({ target: t }).eq("id", same.id)
      : await sb.from("habit_targets").insert({ habit_id: id, target: t, effective_from: day });
    if (error) throw error;
  });
  revalidatePath("/", "layout");
  return result;
}

/** Chooses the three streaks Today shows. */
export async function setStreaks(keys: StreakKey[]): Promise<Result> {
  const result = await withDay(async (sb, day) => {
    const chosen = [...new Set(keys)].filter((k) => STREAK_KEYS.includes(k)).slice(0, 3);
    if (chosen.length !== 3) return "Choose three.";
    const { data: same } = await sb.from("settings").select("id").eq("key", "streaks").eq("effective_from", day).maybeSingle();
    const { error } = same
      ? await sb.from("settings").update({ value: chosen }).eq("id", same.id)
      : await sb.from("settings").insert({ key: "streaks", value: chosen, effective_from: day });
    if (error) throw error;
  });
  revalidatePath("/", "layout");
  return result;
}

// ---- Sprint 1.5: taps sent from the device's outbox ----

const isDuplicate = (e: unknown) => (e as { code?: string } | null)?.code === "23505";

/**
 * Saves one tap from the device. Safe to send twice: a tap the server already has is ignored.
 * A tap from a day that has ended still counts toward that day if it arrives within 48 hours
 * (see lib/day-data/late.ts); moving or carrying top-three items late is not saved.
 */
export async function sendTap(tap: Tap, by?: ClaudeBy): Promise<Result & { stale?: boolean; later?: boolean }> {
  // Who made the entry: the app, unless server code for one of the Claudes says so (see source-token).
  const source = by && by.token === CLAUDE_SOURCE && ["claude_dashboard", "claude_app", "duet"].includes(by.source) ? by.source : "app";
  if (!isValidTap(tap)) {
    // An unknown or damaged tap (say, from an older version of Ember): let it go rather than retry.
    const r = await withDay(async () => {});
    return { ok: false, error: "A saved tap couldn't be read, so it wasn't added.", day: r.day };
  }
  const today = dayKey();
  if (tap.day !== today) {
    const check = checkLate(tap, today, Date.now());
    if (!check.ok) {
      const r = await withDay(async () => {});
      return check.retryLater ? { ok: false, error: check.message, day: r.day, retry: true, later: true } : { ok: false, stale: true, error: check.message, day: r.day };
    }
    // Counts toward its own day, then that day is scored again so streaks and the week include it.
    return withDay(async (_sb, _day, userId) => {
      const problem = await saveLateTap(userId, tap);
      if (problem) return problem;
      // Close the day first if it isn't yet, so the re-score always has a summary to replace
      // (another page may be closing it at this moment, from logs read before this tap).
      await closePastDays(userId, today);
      await rescoreDay(userId, tap.day);
    });
  }
  switch (tap.kind) {
    case "water":
      return withDay(async (sb, day) => {
        const found = await sb.from("habits").select("id").eq("card", "water").maybeSingle();
        if (found.error) throw found.error;
        if (!found.data) return "Set a water goal first.";
        const habitId = found.data.id;
        if (tap.delta === 1) {
          const { error } = await sb.from("log_entries").insert({ habit_id: habitId, day, client_id: tap.id, source });
          if (error && !isDuplicate(error)) throw error;
          return;
        }
        const { data: already } = await sb.from("log_entries").select("id").eq("undo_client_id", tap.id).maybeSingle();
        if (already) return;
        const { data: last, error: lookup } = await sb
          .from("log_entries")
          .select("id")
          .eq("habit_id", habitId)
          .eq("day", day)
          .is("undone_at", null)
          .order("logged_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (lookup) throw lookup;
        if (!last) return;
        const { error } = await sb.from("log_entries").update({ undone_at: new Date().toISOString(), undo_client_id: tap.id }).eq("id", last.id).is("undone_at", null);
        if (error && !isDuplicate(error)) throw error;
      });
    case "supplement":
      return setSupplement(tap.habitId, tap.taken);
    case "topText":
      return setTopText(tap.position, tap.text);
    case "topDone":
      return setTopDone(tap.position, tap.done);
    case "swap":
      return withDay(async (sb) => {
        if (![1, 2, 3].includes(tap.a) || ![1, 2, 3].includes(tap.b)) return;
        const { error } = await sb.rpc("swap_top3", { a: tap.a, b: tap.b, expected: tap.expected });
        if (error) throw error;
      });
    case "carry":
      return withDay(async (sb, day) => {
        const { data, error: lookup } = await sb.from("daily_items").select("text, position").eq("day", day).eq("list", "top3");
        if (lookup) throw lookup;
        if ((data ?? []).some((r) => r.text.trim().toLowerCase() === tap.text.trim().toLowerCase())) return; // already moved in
        const t = cleanText(tap.text);
        const taken = new Set((data ?? []).filter((r) => r.text.trim()).map((r) => r.position));
        const free = [1, 2, 3].find((p) => !taken.has(p));
        if (!free) return "Today's top three is full. Clear one first.";
        await saveItemRaw(sb, day, free, t, null); // throws on a passing error, so the tap is retried
      });
    case "checkin":
      return saveCheckin(tap.part, tap.mood, tap.note);
    case "gratAdd":
      return withDay(async (sb, day) => {
        const { data: already } = await sb.from("daily_items").select("id").eq("client_id", tap.id).maybeSingle();
        if (already) return;
        const t = cleanText(tap.text);
        if (!t) return;
        await ensureGratitude(sb, day);
        const { data: rows, error: lookup } = await sb.from("daily_items").select("position, text").eq("day", day).eq("list", "gratitude");
        if (lookup) throw lookup;
        if ((rows ?? []).some((r) => r.text.trim() === t)) return; // already there (a repeated send)
        const used = new Set((rows ?? []).filter((r) => r.text.trim()).map((r) => r.position));
        const free = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].find((p) => !used.has(p));
        if (!free) return "That's ten for today. Lovely.";
        const existing = (rows ?? []).find((r) => r.position === free);
        const { error } = existing
          ? await sb.from("daily_items").update({ text: t, updated_at: new Date().toISOString() }).eq("day", day).eq("list", "gratitude").eq("position", free)
          : await sb.from("daily_items").insert({ day, list: "gratitude", position: free, text: t, client_id: tap.id });
        if (error && !isDuplicate(error)) throw error;
      });
    case "gratEdit":
      return editGratitude(tap.position, tap.text);
    case "habit":
      return withDay(async (sb, day) => {
        const { data: habit, error: lookup } = await sb.from("habits").select("id, kind").eq("id", tap.habitId).eq("card", "custom").maybeSingle();
        if (lookup) throw lookup;
        if (!habit || habit.kind !== "count") return "That habit wasn't found.";
        if (tap.delta === 1) {
          const { error } = await sb.from("log_entries").insert({ habit_id: habit.id, day, client_id: tap.id, source });
          if (error && !isDuplicate(error)) throw error;
          return;
        }
        const { data: already } = await sb.from("log_entries").select("id").eq("undo_client_id", tap.id).maybeSingle();
        if (already) return;
        const { data: last, error: lastErr } = await sb
          .from("log_entries")
          .select("id")
          .eq("habit_id", habit.id)
          .eq("day", day)
          .is("undone_at", null)
          .order("logged_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (lastErr) throw lastErr;
        if (!last) return;
        const { error } = await sb.from("log_entries").update({ undone_at: new Date().toISOString(), undo_client_id: tap.id }).eq("id", last.id).is("undone_at", null);
        if (error && !isDuplicate(error)) throw error;
      });
    case "habitDone":
      return withDay(async (sb, day) => {
        const { data: habit, error: lookup } = await sb.from("habits").select("id, kind").eq("id", tap.habitId).in("card", ["custom", "mealprep", "workout"]).maybeSingle();
        if (lookup) throw lookup;
        if (!habit || habit.kind !== "yesno") return "That habit wasn't found.";
        const { data: active, error: listErr } = await sb.from("log_entries").select("id").eq("habit_id", habit.id).eq("day", day).is("undone_at", null);
        if (listErr) throw listErr;
        if (tap.done) {
          if (active?.length) return;
          const { error } = await sb.from("log_entries").insert({ habit_id: habit.id, day, client_id: tap.id, source });
          if (error && !isDuplicate(error)) throw error;
        } else if (active?.length) {
          const { error } = await sb
            .from("log_entries")
            .update({ undone_at: new Date().toISOString() })
            .in(
              "id",
              active.map((a) => a.id),
            );
          if (error) throw error;
        }
      });
    case "meal":
      return withDay(async (sb, day) => {
        const { data: already, error: firstErr } = await sb.from("meal_logs").select("id").eq("client_id", tap.id).maybeSingle();
        if (firstErr && missingColumn(firstErr)) return NEEDS_0009; // not retried: it can't save until the update
        if (already) return;
        try {
          await ensureMeals(sb, day);
        } catch (e) {
          if (missingColumn(e)) return NEEDS_0009;
          throw e;
        }
        const { data: active, error: listErr } = await sb.from("meal_logs").select("id, state").eq("day", day).eq("meal", tap.meal).is("undone_at", null);
        if (listErr) throw listErr;
        if (active?.length === 1 && active[0].state === tap.state) return; // already so
        if (active?.length) {
          const { error } = await sb
            .from("meal_logs")
            .update({ undone_at: new Date().toISOString() })
            .in(
              "id",
              active.map((a) => a.id),
            );
          if (error) throw error;
        }
        if (tap.state) {
          const { error } = await sb.from("meal_logs").insert({ day, meal: tap.meal, state: tap.state, client_id: tap.id });
          if (error && !isDuplicate(error)) throw error;
        }
      });
    case "reach":
      return withDay(async (sb, day) => {
        const { data: already, error: firstErr } = await sb.from("reach_outs").select("id").eq("client_id", tap.id).maybeSingle();
        if (firstErr && missingColumn(firstErr)) return NEEDS_0012; // not retried: it can't save until the update
        if (firstErr) throw firstErr;
        if (already) return;
        const { data: active, error: listErr } = await sb.from("reach_outs").select("id, logged_at").eq("person_id", tap.personId).eq("day", day).is("undone_at", null);
        if (listErr) throw listErr;
        if (tap.done) {
          if (active?.length) return; // already marked today
          const { error } = await sb.from("reach_outs").insert({ person_id: tap.personId, day, client_id: tap.id });
          if (error && !isDuplicate(error)) {
            if (/person wasn.t found/.test(error.message ?? "")) return "That person was removed, so the reach-out wasn't saved.";
            throw error;
          }
          return;
        }
        // Take back only what was marked before this tap was made; a newer Done (another device) stays.
        const made = typeof tap.at === "number" ? tap.at : Date.now();
        const older = (active ?? []).filter((a) => Date.parse(a.logged_at) <= made);
        if (older.length) {
          const { error } = await sb
            .from("reach_outs")
            .update({ undone_at: new Date().toISOString() })
            .in(
              "id",
              older.map((a) => a.id),
            );
          if (error) throw error;
        }
      });
    case "session":
      return withDay(async (sb, day) => {
        const { data: already, error: firstErr } = await sb.from("experiment_sessions").select("id").eq("client_id", tap.id).maybeSingle();
        if (firstErr && missingColumn(firstErr)) return NEEDS_0011; // not retried: it can't save until the update
        if (firstErr) throw firstErr;
        if (already) return;
        const { data: active, error: listErr } = await sb.from("experiment_sessions").select("id").eq("experiment_id", tap.experimentId).eq("day", day).is("undone_at", null);
        if (listErr) throw listErr;
        if (tap.enjoyment !== null) {
          const { error } = await sb.from("experiment_sessions").insert({ experiment_id: tap.experimentId, day, enjoyment: tap.enjoyment, note: cleanText(tap.note, 200), client_id: tap.id });
          if (error && !isDuplicate(error)) {
            if (/logged on the experiment/.test(error.message ?? "")) return "That session couldn't be added: the experiment wasn't running today.";
            throw error;
          }
        }
        // The new rating replaces the day's earlier ones (or clears them).
        if (active?.length) {
          const { error } = await sb
            .from("experiment_sessions")
            .update({ undone_at: new Date().toISOString() })
            .in(
              "id",
              active.map((a) => a.id),
            );
          if (error) throw error;
        }
      });
    default: {
      const r = await withDay(async () => {});
      return { ok: false, error: "A saved tap couldn't be read, so it wasn't added.", day: r.day };
    }
  }
}

// ---- Sprint 3.2: your own habits, meals out per week, meal prep ----

const AREA_IDS = ["body", "fuel", "mind", "people", "home", "other"] as const;
type HabitInput = {
  name: string;
  kind: "count" | "yesno";
  direction: "at_least" | "at_most";
  target: number;
  unit: string;
  area: (typeof AREA_IDS)[number] | null;
  days: number;
  timeOfDay: TimeOfDay;
};
const NEEDS_0009 = "Ember's database needs update 0009 for this. Apply it in Supabase, then try again.";
const NEEDS_0012 = "Ember's database needs update 0012 for reach-outs. Apply it in Supabase, then try again.";
const NEEDS_0011 = "Ember's database needs update 0011 for workout experiments. Apply it in Supabase, then try again.";
const missingColumn = (e: unknown) => ["42703", "PGRST204", "42P01", "PGRST205"].includes((e as { code?: string } | null)?.code ?? "");

/** Adds one of your own habits from today on. */
export async function addHabit(input: HabitInput): Promise<Result> {
  const result = await withDay(async (sb, day) => {
    const name = cleanName(input.name);
    if (!name) return "Type a name.";
    if (input.kind !== "count" && input.kind !== "yesno") return "Pick a kind.";
    if (input.direction !== "at_least" && input.direction !== "at_most") return "Pick at least or at most.";
    const days = Math.round(Number(input.days));
    if (!Number.isFinite(days) || days < 1 || days > 127) return "Pick at least one day.";
    if (!TIMES.includes(input.timeOfDay)) return "Pick a time of day.";
    if (input.area !== null && !AREA_IDS.includes(input.area)) return "Pick an area.";
    const target = Math.round(Number(input.target));
    if (input.kind === "count" && (!Number.isFinite(target) || target < 1 || target > 999)) return "Choose a number from 1 to 999.";
    const unit = input.unit.replace(/\s+/g, " ").trim().slice(0, 20);
    const { count } = await sb.from("habits").select("id", { count: "exact", head: true }).eq("card", "custom").is("retired_on", null);
    if ((count ?? 0) >= 30) return "That's the most habits Ember tracks (30).";
    const { data: last } = await sb.from("habits").select("sort").eq("card", "custom").order("sort", { ascending: false }).limit(1).maybeSingle();
    const { data, error } = await sb
      .from("habits")
      .insert({
        card: "custom",
        kind: input.kind,
        direction: input.kind === "count" ? input.direction : "at_least",
        name,
        unit: input.kind === "count" && unit ? unit : null,
        area: input.area,
        days,
        time_of_day: input.timeOfDay,
        sort: (last?.sort ?? 0) + 1,
        active_from: day,
      })
      .select("id")
      .single();
    if (error) {
      if (missingColumn(error)) return NEEDS_0009;
      throw error;
    }
    if (input.kind === "count") {
      const { error: tErr } = await sb.from("habit_targets").insert({ habit_id: data.id, target, effective_from: day });
      if (tErr) {
        // Don't leave a habit without its number: take it back out (same day, so it never shows).
        await sb.from("habits").update({ retired_on: day }).eq("id", data.id);
        throw tErr;
      }
    }
  });
  revalidatePath("/", "layout");
  return result;
}

/** Sets a counted habit's daily number from today on (earlier days keep theirs). Also the meals-out limit, per week. */
export async function setHabitTarget(habitId: string, target: number): Promise<Result> {
  const result = await withDay(async (sb, day) => {
    const t = Math.round(Number(target));
    if (!Number.isFinite(t) || t < 1 || t > 999) return "Choose a number from 1 to 999.";
    const { data: habit, error: lookup } = await sb.from("habits").select("id, kind, card").eq("id", habitId).in("card", ["custom", "meals"]).maybeSingle();
    if (lookup) throw lookup;
    if (!habit || habit.kind !== "count") return "That habit wasn't found.";
    if (habit.card === "meals" && t > 21) return "Choose from 1 to 21.";
    const { data: same } = await sb.from("habit_targets").select("id").eq("habit_id", habitId).eq("effective_from", day).maybeSingle();
    const { error } = same
      ? await sb.from("habit_targets").update({ target: t }).eq("id", same.id)
      : await sb.from("habit_targets").insert({ habit_id: habitId, target: t, effective_from: day });
    if (error) throw error;
  });
  revalidatePath("/", "layout");
  return result;
}

/** Changes a habit's unit, area or time of day (none of these change how past days were judged). */
export async function updateHabitDetails(habitId: string, change: { unit?: string; area?: HabitInput["area"]; timeOfDay?: TimeOfDay }): Promise<Result> {
  const result = await withDay(async (sb) => {
    const fields: Record<string, unknown> = {};
    if (change.unit !== undefined) fields.unit = change.unit.replace(/\s+/g, " ").trim().slice(0, 20) || null;
    if (change.area !== undefined) {
      if (change.area !== null && !AREA_IDS.includes(change.area)) return "Pick an area.";
      fields.area = change.area;
    }
    if (change.timeOfDay !== undefined) {
      if (!TIMES.includes(change.timeOfDay)) return "Pick a time of day.";
      fields.time_of_day = change.timeOfDay;
    }
    if (!Object.keys(fields).length) return;
    const { error } = await sb.from("habits").update(fields).eq("id", habitId).eq("card", "custom");
    if (error) {
      if (missingColumn(error)) return NEEDS_0009;
      throw error;
    }
  });
  revalidatePath("/", "layout");
  return result;
}

/** Removes one of your own habits from today on. Its past days are kept. */
export async function retireHabit(habitId: string): Promise<Result> {
  const result = await withDay(async (sb, day) => {
    const { error } = await sb.from("habits").update({ retired_on: day }).eq("id", habitId).in("card", ["custom", "mealprep", "workout"]).is("retired_on", null);
    if (error) throw error;
  });
  revalidatePath("/", "layout");
  return result;
}

/** Sets the most meals out a week, from this week on. */
export async function setMealsLimit(limit: number): Promise<Result> {
  const result = await withDay(async (sb, day) => {
    const t = Math.round(Number(limit));
    if (!Number.isFinite(t) || t < 1 || t > 21) return "Choose from 1 to 21.";
    let id: string;
    try {
      id = await ensureMeals(sb, day);
    } catch (e) {
      if (missingColumn(e)) return NEEDS_0009;
      throw e;
    }
    const { data: same } = await sb.from("habit_targets").select("id").eq("habit_id", id).eq("effective_from", day).maybeSingle();
    const { error } = same
      ? await sb.from("habit_targets").update({ target: t }).eq("id", same.id)
      : await sb.from("habit_targets").insert({ habit_id: id, target: t, effective_from: day });
    if (error) throw error;
  });
  revalidatePath("/", "layout");
  return result;
}

const NEEDS_0013 = "Ember's database needs update 0013 for workouts. Apply it in Supabase, then try again.";

/** Makes sure the workout habit exists (yes/no; its target is workouts a week). */
async function ensureWorkout(sb: Awaited<ReturnType<typeof createClient>>, day: string) {
  const found = await sb.from("habits").select("id").eq("card", "workout").is("retired_on", null).maybeSingle();
  if (found.error) throw found.error;
  if (found.data) return found.data.id as string;
  const { data, error } = await sb.from("habits").insert({ card: "workout", kind: "yesno", direction: "at_least", name: "Workout", area: "body", active_from: day }).select("id").single();
  if (error && !isDuplicate(error)) throw error;
  if (data) return data.id as string;
  const again = await sb.from("habits").select("id").eq("card", "workout").is("retired_on", null).single();
  if (again.error) throw again.error;
  return again.data.id as string;
}

/** Sets workouts a week (1 to 7), from today on; earlier weeks keep their own target. */
export async function setWorkoutTarget(perWeek: number): Promise<Result> {
  const result = await withDay(async (sb, day) => {
    const t = Math.round(Number(perWeek));
    if (!Number.isFinite(t) || t < 1 || t > 7) return "Choose from 1 to 7 a week.";
    let id: string;
    try {
      id = await ensureWorkout(sb, day);
    } catch (e) {
      if (missingColumn(e) || /habits_card_check/.test(String((e as { message?: string })?.message ?? ""))) return NEEDS_0013;
      throw e;
    }
    const { data: same } = await sb.from("habit_targets").select("id").eq("habit_id", id).eq("effective_from", day).maybeSingle();
    const { error } = same
      ? await sb.from("habit_targets").update({ target: t }).eq("id", same.id)
      : await sb.from("habit_targets").insert({ habit_id: id, target: t, effective_from: day });
    if (error) throw error;
  });
  revalidatePath("/", "layout");
  return result;
}

/**
 * Sets the meal-prep weekdays (Monday = 1 ... Sunday = 64), or turns meal prep off (0). A change
 * starts a new meal-prep habit from today, so past weeks keep the day they had.
 */
export async function setMealPrep(days: number): Promise<Result> {
  const result = await withDay(async (sb, day) => {
    const d = Math.round(Number(days));
    if (!Number.isFinite(d) || d < 0 || d > 127) return "Pick the prep day.";
    const { data: current, error: lookup } = await sb.from("habits").select("id, days, retired_on").eq("card", "mealprep").is("retired_on", null).maybeSingle();
    if (lookup) {
      if (missingColumn(lookup)) return NEEDS_0009;
      throw lookup;
    }
    if (current && current.days === d) return;
    let doneToday = false;
    if (current) {
      const { data: log } = await sb.from("log_entries").select("id").eq("habit_id", current.id).eq("day", day).is("undone_at", null).limit(1);
      doneToday = Boolean(log?.length);
      // The old one is retired today and a new one starts today (one in use at a time).
      const { error } = await sb.from("habits").update({ retired_on: day }).eq("id", current.id);
      if (error) throw error;
    }
    if (d === 0) return;
    const { data: made, error } = await sb.from("habits").insert({ card: "mealprep", kind: "yesno", name: "Meal prep", days: d, time_of_day: "any", active_from: day }).select("id").single();
    if (error) {
      if (missingColumn(error)) return NEEDS_0009;
      throw error;
    }
    // Today's prep, if already marked done, stays done.
    if (doneToday) {
      const { error: logErr } = await sb.from("log_entries").insert({ habit_id: made.id, day });
      if (logErr) throw logErr;
    }
  });
  revalidatePath("/", "layout");
  return result;
}

// ---- Sprint 3.3: filling in a forgotten entry on a past day, from Week's habit grid ----

const LATE_DAYS = LATE_ENTRY_DAYS;

export type LateBody =
  | { kind: "water"; delta: 1 | -1 }
  | { kind: "supplement"; habitId: string; taken: boolean }
  | { kind: "habit"; habitId: string; delta: 1 | -1 }
  | { kind: "habitDone"; habitId: string; done: boolean }
  | { kind: "meal"; meal: "breakfast" | "lunch" | "dinner"; state: "home" | "out" | "skip" | null };

type PastResult = { ok: true; past: DayData; day: DayData } | { ok: false; error: string; past?: DayData; day?: DayData };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** The entry's shape, checked before anything is read or written. */
function validLateBody(b: LateBody): boolean {
  if (!b || typeof b !== "object") return false;
  switch (b.kind) {
    case "water":
      return b.delta === 1 || b.delta === -1;
    case "habit":
      return UUID.test(String(b.habitId)) && (b.delta === 1 || b.delta === -1);
    case "supplement":
      return UUID.test(String(b.habitId)) && typeof b.taken === "boolean";
    case "habitDone":
      return UUID.test(String(b.habitId)) && typeof b.done === "boolean";
    case "meal":
      return ["breakfast", "lunch", "dinner"].includes(b.meal) && (b.state === null || ["home", "out", "skip"].includes(b.state));
    default:
      return false;
  }
}
const validPast = (day: string, today: string) =>
  typeof day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(day) && addDaysTo(day, 0) === day && day < today && day >= addDaysTo(today, -LATE_DAYS);
function addDaysTo(day: string, n: number) {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Was an entry added to this past day after its results were last worked out? */
async function needsRescore(userId: string, day: string): Promise<boolean> {
  try {
    const db = createAdminClient();
    const [sums, logs, meals] = await Promise.all([
      db.from("day_summaries").select("written_at").eq("user_id", userId).eq("day", day).order("written_at", { ascending: false }).limit(1).maybeSingle(),
      db.from("log_entries").select("logged_at, undone_at").eq("user_id", userId).eq("day", day).eq("added_late", true).order("logged_at", { ascending: false }).limit(20),
      db.from("meal_logs").select("logged_at, undone_at").eq("user_id", userId).eq("day", day).eq("added_late", true).order("logged_at", { ascending: false }).limit(20),
    ]);
    const scored = sums.data?.written_at ? Date.parse(sums.data.written_at) : 0;
    const latest = [...(logs.data ?? []), ...(meals.data ?? [])].reduce((m, r) => Math.max(m, Date.parse(r.logged_at), r.undone_at ? Date.parse(r.undone_at) : 0), 0);
    return latest > scored;
  } catch {
    return false;
  }
}

async function rescore(userId: string, day: string, today: string): Promise<boolean> {
  try {
    await closePastDays(userId, today);
    await rescoreDay(userId, day);
    return true;
  } catch {
    return false;
  }
}

/** A past day's log, to show in place on Week. Opening it also re-scores it, so a missed re-score catches up. */
export async function getPastDay(day: string): Promise<PastResult> {
  const user = await requireUser();
  const sb = await createClient();
  const today = dayKey();
  if (!validPast(day, today)) return { ok: false, error: `Entries can be added to the last ${LATE_DAYS} days.` };
  // Opening a day doesn't change it. Only if an entry was added to it after it was last scored (a
  // re-score that failed after a save) is it scored again.
  if (await needsRescore(user.id, day)) await rescore(user.id, day, today);
  try {
    return { ok: true, past: await loadDay(sb, day), day: await loadDay(sb, today) };
  } catch {
    return { ok: false, error: "That day didn't load. Check your connection and try again." };
  }
}

/**
 * Adds (or takes back) a forgotten entry on one of the last 14 days, marked as added late. Only
 * entries added late can be taken back there; what was logged on the day stays. The day is then
 * scored again, so streaks and the week include it (the same re-score as late taps).
 */
export async function addLateEntry(day: string, body: LateBody, clientId?: string): Promise<PastResult> {
  const user = await requireUser();
  const sb = await createClient();
  // Past days are closed to the signed-in client; the server writes them with the secret key, only
  // for this person, after the checks below (the same path as late taps).
  const db = createAdminClient();
  const today = dayKey();
  if (!validPast(day, today)) return { ok: false, error: `Entries can be added to the last ${LATE_DAYS} days.` };
  if (!validLateBody(body)) return { ok: false, error: "Unknown entry." };
  const client_id = typeof clientId === "string" && UUID.test(clientId) ? clientId : null;

  const activeHabit = async (filter: { card?: string; cards?: string[]; id?: string }) => {
    let q = db.from("habits").select("id, kind, days, active_from, retired_on").eq("user_id", user.id).lte("active_from", day);
    if (filter.card) q = q.eq("card", filter.card);
    if (filter.cards) q = q.in("card", filter.cards);
    if (filter.id) q = q.eq("id", filter.id);
    const { data, error } = await q;
    if (error) throw error;
    return (data ?? []).find((h) => (h.retired_on === null || h.retired_on > day) && ((h.days ?? 127) & (1 << ((new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7))) !== 0) ?? null;
  };
  const undoLatest = async (habitId: string) => {
    const { data: last, error } = await db.from("log_entries").select("id").eq("user_id", user.id).eq("habit_id", habitId).eq("day", day).eq("added_late", true).is("undone_at", null).order("logged_at", { ascending: false }).limit(1).maybeSingle();
    if (error) throw error;
    if (!last) return "Only entries added late can be taken back. What was logged on the day stays.";
    const { error: uErr } = await db.from("log_entries").update({ undone_at: new Date().toISOString() }).eq("id", last.id).eq("user_id", user.id);
    if (uErr) throw uErr;
  };
  const tick = async (habitId: string, on: boolean) => {
    const { data: active, error } = await db.from("log_entries").select("id, added_late").eq("user_id", user.id).eq("habit_id", habitId).eq("day", day).is("undone_at", null);
    if (error) throw error;
    if (on) {
      if (active?.length) return;
      const { error: iErr } = await db.from("log_entries").insert({ user_id: user.id, habit_id: habitId, day, added_late: true, client_id });
      if (iErr && !isDuplicate(iErr)) throw iErr; // already saved by an earlier try
      return;
    }
    if (active?.some((a) => !a.added_late)) return "That was ticked on the day, so it stays.";
    if (active?.length) {
      const { error: uErr } = await db
        .from("log_entries")
        .update({ undone_at: new Date().toISOString() })
        .eq("user_id", user.id)
        .in(
          "id",
          active.map((a) => a.id),
        );
      if (uErr) throw uErr;
    }
  };

  try {
    let problem: string | void = undefined;
    switch (body.kind) {
      case "water": {
        const h = await activeHabit({ card: "water" });
        if (!h) return { ok: false, error: "Water wasn't set up on that day." };
        if (body.delta === 1) {
          const { error } = await db.from("log_entries").insert({ user_id: user.id, habit_id: h.id, day, added_late: true, client_id });
          if (error && !isDuplicate(error)) throw error; // already saved by an earlier try
        } else problem = await undoLatest(h.id);
        break;
      }
      case "supplement":
      case "habitDone": {
        const h = await activeHabit({ cards: body.kind === "supplement" ? ["supplements"] : ["custom", "mealprep"], id: body.habitId });
        if (!h || h.kind !== "yesno") return { ok: false, error: "That wasn't tracked on that day." };
        problem = await tick(h.id, body.kind === "supplement" ? body.taken : body.done);
        break;
      }
      case "habit": {
        const h = await activeHabit({ card: "custom", id: body.habitId });
        if (!h || h.kind !== "count") return { ok: false, error: "That wasn't tracked on that day." };
        if (body.delta === 1) {
          const { error } = await db.from("log_entries").insert({ user_id: user.id, habit_id: h.id, day, added_late: true, client_id });
          if (error && !isDuplicate(error)) throw error; // already saved by an earlier try
        } else problem = await undoLatest(h.id);
        break;
      }
      case "meal": {
        if (!["breakfast", "lunch", "dinner"].includes(body.meal)) return { ok: false, error: "Unknown meal." };
        if (body.state !== null && !["home", "out", "skip"].includes(body.state)) return { ok: false, error: "Unknown meal." };
        const meals = await activeHabit({ card: "meals" });
        if (!meals) return { ok: false, error: "Meals weren't being logged on that day." };
        const { data: active, error } = await db.from("meal_logs").select("id, added_late").eq("user_id", user.id).eq("day", day).eq("meal", body.meal).is("undone_at", null);
        if (error) throw error;
        if (active?.some((a) => !a.added_late)) {
          problem = "That meal was logged on the day, so it stays.";
          break;
        }
        if (active?.length) {
          const { error: uErr } = await db
            .from("meal_logs")
            .update({ undone_at: new Date().toISOString() })
            .eq("user_id", user.id)
            .in(
              "id",
              active.map((a) => a.id),
            );
          if (uErr) throw uErr;
        }
        if (body.state) {
          const { error: iErr } = await db.from("meal_logs").insert({ user_id: user.id, day, meal: body.meal, state: body.state, added_late: true, client_id });
          if (iErr && !isDuplicate(iErr)) throw iErr; // already saved by an earlier try
        }
        break;
      }
      default:
        return { ok: false, error: "Unknown entry." };
    }
    // Score the day again so streaks, the week and goals include it. The entry is already saved by
    // now, so a failure here must not say "didn't save" (a retry would add a second entry).
    let scored = await rescore(user.id, day, today);
    if (!scored) scored = await rescore(user.id, day, today);
    const [past, fresh] = await Promise.all([loadDay(sb, day), loadDay(sb, today)]);
    if (!scored) return { ok: false, error: "It's saved, but that day's colours didn't update. Check your connection, then open the day again.", past, day: fresh };
    return problem ? { ok: false, error: problem, past, day: fresh } : { ok: true, past, day: fresh };
  } catch (e) {
    if (missingColumn(e)) return { ok: false, error: "Ember's database needs update 0010 for this. Apply it in Supabase, then try again." };
    return { ok: false, error: "That didn't save. Check your connection and try again." };
  }
}
