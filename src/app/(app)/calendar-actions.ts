"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dayKey } from "@/lib/day";
import { clearFeedEvents, loadEvents, refreshFeeds } from "@/lib/calendar/sync";
import { FeedError, fetchFeedText, normalizeFeedUrl } from "@/lib/calendar/safe-fetch";
import { cleanKidsMatch, FEED_COLOR_IDS, WINDOW_AFTER, WINDOW_BEFORE, type Agenda, type FeedColor } from "@/lib/calendar/types";
import { addLife, changeLife, disconnectGoogle as disconnect, refreshLife, removeLife } from "@/lib/google/life";
import { GoogleAuthError } from "@/lib/google/client";
import { checkInput, clashes, denverToUtc, type EventInput } from "@/lib/google/map";
import { addDays } from "@/lib/day-data/build";

/**
 * Calendar feeds (Sprint 2.1). People add and change their own feeds through their own session
 * (row rules apply); reading a feed and storing its events is done by the server.
 */

/** Reads the calendars, then returns one week's events (Monday to Sunday), for the Week view. */
export async function refreshWeek(monday: string, force = false): Promise<Agenda> {
  const user = await requireUser();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(monday)) throw new Error("Not a week");
  await Promise.all([
    refreshFeeds(user.id, { force: force === true }).catch((e) => console.error("Calendar refresh failed", e)),
    refreshLife(user.id, { force: force === true }).catch(() => undefined),
  ]);
  return loadEvents(await createClient(), monday, addDays(monday, 6), "week");
}

/** Reads the calendars, then returns today's events. Called when Today opens, on coming back to it, and on pull to refresh (`force`). */
export async function refreshCalendar(force = false): Promise<Agenda> {
  const user = await requireUser();
  await Promise.all([
    refreshFeeds(user.id, { force: force === true }).catch((e) => console.error("Calendar refresh failed", e)),
    refreshLife(user.id, { force: force === true }).catch(() => undefined), // a failure shows on Settings
  ]);
  const today = dayKey();
  return loadEvents(await createClient(), today, addDays(today, 6)); // the week ahead too, for "kids with you" on Today
}

type Saved = { ok: true } | { ok: false; error: string };
type FeedFields = { name: string; url: string; color: FeedColor; showsOn: "today" | "week"; kidsDays: boolean; kidsMatch?: string | null };

const cleanName = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, 40);

function check(f: Partial<FeedFields>): string | null {
  if (f.name !== undefined && !cleanName(f.name)) return "Give the calendar a name.";
  if (f.color !== undefined && !FEED_COLOR_IDS.includes(f.color)) return "Pick a colour.";
  if (f.showsOn !== undefined && f.showsOn !== "today" && f.showsOn !== "week") return "Choose where it shows.";
  return null;
}

