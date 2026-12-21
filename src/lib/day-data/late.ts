import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { addDays, summarizeDay } from "./build";
import { cleanText, type Tap } from "./taps";
import type { CheckinRow, ItemRow, LogRow, TargetRow } from "./types";
import { allHabits, allMeals, allSessions } from "./load";

/**
 * Late taps: a tap made on the device before midnight that only reaches Ember after its day has
 * ended (no signal, or the app closed offline). Approved by Seth on December 19, 2026: it counts
 * toward the day it was made, if it arrives within 48 hours.
 *
 * Signed-in people can't write to past days (the database's history guard), so these writes use
 * the secret key. Callers must have checked the person with requireUser() first, and every query
 * here is limited to that person's user ID. Only the kinds in LATE_KINDS are taken; moving and
 * carrying top-three items are dropped, because they plan the day ahead.
 */

const isDuplicate = (e: unknown) => (e as { code?: string } | null)?.code === "23505";
type Db = ReturnType<typeof createAdminClient>;

async function habitActive(db: Db, userId: string, card: string, day: string, habitId?: string) {
  let q = db.from("habits").select("id, active_from, retired_on").eq("user_id", userId).eq("card", card).lte("active_from", day);
  if (habitId) q = q.eq("id", habitId);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []).find((h) => h.retired_on === null || h.retired_on > day) ?? null;
}

async function saveTop(db: Db, userId: string, day: string, position: number, change: { text?: string; done?: boolean }) {
  const { data: existing, error: lookup } = await db.from("daily_items").select("id, text").eq("user_id", userId).eq("day", day).eq("list", "top3").eq("position", position).maybeSingle();
  if (lookup) throw lookup;
  const fields: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (change.text !== undefined) fields.text = cleanText(change.text);
  if (change.done !== undefined) {
    if (change.done && !(existing?.text ?? "").trim() && !fields.text) return; // nothing to tick
    fields.done_at = change.done ? new Date().toISOString() : null;
  }
  const { error } = existing
    ? await db.from("daily_items").update(fields).eq("id", existing.id).eq("user_id", userId)
    : await db.from("daily_items").insert({ user_id: userId, day, list: "top3", position, text: "", ...fields });
  if (error) throw error;
}

/**
 * Saves a late tap to its own day. Returns a message for the person if it couldn't be added
 * (not retried), or throws on a passing database problem (the device tries again).
 */
