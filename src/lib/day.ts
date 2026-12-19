/**
 * Ember's days are calendar days in Mountain Time, ending at midnight.
 * Always use these helpers rather than fixed UTC offsets, so daylight saving is handled.
 */
export const APP_TIME_ZONE = "America/Denver";

/** The calendar day (YYYY-MM-DD) in Mountain Time for a moment. */
export function dayKey(at: Date = new Date(), timeZone: string = APP_TIME_ZONE): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(at);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Display pieces for a day header: weekday, short month, day number. */
export function dayLabel(at: Date = new Date(), timeZone: string = APP_TIME_ZONE) {
  const f = (o: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("en-US", { timeZone, ...o }).format(at);
  return {
    weekday: f({ weekday: "long" }),
    month: f({ month: "short" }).toUpperCase(),
    day: f({ day: "numeric" }),
  };
}

/** Days from one calendar day to another (both YYYY-MM-DD). */
export function daysBetween(from: string, to: string): number {
  const a = Date.UTC(+from.slice(0, 4), +from.slice(5, 7) - 1, +from.slice(8, 10));
  const b = Date.UTC(+to.slice(0, 4), +to.slice(5, 7) - 1, +to.slice(8, 10));
  return Math.round((b - a) / 86_400_000);
}

/** "Good morning, Sam." by Mountain Time hour. */
export function greeting(firstName: string | null, at: Date = new Date(), timeZone: string = APP_TIME_ZONE): string {
  const h = Number(new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", hourCycle: "h23" }).format(at));
  const part = h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
  return firstName ? `${part}, ${firstName}.` : `${part}.`;
}

/** Everything the Today header needs, for a given moment. */
export function todayHeader(firstName: string | null, at: Date = new Date()) {
  const label = dayLabel(at);
  const today = dayKey(at);
  const nextYear = Number(today.slice(0, 4)) + 1;
  return {
    ...label,
    nextYear,
    daysToNewYear: daysBetween(today, `${nextYear}-01-01`),
    greeting: greeting(firstName, at),
  };
}

/** The date parts of the Today header for a calendar day (YYYY-MM-DD), for a day the device started itself. */
export function headerDate(day: string) {
  const nextYear = Number(day.slice(0, 4)) + 1;
  return { ...dayLabel(new Date(`${day}T19:00:00Z`)), nextYear, daysToNewYear: daysBetween(day, `${nextYear}-01-01`) };
}

/** Part of the day in Mountain Time: morning before noon, afternoon before 5 p.m., then evening. */
export function dayPart(at: Date = new Date(), timeZone: string = APP_TIME_ZONE): "morning" | "afternoon" | "evening" {
  const h = Number(new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", hourCycle: "h23" }).format(at));
  return h < 12 ? "morning" : h < 17 ? "afternoon" : "evening";
}

/** Milliseconds until the next midnight in Mountain Time (daylight saving handled). */
export function msUntilNextDay(at: Date = new Date(), timeZone: string = APP_TIME_ZONE): number {
  const today = dayKey(at, timeZone);
  // Narrow down (to within a second) the first moment that falls on a new day.
  let lo = at.getTime();
  let hi = lo + 26 * 3600_000;
  while (hi - lo > 1000) {
    const mid = Math.floor((lo + hi) / 2);
    if (dayKey(new Date(mid), timeZone) === today) lo = mid;
    else hi = mid;
  }
  return hi - at.getTime();
}