/** Adds a feed after checking its link really is a calendar, then reads its events straight away. */
export async function addFeed(f: FeedFields): Promise<Saved> {
  const user = await requireUser();
  const problem = check(f);
  if (problem) return { ok: false, error: problem };
  let text: string;
  try {
    text = await fetchFeedText(normalizeFeedUrl(f.url).toString());
  } catch (e) {
    return { ok: false, error: e instanceof FeedError ? e.message : "Couldn't read that calendar." };
  }
  const supabase = await createClient();
  const { count } = await supabase.from("calendar_feeds").select("id", { count: "exact", head: true }).is("removed_at", null);
  if ((count ?? 0) >= 20) return { ok: false, error: "That's the most calendars Ember keeps (20)." };
  const { data, error } = await supabase
    .from("calendar_feeds")
    .insert({
      name: cleanName(f.name),
      url: f.url.trim().slice(0, 2000),
      color: f.color,
      shows_on: f.showsOn,
      kids_days: f.kidsDays,
      ...(f.kidsDays && cleanKidsMatch(f.kidsMatch) ? { kids_match: cleanKidsMatch(f.kidsMatch) } : {}), // only sent when set, so adding works before 0008
    })
    .select("id")
    .single();
  if (error || !data) return { ok: false, error: "That didn't save. Try again." };
  await refreshFeeds(user.id, { onlyFeed: data.id, text }).catch(() => undefined); // reuses what was just read; a failure shows on its row
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Changes a feed's name, link, colour, where it shows, or whether it marks kids' days. A new link is checked first. */
export async function updateFeed(id: string, f: Partial<FeedFields>): Promise<Saved> {
  const user = await requireUser();
  const problem = check(f);
  if (problem) return { ok: false, error: problem };
  const fields: Record<string, unknown> = {};
  let text: string | undefined;
  if (f.name !== undefined) fields.name = cleanName(f.name);
  if (f.color !== undefined) fields.color = f.color;
  if (f.showsOn !== undefined) fields.shows_on = f.showsOn;
  if (f.kidsDays !== undefined) fields.kids_days = f.kidsDays;
  if (f.kidsMatch !== undefined) fields.kids_match = cleanKidsMatch(f.kidsMatch);
  if (f.url !== undefined) {
    try {
      text = await fetchFeedText(normalizeFeedUrl(f.url).toString());
    } catch (e) {
      return { ok: false, error: e instanceof FeedError ? e.message : "Couldn't read that calendar." };
    }
    fields.url = f.url.trim().slice(0, 2000);
  }
  const supabase = await createClient();
  const { data, error } = await supabase.from("calendar_feeds").update(fields).eq("id", id).is("removed_at", null).select("id");
  if (error || !data?.length) return { ok: false, error: "That didn't save. Try again." };
  if (f.url !== undefined) await refreshFeeds(user.id, { onlyFeed: id, force: true, text }).catch(() => undefined);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function pauseFeed(id: string, paused: boolean): Promise<Saved> {
  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase.from("calendar_feeds").update({ paused }).eq("id", id).is("removed_at", null).select("id");
  if (error || !data?.length) return { ok: false, error: "That didn't save. Try again." };
  if (!paused) await refreshFeeds(user.id, { onlyFeed: id }).catch(() => undefined);
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Removes a feed from Ember. Its events disappear from Ember only; nothing changes at the source. */
export async function removeFeed(id: string): Promise<Saved> {
  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase.from("calendar_feeds").update({ removed_at: new Date().toISOString() }).eq("id", id).is("removed_at", null).select("id");
  if (error || !data?.length) return { ok: false, error: "That didn't save. Try again." };
  await clearFeedEvents(user.id, id).catch((e) => console.error("Clearing a removed feed's events failed", e));
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Reads one feed again now (the "Try again" on a failing feed). */
export async function retryFeed(id: string): Promise<Saved> {
  const user = await requireUser();
  const supabase = await createClient();
  const { data } = await supabase.from("calendar_feeds").select("id").eq("id", id).is("removed_at", null).maybeSingle();
  if (!data) return { ok: false, error: "That calendar wasn't found." };
  const r = await refreshFeeds(user.id, { onlyFeed: id });
  revalidatePath("/", "layout");
  return r.failed ? { ok: false, error: "Still couldn't read it." } : { ok: true };
}


/* ---------- The Life calendar (Sprint 2.2) ---------- */

type EventSaved = { ok: true; agenda: Agenda; clash: string | null } | { ok: false; error: string };

const lifeProblem = (e: unknown) =>
  e instanceof GoogleAuthError ? e.message : "Google didn't take that change. Check your connection and try again.";

/** The day's events after a change, and a note if the event overlaps another one. */
async function afterChange(input: EventInput, skipUid?: string): Promise<EventSaved> {
  const supabase = await createClient();
  const today = dayKey();
  const agenda = await loadEvents(supabase, today, addDays(today, 6)); // Today looks a week ahead for the kids' days
  let clash: string | null = null;
  if (!input.allDay) {
    const all = input.day >= today && input.day <= addDays(today, 6) ? agenda : await loadEvents(supabase, input.day, input.day);
    // Clashes are with calendar-feed events (the kids' schedule, school), as the spec describes.
    const others = all.events.filter((e) => e.source === "feed" && e.uid !== skipUid && e.startDay <= input.day && e.endDay >= input.day);
    const hit = clashes(others, denverToUtc(input.day, input.start!).toISOString(), denverToUtc(input.day, input.end!).toISOString());
    if (hit.length) clash = `Overlaps ${hit.map((h) => h.title).slice(0, 2).join(" and ")}.`;
  }
  return { ok: true, agenda, clash };
}

function cleanInput(i: EventInput): EventInput {
  return { title: String(i.title ?? ""), day: String(i.day ?? ""), allDay: Boolean(i.allDay), start: i.start, end: i.end, location: i.location ? String(i.location) : undefined };
}

/** Adds one of your own events: written to the Life calendar in Google first, then shown. */
export async function addEvent(raw: EventInput): Promise<EventSaved> {
  const user = await requireUser();
  const input = cleanInput(raw);
  const problem = checkInput(input);
  if (problem) return { ok: false, error: problem };
  if (!inWindow(input.day)) return { ok: false, error: WINDOW_NOTE };
  try {
    const uid = await addLife(user.id, input);
    revalidatePath("/", "layout");
    return afterChange(input, uid);
  } catch (e) {
    return { ok: false, error: lifeProblem(e) };
  }
}

/** One of this person's own Life events (row rules limit the lookup to them). */
async function lifeEvent(id: string): Promise<{ uid: string; startDay: string; endDay: string } | null> {
  const { data } = await (await createClient()).from("events").select("uid, start_day, end_day").eq("id", id).eq("source", "life").maybeSingle();
  return data ? { uid: data.uid, startDay: data.start_day, endDay: data.end_day } : null;
}
async function lifeUid(id: string): Promise<string | null> {
  return (await lifeEvent(id))?.uid ?? null;
}

/** Ember keeps calendars from a week back to three months ahead, so events outside that would vanish from it. */
const WINDOW_NOTE = "Ember keeps calendars from a week ago to three months ahead. Add events further out in Google Calendar.";
const inWindow = (day: string) => day >= addDays(dayKey(), -WINDOW_BEFORE) && day <= addDays(dayKey(), WINDOW_AFTER);

/** A YYYY-MM-DD date that exists (not February 31). */
function realDay(day: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  try {
    return addDays(day, 0) === day;
  } catch {
    return false; // month 13 and the like
  }
}

/**
 * Changes one of your own events. With `timesChanged` false only the name changes, and the event
 * keeps its own days and times in Google. An event spanning several days keeps its dates (they're
 * changed in Google Calendar). Calendar-feed events can't be changed.
 */
export async function changeEvent(id: string, raw: EventInput, timesChanged = false): Promise<EventSaved> {
  const user = await requireUser();
  const input = cleanInput(raw);
  const ev = await lifeEvent(id);
  if (!ev) return { ok: false, error: "That event can't be changed here." };
  if (timesChanged === true) {
    if (ev.startDay !== ev.endDay) return { ok: false, error: "This event runs over more than one day. Change its dates in Google Calendar." };
    // A new day only when the event is dragged to one (the Week view); otherwise it stays on its own day.
    if (!realDay(input.day)) return { ok: false, error: "That isn't a real date." };
    if (!inWindow(input.day)) return { ok: false, error: WINDOW_NOTE };
    const problem = checkInput(input);
    if (problem) return { ok: false, error: problem };
  } else if (!input.title.trim()) {
    return { ok: false, error: "Give the event a name." };
  }
  const uid = ev.uid;
  try {
    await changeLife(user.id, uid, input, timesChanged === true);
    revalidatePath("/", "layout");
    return timesChanged === true ? afterChange(input, uid) : afterChange({ ...input, allDay: true }, uid); // a rename doesn't need a clash check
  } catch (e) {
    return { ok: false, error: lifeProblem(e) };
  }
}

/** Removes one of your own events, from Google too. */
export async function removeEvent(id: string): Promise<EventSaved> {
  const user = await requireUser();
  const uid = await lifeUid(id);
  if (!uid) return { ok: false, error: "That event can't be removed here." };
  try {
    await removeLife(user.id, uid);
    revalidatePath("/", "layout");
    const today = dayKey();
    return { ok: true, agenda: await loadEvents(await createClient(), today, addDays(today, 6)), clash: null };
  } catch (e) {
    return { ok: false, error: lifeProblem(e) };
  }
}

/** Disconnects Google. The Life calendar and its events stay in Google; Ember just stops using them. */
export async function disconnectGoogle(): Promise<Saved> {
  const user = await requireUser();
  try {
    await disconnect(user.id);
  } catch (e) {
    console.error("Disconnecting Google failed", e);
    return { ok: false, error: "That didn't finish. Try again." };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}
