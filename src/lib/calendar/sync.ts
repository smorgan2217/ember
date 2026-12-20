import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { addDays } from "@/lib/day-data/build";
import { dayKey } from "@/lib/day";
import { parseFeed } from "./ics";
import { FeedError, fetchFeedText } from "./safe-fetch";
import { countsAsKids, type Agenda, type AgendaEvent, type FeedColor, MIN_REFRESH_MS, WINDOW_AFTER, WINDOW_BEFORE, FAILS_BEFORE_WARNING } from "./types";

/**
 * Reading calendar feeds into Ember. Feed events are a copy, kept for a window around today, so
 * people can read them but nobody can edit them: the server writes them with the secret key.
 * Callers must have checked the person with requireUser() first; every query here is limited to
 * that person's user ID.
 */

type FeedRow = { id: string; url: string; last_fetched_at: string | null; fail_count: number };

/**
 * Reads one feed and replaces its stored events with what the feed says now. Only one refresh of
 * a feed runs at a time (it claims the feed for a minute), and the rows it writes carry its own
 * run ID, so clearing old rows never depends on two servers' clocks.
 */
async function refreshOne(userId: string, feed: FeedRow, today: string, prefetched?: string): Promise<void> {
  const db = createAdminClient();
  const now = new Date().toISOString();
  const { data: claimed, error: claimError } = await db
    .from("calendar_feeds")
    .update({ refreshing_until: new Date(Date.now() + 60_000).toISOString() })
    .eq("id", feed.id)
    .eq("user_id", userId)
    .is("removed_at", null)
    .or(`refreshing_until.is.null,refreshing_until.lt.${now}`)
    .select("id");
  if (claimError) throw new Error(claimError.message);
  if (!claimed?.length) return; // another refresh is on it (or the feed was just removed)
  const runId = crypto.randomUUID();
  try {
    const text = prefetched ?? (await fetchFeedText(feed.url));
    const events = parseFeed(text, addDays(today, -WINDOW_BEFORE), addDays(today, WINDOW_AFTER), today);
    const rows = events.map((e) => ({
      user_id: userId,
      source: "feed",
      feed_id: feed.id,
      uid: e.uid,
      title: e.title,
      location: e.location,
      all_day: e.allDay,
      starts_at: e.startsAt,
      ends_at: e.endsAt,
      start_day: e.startDay,
      end_day: e.endDay,
      updated_at: now,
      run_id: runId,
    }));
    for (let i = 0; i < rows.length; i += 500) {
      const { error } = await db.from("events").upsert(rows.slice(i, i + 500), { onConflict: "user_id,feed_id,uid" });
      if (error) throw new Error(error.message);
    }
    // Anything the feed no longer has (or that fell out of the window) goes; it was only a copy.
    const { error: delError } = await db.from("events").delete().eq("user_id", userId).eq("feed_id", feed.id).or(`run_id.is.null,run_id.neq.${runId}`);
    if (delError) throw new Error(delError.message);
    const { data: after } = await db
      .from("calendar_feeds")
      .update({ last_fetched_at: now, fail_count: 0, last_error: null, refreshing_until: null })
      .eq("id", feed.id)
      .eq("user_id", userId)
      .select("removed_at")
      .maybeSingle();
    if (after?.removed_at) await clearFeedEvents(userId, feed.id); // removed while this ran
  } catch (e) {
    const message = e instanceof FeedError ? e.message : "Couldn't read this calendar. Ember will try again.";
    if (!(e instanceof FeedError)) console.error("Calendar refresh failed", e);
    await db
      .from("calendar_feeds")
      .update({ last_fetched_at: now, fail_count: feed.fail_count + 1, last_error: message, refreshing_until: null })
      .eq("id", feed.id)
      .eq("user_id", userId);
    throw e;
  }
}

/**
 * Reads the person's feeds not read in the last minute (all of them with `force`), or one feed now (`onlyFeed`).
 * Feeds are read side by side; one failing doesn't stop the others.
 */