export async function saveLateTap(userId: string, tap: Tap): Promise<string | void> {
  const db = createAdminClient();
  const day = tap.day;
  switch (tap.kind) {
    case "water": {
      const habit = await habitActive(db, userId, "water", day);
      if (!habit) return;
      if (tap.delta === 1) {
        const { error } = await db.from("log_entries").insert({ user_id: userId, habit_id: habit.id, day, client_id: tap.id, logged_at: new Date(tap.at!).toISOString() });
        if (error && !isDuplicate(error)) throw error;
        return;
      }
      const { data: already } = await db.from("log_entries").select("id").eq("user_id", userId).eq("undo_client_id", tap.id).maybeSingle();
      if (already) return;
      const { data: last, error: lookup } = await db
        .from("log_entries")
        .select("id")
        .eq("user_id", userId)
        .eq("habit_id", habit.id)
        .eq("day", day)
        .is("undone_at", null)
        .order("logged_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (lookup) throw lookup;
      if (!last) return;
      const { error } = await db.from("log_entries").update({ undone_at: new Date().toISOString(), undo_client_id: tap.id }).eq("id", last.id).eq("user_id", userId).is("undone_at", null);
      if (error && !isDuplicate(error)) throw error;
      return;
    }
    case "supplement": {
      const habit = await habitActive(db, userId, "supplements", day, tap.habitId);
      if (!habit) return;
      const { data: active, error: listError } = await db.from("log_entries").select("id").eq("user_id", userId).eq("habit_id", habit.id).eq("day", day).is("undone_at", null);
      if (listError) throw listError;
      if (tap.taken) {
        if (active && active.length) return;
        const { error } = await db.from("log_entries").insert({ user_id: userId, habit_id: habit.id, day, logged_at: new Date(tap.at!).toISOString() });
        if (error) throw error;
      } else if (active && active.length) {
        const { error } = await db
          .from("log_entries")
          .update({ undone_at: new Date().toISOString() })
          .eq("user_id", userId)
          .in(
            "id",
            active.map((a) => a.id),
          );
        if (error) throw error;
      }
      return;
    }
    case "topText":
      return saveTop(db, userId, day, tap.position, { text: tap.text });
    case "topDone":
      return saveTop(db, userId, day, tap.position, { done: tap.done });
    case "checkin": {
      const note = cleanText(tap.note, 280);
      const { data: existing, error: lookup } = await db.from("checkins").select("id").eq("user_id", userId).eq("day", day).eq("part", tap.part).maybeSingle();
      if (lookup) throw lookup;
      const { error } = existing
        ? await db.from("checkins").update({ mood: tap.mood, note, updated_at: new Date().toISOString() }).eq("id", existing.id).eq("user_id", userId)
        : await db.from("checkins").insert({ user_id: userId, day, part: tap.part, mood: tap.mood, note });
      if (error) throw error;
      return;
    }
    case "gratAdd": {
      const t = cleanText(tap.text);
      if (!t) return;
      // Saved even if the gratitude goal started later: the words are kept, the day just isn't scored on them.
      const { data: already } = await db.from("daily_items").select("id").eq("user_id", userId).eq("client_id", tap.id).maybeSingle();
      if (already) return;
      const { data: rows, error: lookup } = await db.from("daily_items").select("id, position, text").eq("user_id", userId).eq("day", day).eq("list", "gratitude");
      if (lookup) throw lookup;
      if ((rows ?? []).some((r) => r.text.trim() === t)) return;
      const used = new Set((rows ?? []).filter((r) => r.text.trim()).map((r) => r.position));
      const free = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].find((p) => !used.has(p));
      if (!free) return;
      const blank = (rows ?? []).find((r) => r.position === free);
      const { error } = blank
        ? await db.from("daily_items").update({ text: t, updated_at: new Date().toISOString() }).eq("id", blank.id).eq("user_id", userId)
        : await db.from("daily_items").insert({ user_id: userId, day, list: "gratitude", position: free, text: t, client_id: tap.id });
      if (error && !isDuplicate(error)) throw error;
      return;
    }
    case "habit":
    case "habitDone": {
      const { data: found, error: lookup } = await db
        .from("habits")
        .select("id, kind, card, active_from, retired_on")
        .eq("user_id", userId)
        .eq("id", tap.habitId)
        .in("card", ["custom", "mealprep", "workout"])
        .lte("active_from", day)
        .maybeSingle();
      if (lookup) throw lookup;
      if (!found || (found.retired_on !== null && found.retired_on <= day)) return;
      const at = new Date(tap.at!).toISOString();
      if (tap.kind === "habit") {
        if (found.kind !== "count") return;
        if (tap.delta === 1) {
          const { error } = await db.from("log_entries").insert({ user_id: userId, habit_id: found.id, day, client_id: tap.id, logged_at: at });
          if (error && !isDuplicate(error)) throw error;
          return;
        }
        const { data: already } = await db.from("log_entries").select("id").eq("user_id", userId).eq("undo_client_id", tap.id).maybeSingle();
        if (already) return;
        const { data: last, error: lastErr } = await db
          .from("log_entries")
          .select("id")
          .eq("user_id", userId)
          .eq("habit_id", found.id)
          .eq("day", day)
          .is("undone_at", null)
          .order("logged_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (lastErr) throw lastErr;
        if (!last) return;
        const { error } = await db.from("log_entries").update({ undone_at: new Date().toISOString(), undo_client_id: tap.id }).eq("id", last.id).eq("user_id", userId).is("undone_at", null);
        if (error && !isDuplicate(error)) throw error;
        return;
      }
      if (found.kind !== "yesno") return;
      // Only entries older than this tap give way to it; a newer tick or untick (another device) stands.
      const { data: newer } = await db.from("log_entries").select("id").eq("user_id", userId).eq("habit_id", found.id).eq("day", day).or(`logged_at.gt."${at}",undone_at.gt."${at}"`).limit(1);
      if (newer?.length) return;
      const { data: active, error: listErr } = await db.from("log_entries").select("id").eq("user_id", userId).eq("habit_id", found.id).eq("day", day).is("undone_at", null).lt("logged_at", at);
      if (listErr) throw listErr;
      if (tap.done) {
        if (active?.length) return;
        const { error } = await db.from("log_entries").insert({ user_id: userId, habit_id: found.id, day, client_id: tap.id, logged_at: at });
        if (error && !isDuplicate(error)) throw error;
      } else if (active?.length) {
        const { error } = await db
          .from("log_entries")
          .update({ undone_at: new Date().toISOString() })
          .eq("user_id", userId)
          .in(
            "id",
            active.map((a) => a.id),
          );
        if (error) throw error;
      }
      return;
    }
    case "meal": {
      // Meals count only once the meals habit exists that day (it's made with the first meal logged).
      let meals = await habitActive(db, userId, "meals", day);
      if (!meals) {
        // The very first meal was logged offline: start meals from that day.
        const { data: any, error: anyErr } = await db.from("habits").select("id, active_from").eq("user_id", userId).eq("card", "meals").maybeSingle();
        if (anyErr) throw anyErr;
        if (any) {
          // Meals were started (on another device) after this day: start them from this day instead.
          const { error } = await db.from("habits").update({ active_from: day }).eq("id", any.id).eq("user_id", userId).gt("active_from", day);
          if (error) throw error;
        } else {
          const { error } = await db.from("habits").insert({ user_id: userId, card: "meals", kind: "count", direction: "at_most", name: "Meals", active_from: day });
          if (error && !isDuplicate(error)) throw error;
        }
        meals = await habitActive(db, userId, "meals", day);
        if (!meals) return;
      }
      const { data: already, error: firstErr } = await db.from("meal_logs").select("id").eq("user_id", userId).eq("client_id", tap.id).maybeSingle();
      if (firstErr && ["42P01", "PGRST205", "42703"].includes(firstErr.code ?? "")) return "Logging meals needs Ember's database update 0009.";
      if (already) return;
      const at = new Date(tap.at!).toISOString();
      // Entries made after this tap (on another device) stay; older ones give way to it.
      const { data: older, error: listErr } = await db
        .from("meal_logs")
        .select("id")
        .eq("user_id", userId)
        .eq("day", day)
        .eq("meal", tap.meal)
        .is("undone_at", null)
        .lt("logged_at", at);
      if (listErr) throw listErr;
      if (older?.length) {
        const { error } = await db
          .from("meal_logs")
          .update({ undone_at: new Date().toISOString() })
          .eq("user_id", userId)
          .in(
            "id",
            older.map((o) => o.id),
          );
        if (error) throw error;
      }
      if (tap.state) {
        const { error } = await db.from("meal_logs").insert({ user_id: userId, day, meal: tap.meal, state: tap.state, client_id: tap.id, logged_at: at });
        if (error && !isDuplicate(error)) throw error;
      }
      return;
    }
    case "reach": {
      const { data: person, error: pErr } = await db.from("people").select("id, added_on").eq("user_id", userId).eq("id", tap.personId).maybeSingle();
      if (pErr && ["42P01", "PGRST205", "42703"].includes(pErr.code ?? "")) return "Reach-outs need Ember's database update 0012.";
      if (pErr) throw pErr;
      if (!person) return "A reach-out from an earlier day couldn't be added: that person was removed.";
      const { data: already, error: firstErr } = await db.from("reach_outs").select("id").eq("user_id", userId).eq("client_id", tap.id).maybeSingle();
      if (firstErr) throw firstErr;
      if (already) return;
      const at = new Date(tap.at!).toISOString();
      const { data: active, error: listErr } = await db.from("reach_outs").select("id, logged_at").eq("user_id", userId).eq("person_id", person.id).eq("day", day).is("undone_at", null);
      if (listErr) throw listErr;
      if (tap.done) {
        if (active?.length) return;
        const { error } = await db.from("reach_outs").insert({ user_id: userId, person_id: person.id, day, client_id: tap.id, logged_at: at });
        if (error && !isDuplicate(error)) throw error;
        return;
      }
      // Undo only what was marked before this tap was made; a newer mark (another device) stays.
      const older = (active ?? []).filter((a) => Date.parse(a.logged_at) < tap.at!);
      if (older.length) {
        const { error } = await db
          .from("reach_outs")
          .update({ undone_at: new Date().toISOString() })
          .eq("user_id", userId)
          .in(
            "id",
            older.map((o) => o.id),
          );
        if (error) throw error;
      }
      return;
    }
    case "session": {
      const { data: exp, error: expErr } = await db.from("experiments").select("id, status, start_day, end_day").eq("user_id", userId).eq("id", tap.experimentId).maybeSingle();
      if (expErr && ["42P01", "PGRST205", "42703"].includes(expErr.code ?? "")) return "Workout experiments need Ember's database update 0011.";
      if (expErr) throw expErr;
      // Only on the experiment's 7 days, up to the day it finished if that was sooner (the database's rule for today).
      if (!exp?.start_day || day < exp.start_day || day > addDays(exp.start_day, 6) || (exp.end_day && day > exp.end_day)) return "A workout rating from an earlier day couldn't be added: the experiment wasn't running that day.";
      const { data: already, error: firstErr } = await db.from("experiment_sessions").select("id").eq("user_id", userId).eq("client_id", tap.id).maybeSingle();
      if (firstErr) throw firstErr;
      if (already) return;
      const at = new Date(tap.at!).toISOString();
      // Ratings made after this tap (on another device) stay; older ones give way to it.
      const { data: older, error: listErr } = await db
        .from("experiment_sessions")
        .select("id")
        .eq("user_id", userId)
        .eq("experiment_id", exp.id)
        .eq("day", day)
        .is("undone_at", null)
        .lt("logged_at", at);
      if (listErr) throw listErr;
      if (tap.enjoyment !== null) {
        const { error } = await db
          .from("experiment_sessions")
          .insert({ user_id: userId, experiment_id: exp.id, day, enjoyment: tap.enjoyment, note: cleanText(tap.note, 200), client_id: tap.id, logged_at: at });
        if (error && !isDuplicate(error)) throw error;
      }
      if (older?.length) {
        const { error } = await db
          .from("experiment_sessions")
          .update({ undone_at: new Date().toISOString() })
          .eq("user_id", userId)
          .in(
            "id",
            older.map((o) => o.id),
          );
        if (error) throw error;
      }
      return;
    }
    case "gratEdit": {
      const { error } = await db
        .from("daily_items")
        .update({ text: cleanText(tap.text), updated_at: new Date().toISOString() })
        .eq("user_id", userId)
        .eq("day", day)
        .eq("list", "gratitude")
        .eq("position", tap.position);
      if (error) throw error;
      return;
    }
    default:
      return "A change to an earlier day's top three reached Ember after midnight, so it wasn't saved.";
  }
}

/**
 * Scores one closed day again after a late tap, replacing its summary rows, so streaks and
 * This week include the tap. A day not yet summarized is left for the normal rollover.
 */
export async function rescoreDay(userId: string, day: string): Promise<void> {
  const db = createAdminClient();
  const { data: marker, error: markerError } = await db.from("day_summaries").select("day").eq("user_id", userId).eq("day", day).eq("key", "day").maybeSingle();
  if (markerError) throw markerError;
  if (!marker) return;

  const [habits, targets, logs, items, checkins, meals, sessions] = await Promise.all([
    allHabits(db, userId, day),
    db.from("habit_targets").select("habit_id, target, effective_from").eq("user_id", userId).lte("effective_from", day),
    db.from("log_entries").select("habit_id, value, undone_at").eq("user_id", userId).eq("day", day).is("undone_at", null),
    db.from("daily_items").select("position, text, done_at, list").eq("user_id", userId).eq("day", day),
    db.from("checkins").select("part, mood, note").eq("user_id", userId).eq("day", day),
    allMeals(db, userId, day, day),
    allSessions(db, userId, day, day),
  ]);
  const err = targets.error ?? logs.error ?? items.error ?? checkins.error;
  if (err) throw err;

  const rows = summarizeDay(day, {
    habits,
    targets: (targets.data ?? []) as TargetRow[],
    logs: (logs.data ?? []) as LogRow[],
    items: (items.data ?? []) as ItemRow[],
    checkins: (checkins.data ?? []) as CheckinRow[],
    meals,
    sessions,
  }).map((r) => ({ ...r, user_id: userId, written_at: new Date().toISOString() }));

  // written_at marks when the day was last worked out (so a missed re-score can be spotted).
  const { error } = await db.from("day_summaries").upsert(rows, { onConflict: "user_id,day,key" });
  if (error) throw error;
  // A group that no longer has a result that day (rare) loses its old row.
  const keys = rows.map((r) => r.key);
  const { error: delError } = await db.from("day_summaries").delete().eq("user_id", userId).eq("day", day).not("key", "in", `(${keys.map((k) => `"${k}"`).join(",")})`);
  if (delError) throw delError;
}
