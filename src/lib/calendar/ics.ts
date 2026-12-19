import ical, { type EventInstance, type VEvent } from "node-ical";
import { addDays } from "@/lib/day-data/build";
import { dayKey } from "@/lib/day";

/** One event from a feed, as Ember stores it (one row per occurrence of a repeating event). */
export type FeedEvent = {
  uid: string; // the feed's UID plus the occurrence's start, so each occurrence is its own row
  title: string;
  location: string;
  allDay: boolean;
  startsAt: string; // ISO, UTC
  endsAt: string;
  startDay: string; // Mountain Time calendar day
  endDay: string; // last day it touches (inclusive)
};

/** Most occurrences kept from one feed, so a huge or runaway feed can't fill the database. */
export const MAX_EVENTS = 3000;

const text = (v: unknown): string => {
  if (typeof v === "string") return v;
  if (v && typeof v === "object" && "val" in v) return String((v as { val: unknown }).val ?? "");
  return v == null ? "" : String(v);
};
const clip = (s: string, max: number) => s.replace(/\s+/g, " ").trim().slice(0, max);
/**
 * A "floating" time (no time zone in the feed, e.g. DTSTART:20261221T150000) means that clock
 * time wherever you are, which for Ember is Mountain Time. The parser reads it in the server's
 * own zone (UTC on Vercel), so its wall-clock parts are re-read here as Mountain Time.
 */
function floatingToDenver(d: Date): Date {
  const wall = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds());
  const offsetAt = (t: number) => {
    const p = Object.fromEntries(
      new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
        .formatToParts(new Date(t))
        .map((x) => [x.type, x.value]),
    );
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - t;
  };
  let t = wall - offsetAt(wall);
  t = wall - offsetAt(t); // second pass settles daylight-saving edges
  return new Date(t);
}
const isFloating = (d: Date & { tz?: string; dateOnly?: boolean }) => !d.dateOnly && !d.tz;

const localDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/**
 * Reads a calendar feed (iCalendar text) and returns every occurrence that touches the days
 * from `fromDay` to `toDay` (Mountain Time, inclusive). Repeating events are expanded, skipped
 * dates and moved occurrences are honoured, and cancelled events are left out.
 */
export function parseFeed(ics: string, fromDay: string, toDay: string, today: string = fromDay): FeedEvent[] {
  const data = ical.sync.parseICS(ics);
  // A little either side, so events in other time zones near the edges aren't missed.
  const from = new Date(`${addDays(fromDay, -1)}T00:00:00Z`);
  const to = new Date(`${addDays(toDay, 2)}T00:00:00Z`);
  const out: FeedEvent[] = [];
  const seen = new Set<string>();

  for (const item of Object.values(data)) {
    if (!item || item.type !== "VEVENT") continue;
    const ev = item as VEvent;
    if (String(ev.status ?? "").toUpperCase() === "CANCELLED" || !ev.start) continue;
    let instances: EventInstance[];
    try {
      instances = ical.expandRecurringEvent(ev, { from, to, expandOngoing: true });
    } catch {
      continue; // one broken event doesn't stop the rest of the feed
    }
    for (const inst of instances) {
      if (String(inst.event?.status ?? "").toUpperCase() === "CANCELLED") continue;
      const floating = !inst.isFullDay && isFloating(inst.start) && isFloating(ev.start);
      const start = floating ? floatingToDenver(inst.start) : inst.start;
      const rawEnd = inst.end ? (floating ? floatingToDenver(inst.end) : inst.end) : start;
      let end = rawEnd.getTime() >= start.getTime() ? rawEnd : start;
      let startDay: string;
      let endDay: string;
      if (inst.isFullDay) {
        startDay = localDay(start);
        // An all-day event's end is the day after its last day.
        endDay = end.getTime() > start.getTime() ? addDays(localDay(end), -1) : startDay;
        if (endDay < startDay) endDay = startDay;
        if (end.getTime() === start.getTime()) end = new Date(start.getTime() + 86_400_000);
      } else {
        startDay = dayKey(start);
        endDay = end.getTime() > start.getTime() ? dayKey(new Date(end.getTime() - 1)) : startDay;
      }
      if (endDay < fromDay || startDay > toDay) continue;
      const uid = clip(`${text(ev.uid) || "event"}|${start.toISOString()}`, 1000);
      if (seen.has(uid)) continue;
      seen.add(uid);
      out.push({
        uid,
        title: clip(text(inst.summary ?? ev.summary), 300) || "Busy",
        location: clip(text(inst.event?.location ?? ev.location), 300),
        allDay: inst.isFullDay,
        startsAt: start.toISOString(),
        endsAt: end.toISOString(),
        startDay,
        endDay,
      });
    }
  }
  // A huge feed keeps the occurrences nearest today, not whichever came first in the file.
  if (out.length > MAX_EVENTS) {
    const mid = Date.parse(`${today}T19:00:00Z`); // midday today, Mountain Time
    out.sort((a, b) => Math.abs(Date.parse(a.startsAt) - mid) - Math.abs(Date.parse(b.startsAt) - mid));
    out.length = MAX_EVENTS;
  }
  return out.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}