export async function refreshFeeds(userId: string, opts: { onlyFeed?: string; force?: boolean; text?: string } = {}): Promise<{ failed: number }> {
  const db = createAdminClient();
  let q = db.from("calendar_feeds").select("id, url, last_fetched_at, fail_count").eq("user_id", userId).is("removed_at", null).eq("paused", false);
  if (opts.onlyFeed) q = q.eq("id", opts.onlyFeed);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  const due = (data ?? []).filter((f) => opts.force || opts.onlyFeed || !f.last_fetched_at || Date.now() - Date.parse(f.last_fetched_at) > MIN_REFRESH_MS);
  const today = dayKey();
  const results = await Promise.allSettled(due.map((f) => refreshOne(userId, f, today, opts.onlyFeed ? opts.text : undefined)));
  return { failed: results.filter((r) => r.status === "rejected").length };
}

/** Clears a removed feed's stored events (they were only a copy). */
export async function clearFeedEvents(userId: string, feedId: string): Promise<void> {
  const { error } = await createAdminClient().from("events").delete().eq("user_id", userId).eq("feed_id", feedId);
  if (error) throw new Error(error.message);
}

type FeedListRow = { id: string; name: string; color: string; shows_on: "today" | "week"; kids_days: boolean; kids_match?: string | null; paused: boolean; fail_count: number };

/** The person's feeds. Works before migration 0008 (kids_match) is applied, by asking again without it. */
async function feedRows(supabase: SupabaseClient): Promise<{ data: FeedListRow[] | null; error: unknown }> {
  const cols = "id, name, color, shows_on, kids_days, paused, fail_count";
  const first = await supabase.from("calendar_feeds").select(`${cols}, kids_match`).is("removed_at", null);
  if (!first.error) return { data: first.data as FeedListRow[], error: null };
  if (first.error.code !== "42703") return { data: null, error: first.error }; // anything but "no such column"
  const again = await supabase.from("calendar_feeds").select(cols).is("removed_at", null);
  return { data: again.data as FeedListRow[] | null, error: again.error };
}

/** The events touching the given days, for the signed-in person (row rules limit it to them). */
export async function loadEvents(supabase: SupabaseClient, fromDay: string, toDay: string, place: "today" | "week" = "today"): Promise<Agenda> {
  const [ev, feeds] = await Promise.all([
    supabase
      .from("events")
      .select("id, uid, title, location, all_day, starts_at, ends_at, start_day, end_day, source, feed_id")
      .lte("start_day", toDay)
      .gte("end_day", fromDay)
      .order("starts_at")
      .limit(1000),
    feedRows(supabase),
  ]);
  const g = await supabase.from("google_connections").select("google_email, fail_count, last_error").maybeSingle();
  const google = g.error || !g.data ? null : { email: g.data.google_email, problem: g.data.fail_count >= 2 ? g.data.last_error : null };
  if (ev.error || feeds.error) return { day: fromDay, events: [], feedCount: 0, failing: 0, loadFailed: true };
  const byId = new Map((feeds.data ?? []).map((f) => [f.id as string, f]));
  const events: AgendaEvent[] = [];
  const kids = new Set<string>(); // from every active kids' calendar, including ones shown on Week only
  for (const e of ev.data ?? []) {
    const f = e.feed_id ? byId.get(e.feed_id) : undefined;
    if (e.source === "feed" && f && !f.paused && countsAsKids(e.title, Boolean(f.kids_days), f.kids_match)) {
      for (let d = e.start_day < fromDay ? fromDay : e.start_day; d <= e.end_day && d <= toDay; d = addDays(d, 1)) kids.add(d);
    }
    if (e.source === "feed" && (!f || f.paused || (place === "today" && f.shows_on === "week"))) continue;
    events.push({
      id: e.id,
      uid: e.uid,
      title: e.title,
      location: e.location,
      allDay: e.all_day,
      startsAt: e.starts_at,
      endsAt: e.ends_at,
      startDay: e.start_day,
      endDay: e.end_day,
      source: e.source,
      feedName: f?.name ?? "Life",
      color: (f?.color ?? "orange") as FeedColor,
      kidsDays: e.source === "feed" && countsAsKids(e.title, Boolean(f?.kids_days), f?.kids_match),
    });
  }
  const live = (feeds.data ?? []).filter((f) => !f.paused);
  return {
    day: fromDay,
    events,
    kidsDays: [...kids].sort(),
    feedCount: live.length,
    pausedCount: (feeds.data ?? []).length - live.length,
    failing: live.filter((f) => f.fail_count >= FAILS_BEFORE_WARNING).length,
    google,
  };
}
