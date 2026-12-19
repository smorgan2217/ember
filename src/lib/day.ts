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
