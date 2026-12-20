/**
 * The weekly review (SPEC, Week view and weekly review): from Sunday 6 p.m. the week's review opens
 * (what went well, what was hard, one thing to try, a 1–10 rating per life area). It can be
 * written until the Saturday after; then it's kept as it was.
 */

export const DEFAULT_AREAS = ["Body", "Fuel", "Mind", "People", "Gratitude", "Kids"];
export const MAX_AREAS = 8;
/** The hour on Sunday (Mountain Time) when the week's review opens. */
export const OPENS_AT_HOUR = 18;

export type ReviewRow = { week_start: string; went_well: string; hard: string; try_next: string; ratings: Record<string, number>; saved_at: string; updated_at: string };

export type Review = { weekStart: string; wentWell: string; hard: string; tryNext: string; ratings: Record<string, number>; savedAt: string; updatedAt?: string };

export type ReviewsToday = {
  areas: string[];
  thisWeek: Review | null;
  lastWeek: Review | null;
  /** Preview only: show this week's review as open, whatever the time. */
  previewOpen?: boolean;
};

export const toReview = (r: ReviewRow): Review => ({
  weekStart: r.week_start,
  wentWell: r.went_well ?? "",
  hard: r.hard ?? "",
  tryNext: r.try_next ?? "",
  ratings: r.ratings && typeof r.ratings === "object" ? r.ratings : {},
  savedAt: r.saved_at,
  updatedAt: r.updated_at,
});

const ms = (d: string) => Date.parse(`${d}T12:00:00Z`);
const weekday = (d: string) => (new Date(ms(d)).getUTCDay() + 6) % 7; // 0 = Monday
export function mondayOf(day: string): string {
  const d = new Date(ms(day));
  d.setUTCDate(d.getUTCDate() - weekday(day));
  return d.toISOString().slice(0, 10);
}
const back = (day: string, n: number) => {
  const d = new Date(ms(day));
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
};

/**
 * Which week's review is open on `today` at `hour` (Mountain Time): this week's from Sunday 6 p.m.,
 * last week's from Monday to Saturday, none on Sunday before 6 p.m.
 */
export function openWeek(today: string, hour: number): { weekStart: string; which: "this" | "last" } | null {
  const wd = weekday(today);
  if (wd === 6) return hour >= OPENS_AT_HOUR ? { weekStart: mondayOf(today), which: "this" } : null;
  return { weekStart: back(mondayOf(today), 7), which: "last" };
}

/** Is a review shown on Today? From Sunday 6 p.m. through Monday, while it isn't saved. */
export function showOnToday(today: string, hour: number, r: ReviewsToday | undefined): boolean {
  if (r?.previewOpen) return true;
  const open = openWeek(today, hour);
  if (!r || !open) return false;
  const saved = open.which === "this" ? r.thisWeek : r.lastWeek;
  return !saved && (open.which === "this" || weekday(today) === 0);
}

/** The hour now in Mountain Time. */
export function denverHour(now = new Date()): number {
  return Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", hour: "numeric", hourCycle: "h23" }).format(now)) % 24;
}

/** "Dec 14–20" for a week. */
export function weekLabel(weekStart: string): string {
  const f = (d: string, withMonth: boolean) => new Date(ms(d)).toLocaleDateString("en-US", { month: withMonth ? "short" : undefined, day: "numeric", timeZone: "UTC" });
  const end = back(weekStart, -6);
  return `${f(weekStart, true)}–${f(end, end.slice(5, 7) !== weekStart.slice(5, 7))}`;
}

/** Ratings in the order of the areas, with any older area names (since renamed) after them. */
export function orderedRatings(r: Review, areas: string[]): [string, number][] {
  const known = areas.filter((a) => typeof r.ratings[a] === "number").map((a) => [a, r.ratings[a]] as [string, number]);
  const rest = Object.entries(r.ratings).filter(([a, v]) => !areas.includes(a) && typeof v === "number");
  return [...known, ...rest];
}

/** Life areas from the setting: names trimmed, no repeats, at most eight; the defaults if none. */
export function cleanAreas(value: unknown): string[] {
  if (!Array.isArray(value)) return DEFAULT_AREAS;
  const out: string[] = [];
  for (const v of value) {
    if (typeof v !== "string") continue;
    const n = v.replace(/\s+/g, " ").trim().slice(0, 30);
    if (n && !out.some((o) => o.toLowerCase() === n.toLowerCase())) out.push(n);
    if (out.length >= MAX_AREAS) break;
  }
  return out.length ? out : DEFAULT_AREAS;
}

/** Device drafts of a review are kept per person and week. */
export const DRAFT_PREFIX = "ember-review-draft:";
export const draftKey = (userId: string, weekStart: string) => `${DRAFT_PREFIX}${userId}:${weekStart}`;
export type Draft = { wentWell: string; hard: string; tryNext: string; ratings: Record<string, number>; base: string | null };

/** A draft counts only if it was started from the review as it's saved now (or before any was saved). */
export const draftFits = (d: Draft | null, saved: Review | null): d is Draft => Boolean(d) && (d!.base ?? null) === (saved?.updatedAt ?? null);
