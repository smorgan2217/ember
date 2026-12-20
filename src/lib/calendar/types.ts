/** Calendar feeds and the day's events, as the screens use them. */

export const FEED_COLORS = {
  orange: { label: "Orange", hex: "#ff6a3d" },
  blue: { label: "Blue", hex: "#4cc3ff" },
  green: { label: "Green", hex: "#3dd68c" },
  amber: { label: "Amber", hex: "#ffc25a" },
  violet: { label: "Violet", hex: "#a98bff" },
  rose: { label: "Rose", hex: "#ff6b9a" },
} as const;
export type FeedColor = keyof typeof FEED_COLORS;
export const FEED_COLOR_IDS = Object.keys(FEED_COLORS) as FeedColor[];

/** A feed as Settings shows it. The link is shown shortened, since it's private. */
export type FeedInfo = {
  id: string;
  name: string;
  linkHint: string;
  color: FeedColor;
  showsOn: "today" | "week";
  kidsDays: boolean;
  /** Only events whose name includes this count as kids' days (empty: every event). */
  kidsMatch: string | null;
  paused: boolean;
  failCount: number;
  lastError: string | null;
  lastFetchedAt: string | null;
};

/** Feeds failing this many times in a row show a warning on their row in Settings. */
export const FAILS_BEFORE_WARNING = 3;
/**
 * Calendars are read when Ember opens and whenever you come back to it (Seth, December 19, 2026:
 * on demand, no scheduled job), skipping any read in the last minute; pull to refresh always reads.
 */
export const MIN_REFRESH_MS = 60_000;
/**
 * Days kept before and after today: about three months back and a year ahead (Seth, December 19,
 * 2026: "Can we expand that to 3 months before and 12 months ahead?").
 */
export const WINDOW_BEFORE = 92;
export const WINDOW_AFTER = 366;

export type AgendaEvent = {
  id: string;
  uid: string;
  title: string;
  location: string;
  allDay: boolean;
  startsAt: string;
  endsAt: string;
  startDay: string;
  endDay: string;
  source: "feed" | "life";
  feedName: string;
  color: FeedColor;
  kidsDays: boolean;
};

/** Today's events for the Plan and Next up cards. */
export type Agenda = {
  day: string;
  events: AgendaEvent[];
  /** Days the kids are with you, from every active kids' calendar (even ones shown on Week only). */
  kidsDays?: string[];
  feedCount: number;
  pausedCount?: number;
  failing: number;
  loadFailed?: boolean;
  /** The Google Life calendar: null if not connected. */
  google?: { email: string; problem: string | null } | null;
};

/** "abc.example.com/…/school.ics": enough to recognise a link without showing the private part. */
export function linkHint(url: string): string {
  try {
    const u = new URL(url.replace(/^webcals?:\/\//i, "https://"));
    const last = u.pathname.split("/").filter(Boolean).pop() ?? "";
    return `${u.hostname}${last ? `/…/${last.length > 24 ? `${last.slice(0, 10)}…` : last}` : ""}`;
  } catch {
    return "Calendar link";
  }
}

/** Whether an event from a "kids' days" calendar means the kids are with you. */
export function countsAsKids(title: string, kidsDays: boolean, kidsMatch: string | null | undefined): boolean {
  if (!kidsDays) return false;
  const m = (kidsMatch ?? "").trim().toLowerCase();
  return !m || title.toLowerCase().includes(m);
}

/** Tidies what's typed for kids_match: one line, up to 60 characters; empty means none. */
export function cleanKidsMatch(s: string | null | undefined): string | null {
  const t = (s ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
  return t || null;
}

/**
 * Shown along the top with the all-day events, as Google Calendar does: all-day events, and timed
 * ones lasting a whole day or more (a kids' stretch from 5 pm Monday to 5 pm Tuesday).
 */
export function isBanner(e: Pick<AgendaEvent, "allDay" | "startsAt" | "endsAt">): boolean {
  return e.allDay || Date.parse(e.endsAt) - Date.parse(e.startsAt) >= 24 * 60 * 60 * 1000;
}

const shortTime = (iso: string) => timeLabelFull(iso).replace(":00", "").replace(" ", "");

const dayName = (d: string) => new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));

/** When an event runs, in full: "3:00 pm to 4:00 pm", "All day", "Fri, Dec 18, 3:30 pm to Thu, Dec 24, 4:00 pm". */
export function rangeLabel(e: AgendaEvent): string {
  if (e.allDay) return e.startDay === e.endDay ? "All day" : `${dayName(e.startDay)} to ${dayName(e.endDay)}, all day`;
  if (e.startDay === e.endDay) return `${timeLabelFull(e.startsAt)} to ${timeLabelFull(e.endsAt)}`;
  return `${dayName(e.startDay)}, ${timeLabelFull(e.startsAt)} to ${dayName(e.endDay)}, ${timeLabelFull(e.endsAt)}`;
}

/** For a banner on one of its days: "All day", "from 5pm" on its first day, "until 3:30pm" on its last. */
export function bannerLabel(e: AgendaEvent, day: string): string {
  if (e.allDay) return "All day";
  if (e.startDay === day) return `from ${shortTime(e.startsAt)}`;
  if (e.endDay === day) return `until ${shortTime(e.endsAt)}`;
  return "All day";
}

/** Events on a given day, all-day ones (and day-long ones) first, then by start time. */
export function eventsOn(events: AgendaEvent[], day: string): AgendaEvent[] {
  return events
    .filter((e) => e.startDay <= day && e.endDay >= day)
    .sort((a, b) => Number(isBanner(b)) - Number(isBanner(a)) || a.startsAt.localeCompare(b.startsAt) || a.title.localeCompare(b.title));
}

/** "3:00", "11:30" style, Mountain Time. */
export function timeLabel(iso: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", hour: "numeric", minute: "2-digit", hour12: true })
    .format(new Date(iso))
    .replace(/\s?[AP]M$/i, "");
}
/** "3:00 pm" style, Mountain Time. */
export function timeLabelFull(iso: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(iso)).toLowerCase();
}
