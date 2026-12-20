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
/** Days kept before and after today. */
export const WINDOW_BEFORE = 7;
export const WINDOW_AFTER = 90;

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

/** Events on a given day, all-day ones first, then by start time. */
export function eventsOn(events: AgendaEvent[], day: string): AgendaEvent[] {
  return events
    .filter((e) => e.startDay <= day && e.endDay >= day)
    .sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.startsAt.localeCompare(b.startsAt) || a.title.localeCompare(b.title));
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
