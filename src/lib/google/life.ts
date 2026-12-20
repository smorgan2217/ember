import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { addDays } from "@/lib/day-data/build";
import { dayKey } from "@/lib/day";
import { WINDOW_AFTER, WINDOW_BEFORE } from "@/lib/calendar/types";
import { seal, unseal } from "./crypto";
import { accessToken, gcal, GoogleAuthError, GoogleError, revoke } from "./client";
import { fromGoogle, nameOnly, toGoogle, type EventInput, type GoogleEvent, type LifeRow } from "./map";

/**
 * The Life calendar: a calendar called "Life" that Ember creates in the person's Google account.
 * Ember writes to Google first, then stores a copy, so the two never disagree. All of this uses
 * the secret key; callers must have checked the person with requireUser() first, and every query
 * is limited to that person's user ID.
 */

type Conn = { user_id: string; refresh_token: string; calendar_id: string | null; fail_count: number };

async function connection(userId: string): Promise<Conn | null> {
  const { data, error } = await createAdminClient().from("google_connections").select("user_id, refresh_token, calendar_id, fail_count").eq("user_id", userId).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

/** A Google token and the Life calendar's ID, making the calendar if it's missing (deleted in Google). */
async function access(userId: string): Promise<{ token: string; calendarId: string }> {
  const conn = await connection(userId);
  if (!conn) throw new GoogleAuthError("Connect Google in Settings first.");
  let token: string;
  try {
    token = await accessToken(unseal(conn.refresh_token));
  } catch (e) {
    if (e instanceof GoogleAuthError) await noteFailure(userId, conn.fail_count, e.message);
    throw e;
  }
  let calendarId = conn.calendar_id;
  if (calendarId) {
    try {
      await gcal(token, "GET", `/calendars/${encodeURIComponent(calendarId)}`);
    } catch (e) {
      // Only "not found" or "gone" means it was deleted. A 403 can be Google asking Ember to slow down.
      if (!(e instanceof GoogleError && (e.status === 404 || e.status === 410))) throw e;
      calendarId = null; // the Life calendar was deleted in Google: make a new one
    }
  }
  if (!calendarId) calendarId = await createLifeCalendar(userId, token);
  return { token, calendarId };
}

export async function createLifeCalendar(userId: string, token: string): Promise<string> {
  const cal = await gcal<{ id: string }>(token, "POST", "/calendars", { summary: "Life", description: "Made by Ember (ember.idlefalse.com)", timeZone: "America/Denver" });
  const { error } = await createAdminClient().from("google_connections").update({ calendar_id: cal.id }).eq("user_id", userId);
  if (error) throw new Error(error.message);
  return cal.id;
}

async function noteFailure(userId: string, failCount: number, message: string) {
  await createAdminClient().from("google_connections").update({ fail_count: failCount + 1, last_error: message, refreshing_until: null }).eq("user_id", userId);
}

/** Saves a new connection (replacing any earlier one) with the token locked. */
export async function saveConnection(userId: string, refreshToken: string, email: string): Promise<void> {
  const db = createAdminClient();
  const { data: old } = await db.from("google_connections").select("calendar_id, refresh_token").eq("user_id", userId).maybeSingle();
  if (old?.refresh_token) {
    // Reconnecting: tell Google to forget the earlier sign-in, so only one stays valid.
    try {
      await revoke(unseal(old.refresh_token));
    } catch {
      /* already gone, or sealed with an older key */
    }
  }
  const { error } = await db.from("google_connections").upsert(
    {
      user_id: userId,
      google_email: email.slice(0, 200),
      refresh_token: seal(refreshToken),
      calendar_id: old?.calendar_id ?? null, // reconnecting keeps the same Life calendar if it still exists
      connected_at: new Date().toISOString(),
      fail_count: 0,
      last_error: null,
      refreshing_until: null,
    },
    { onConflict: "user_id" },
  );
  if (error) throw new Error(error.message);
}

/** Reads the Life calendar from Google and replaces Ember's copy (one sync at a time). */
export async function refreshLife(userId: string, opts: { force?: boolean } = {}): Promise<void> {
  const db = createAdminClient();
  const now = new Date();
  const conn = await db.from("google_connections").select("last_synced_at, fail_count").eq("user_id", userId).maybeSingle();
  if (!conn.data) return; // not connected
  if (!opts.force && conn.data.last_synced_at && now.getTime() - Date.parse(conn.data.last_synced_at) < 60_000) return;
  const { data: claimed } = await db
    .from("google_connections")
    .update({ refreshing_until: new Date(now.getTime() + 60_000).toISOString() })
    .eq("user_id", userId)
    .or(`refreshing_until.is.null,refreshing_until.lt.${now.toISOString()}`)
    .select("user_id");
  if (!claimed?.length) return;
  try {
    const { token, calendarId } = await access(userId);
    const today = dayKey();
    const timeMin = new Date(`${addDays(today, -WINDOW_BEFORE - 1)}T00:00:00Z`).toISOString();
    const timeMax = new Date(`${addDays(today, WINDOW_AFTER + 2)}T00:00:00Z`).toISOString();
    const rows: LifeRow[] = [];
    let page: string | undefined;
    for (let i = 0; i < 5; i++) {
      const q = new URLSearchParams({ singleEvents: "true", timeMin, timeMax, maxResults: "2500", showDeleted: "false", ...(page ? { pageToken: page } : {}) });
      const r = await gcal<{ items?: GoogleEvent[]; nextPageToken?: string }>(token, "GET", `/calendars/${encodeURIComponent(calendarId)}/events?${q}`);
      for (const e of r.items ?? []) {
        const row = fromGoogle(e);
        if (row) rows.push(row);
      }
      page = r.nextPageToken;
      if (!page) break;
    }
    const { error } = await db.rpc("replace_life_events", { p_user: userId, p_rows: rows.slice(0, 3000) });
    if (error) throw new Error(error.message);
    await db.from("google_connections").update({ last_synced_at: now.toISOString(), fail_count: 0, last_error: null, refreshing_until: null }).eq("user_id", userId);
  } catch (e) {
    const message = e instanceof GoogleAuthError ? e.message : "Couldn't read the Life calendar from Google. Ember will try again.";
    if (!(e instanceof GoogleAuthError)) console.error("Life calendar sync failed", e);
    await noteFailure(userId, conn.data.fail_count, message);
    throw e;
  }
}

async function store(userId: string, e: GoogleEvent) {
  const row = fromGoogle(e);
  if (!row) return;
  const db = createAdminClient();
  const { data: still } = await db.from("google_connections").select("user_id").eq("user_id", userId).maybeSingle();
  if (!still) return; // disconnected in the meantime: keep nothing
  const { data: existing } = await db.from("events").select("id").eq("user_id", userId).eq("source", "life").eq("uid", row.uid).maybeSingle();
  const fields = { ...row, user_id: userId, source: "life", updated_at: new Date().toISOString() };
  const { error } = existing ? await db.from("events").update(fields).eq("id", existing.id).eq("user_id", userId) : await db.from("events").insert(fields);
  if (error) throw new Error(error.message);
}

/** Adds an event to the Life calendar in Google, then to Ember's copy. Returns its ID. */
export async function addLife(userId: string, input: EventInput): Promise<string> {
  const { token, calendarId } = await access(userId);
  const created = await gcal<GoogleEvent>(token, "POST", `/calendars/${encodeURIComponent(calendarId)}/events`, toGoogle(input));
  await store(userId, created);
  return created.id;
}

/**
 * Changes a Life event in Google, then in Ember's copy. Only events in this person's Life calendar.
 * With `timesChanged` false only the name and place change, so the event keeps its own days and
 * times (a several-day trip stays several days).
 */
export async function changeLife(userId: string, uid: string, input: EventInput, timesChanged: boolean): Promise<void> {
  const { token, calendarId } = await access(userId);
  const body = timesChanged ? toGoogle(input, true) : nameOnly(input);
  const updated = await gcal<GoogleEvent>(token, "PATCH", `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(uid)}`, body);
  await store(userId, updated);
}

/** Removes a Life event from Google, then from Ember's copy. */
export async function removeLife(userId: string, uid: string): Promise<void> {
  const { token, calendarId } = await access(userId);
  try {
    await gcal(token, "DELETE", `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(uid)}`);
  } catch (e) {
    if (!(e instanceof GoogleError && (e.status === 404 || e.status === 410))) throw e; // already gone in Google
  }
  const { error } = await createAdminClient().from("events").delete().eq("user_id", userId).eq("source", "life").eq("uid", uid);
  if (error) throw new Error(error.message);
}

/** Disconnects Google: tells Google to forget Ember's access, and clears Ember's copy (the Life calendar stays in Google). */
export async function disconnectGoogle(userId: string): Promise<void> {
  const conn = await connection(userId);
  if (conn) {
    try {
      await revoke(unseal(conn.refresh_token));
    } catch {
      /* the token may already be gone; disconnecting still goes ahead */
    }
  }
  // The connection goes first: a refresh already under way then finds no connection and keeps nothing.
  const db = createAdminClient();
  const { error: e1 } = await db.from("google_connections").delete().eq("user_id", userId);
  const { error: e2 } = await db.from("events").delete().eq("user_id", userId).eq("source", "life");
  if (e1 || e2) throw new Error((e1 ?? e2)!.message);
}
