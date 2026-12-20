import { addDays } from "@/lib/day-data/build";
import { dayKey } from "@/lib/day";

/** One event from Google Calendar's API, as much of it as Ember uses. */
export type GoogleEvent = {
  id: string;
  status?: string;
  summary?: string;
  location?: string;
  start?: { date?: string; dateTime?: string };
  end?: { date?: string; dateTime?: string };
};

export type LifeRow = {
  uid: string;
  title: string;
  location: string;
  all_day: boolean;
  starts_at: string;
  ends_at: string;
  start_day: string;
  end_day: string;
};

/** Mountain Time wall clock ("2026-12-21", "15:30") to the moment it names (handles daylight saving). */
export function denverToUtc(day: string, time: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const wall = Date.UTC(y, m - 1, d, hh, mm);
  const offsetAt = (t: number) => {
    const p = Object.fromEntries(
      new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
        .formatToParts(new Date(t))
        .map((x) => [x.type, x.value]),
    );
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - t;
  };
  let t = wall - offsetAt(wall);
  t = wall - offsetAt(t);
  return new Date(t);
}

/** A Google event as an Ember row, or null if it's cancelled or has no time. */
export function fromGoogle(e: GoogleEvent): LifeRow | null {
  if (!e?.id || e.status === "cancelled" || !e.start || !e.end) return null;
  const title = (e.summary ?? "").replace(/\s+/g, " ").trim().slice(0, 300) || "Busy";
  const location = (e.location ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
  if (e.start.date) {
    const startDay = e.start.date;
    const lastDay = e.end.date && e.end.date > startDay ? addDays(e.end.date, -1) : startDay;
    return {
      uid: e.id,
      title,
      location,
      all_day: true,
      starts_at: denverToUtc(startDay, "00:00").toISOString(),
      ends_at: denverToUtc(addDays(lastDay, 1), "00:00").toISOString(),
      start_day: startDay,
      end_day: lastDay,
    };
  }
  if (!e.start.dateTime || !e.end.dateTime) return null;
  const start = new Date(e.start.dateTime);
  let end = new Date(e.end.dateTime);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;
  if (end < start) end = start;
  return {
    uid: e.id,
    title,
    location,
    all_day: false,
    starts_at: start.toISOString(),
    ends_at: end.toISOString(),
    start_day: dayKey(start),
    end_day: end > start ? dayKey(new Date(end.getTime() - 1)) : dayKey(start),
  };
}

/** What someone typed on Today, as a Google event body (Mountain Time). */
export type EventInput = { title: string; day: string; allDay: boolean; start?: string; end?: string; location?: string };

const cleanTitle = (t: string) => t.replace(/\s+/g, " ").trim().slice(0, 300);
const cleanLocation = (l?: string) => l?.replace(/\s+/g, " ").trim().slice(0, 300) || undefined;

/**
 * A Google event body. For a change (`forChange`), the other kind of time is cleared explicitly,
 * because Google merges a change into the event and would otherwise keep both.
 */
export function toGoogle(i: EventInput, forChange = false): { summary: string; location?: string; start: object; end: object } {
  const summary = cleanTitle(i.title);
  const location = cleanLocation(i.location);
  const clear = (k: "date" | "dateTime") => (forChange ? (k === "date" ? { date: null } : { dateTime: null, timeZone: null }) : {});
  if (i.allDay) return { summary, location, start: { date: i.day, ...clear("dateTime") }, end: { date: addDays(i.day, 1), ...clear("dateTime") } };
  return {
    summary,
    location,
    start: { dateTime: `${i.day}T${i.start}:00`, timeZone: "America/Denver", ...clear("date") },
    end: { dateTime: `${i.day}T${i.end}:00`, timeZone: "America/Denver", ...clear("date") },
  };
}

/** A change to the name (and place) only: the event's days and times stay exactly as they are in Google. */
export function nameOnly(i: Pick<EventInput, "title" | "location">): { summary: string; location?: string } {
  return { summary: cleanTitle(i.title), location: cleanLocation(i.location) };
}

/** Checks what someone typed. Returns a problem in plain words, or null. */
export function checkInput(i: EventInput): string | null {
  if (!i.title?.trim()) return "Give the event a name.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(i.day ?? "")) return "Pick a day.";
  if (!i.allDay) {
    const t = /^([01]\d|2[0-3]):[0-5]\d$/;
    if (!t.test(i.start ?? "") || !t.test(i.end ?? "")) return "Pick a start and end time.";
    if (i.end! <= i.start!) return "The end has to be after the start.";
  }
  return null;
}

/** Events that overlap a time, for the "clashes with" note (all-day events don't clash). */
export function clashes<T extends { allDay: boolean; startsAt: string; endsAt: string; id?: string }>(events: T[], startsAt: string, endsAt: string, skipId?: string): T[] {
  const s = Date.parse(startsAt);
  const e = Date.parse(endsAt);
  const dayLong = 24 * 60 * 60 * 1000; // a day-long stretch (like the kids' time) isn't a clash
  return events.filter((x) => !x.allDay && Date.parse(x.endsAt) - Date.parse(x.startsAt) < dayLong && x.id !== skipId && Date.parse(x.startsAt) < e && Date.parse(x.endsAt) > s);
}
