"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dayKey } from "@/lib/day";
import { clearFeedEvents, loadEvents, refreshFeeds } from "@/lib/calendar/sync";
import { FeedError, fetchFeedText, normalizeFeedUrl } from "@/lib/calendar/safe-fetch";
import { FEED_COLOR_IDS, type Agenda, type FeedColor } from "@/lib/calendar/types";

/**
 * Calendar feeds (Sprint 2.1). People add and change their own feeds through their own session
 * (row rules apply); reading a feed and storing its events is done by the server.
 */

/** Reads the calendars, then returns today's events. Called when Today opens, on coming back to it, and on pull to refresh (`force`). */
export async function refreshCalendar(force = false): Promise<Agenda> {
  const user = await requireUser();
  await refreshFeeds(user.id, { force: force === true }).catch((e) => console.error("Calendar refresh failed", e));
  const today = dayKey();
  return loadEvents(await createClient(), today, today);
}

type Saved = { ok: true } | { ok: false; error: string };
type FeedFields = { name: string; url: string; color: FeedColor; showsOn: "today" | "week"; kidsDays: boolean };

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
    .insert({ name: cleanName(f.name), url: f.url.trim().slice(0, 2000), color: f.color, shows_on: f.showsOn, kids_days: f.kidsDays })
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
