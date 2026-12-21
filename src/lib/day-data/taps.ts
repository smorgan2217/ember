import type { DayData, DayPart, Meal, MealState } from "./types";
import { MEALS } from "./types";
import { addDays } from "./build";
import { dayKey } from "../day";
import { applySession } from "../experiments";
import { applyReach } from "../people";

/**
 * A tap on Today, as kept on the device until the server has it. `id` is made on the device and
 * lets the server ignore a tap it already has. `day` is the day it was made on, and `at` the moment.
 * A tap that only reaches the server after its day has ended still counts toward that day, if it
 * arrives within 48 hours (see LATE_KINDS); moving or carrying top-three items does not.
 */
export type Tap = { id: string; day: string; at?: number; tries?: number } & TapBody;

export type TapBody =
  | { kind: "water"; delta: 1 | -1 }
  | { kind: "supplement"; habitId: string; taken: boolean }
  | { kind: "topText"; position: number; text: string }
  | { kind: "topDone"; position: number; done: boolean }
  | { kind: "swap"; a: number; b: number; expected: string }
  | { kind: "carry"; text: string }
  | { kind: "checkin"; part: DayPart; mood: number; note: string }
  | { kind: "gratAdd"; text: string }
  | { kind: "gratEdit"; position: number; text: string }
  | { kind: "habit"; habitId: string; delta: 1 | -1 }
  | { kind: "habitDone"; habitId: string; done: boolean }
  | { kind: "meal"; meal: Meal; state: MealState | null }
  | { kind: "session"; experimentId: string; enjoyment: number | null; note: string }
  | { kind: "reach"; personId: string; done: boolean };

/** Taps are kept in the browser's storage under the person's ID, so a shared device never mixes them up. */
export const OUTBOX_PREFIX = "ember-outbox:";
export const outboxKey = (userId: string) => `${OUTBOX_PREFIX}${userId}`;

/** A server refusal is retried this many times before the tap is let go. Lost connections don't count. */
export const MAX_REFUSALS = 8;
/** A tap still waiting after this long is let go (its day is long over). Also the late-tap window. */
export const MAX_AGE_MS = 48 * 3600_000;
/** How far ahead of the server's clock a device's clock may be before a tap is treated as wrong. */
export const CLOCK_SLACK_MS = 5 * 60_000;

/**
 * Taps that still count toward their own day when they arrive after it has ended (within
 * MAX_AGE_MS). Moving and carrying top-three items plan the day ahead, so a late one is dropped.
 */
export const LATE_KINDS: Tap["kind"][] = ["water", "supplement", "topText", "topDone", "checkin", "gratAdd", "gratEdit", "habit", "habitDone", "meal", "session", "reach"];

/** Text as the server stores it: single spaces, trimmed, at most `max` characters. */
export function cleanText(s: string, max = 120): string {
  return s.replace(/\s+/g, " ").trim().slice(0, max);
}

const PARTS: DayPart[] = ["morning", "afternoon", "evening"];
const isInt = (n: unknown, lo: number, hi: number) => typeof n === "number" && Number.isInteger(n) && n >= lo && n <= hi;
const isStr = (s: unknown, max: number) => typeof s === "string" && s.length <= max;
const isUuid = (s: unknown) => typeof s === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);

/** Is this a tap Ember knows how to save? (Stored taps can outlive an app update.) */
export function isValidTap(t: unknown): t is Tap {
  if (!t || typeof t !== "object") return false;
  const x = t as Record<string, unknown>;
  if (typeof x.id !== "string" || !/^[0-9a-f-]{36}$/i.test(x.id)) return false;
  if (typeof x.day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(x.day)) return false;
  if (x.at !== undefined && (typeof x.at !== "number" || !Number.isFinite(x.at))) return false;
  switch (x.kind) {
    case "water":
      return x.delta === 1 || x.delta === -1;
    case "supplement":
      return typeof x.habitId === "string" && typeof x.taken === "boolean";
    case "topText":
      return isInt(x.position, 1, 3) && isStr(x.text, 500);
    case "topDone":
      return isInt(x.position, 1, 3) && typeof x.done === "boolean";
    case "swap":
      return isInt(x.a, 1, 3) && isInt(x.b, 1, 3) && isStr(x.expected, 500);
    case "carry":
      return isStr(x.text, 500);
    case "checkin":
      return PARTS.includes(x.part as DayPart) && isInt(x.mood, 1, 5) && isStr(x.note, 1000);
    case "gratAdd":
      return isStr(x.text, 500);
    case "gratEdit":
      return isInt(x.position, 1, 10) && isStr(x.text, 500);
    case "habit":
      return isUuid(x.habitId) && (x.delta === 1 || x.delta === -1);
    case "habitDone":
      return isUuid(x.habitId) && typeof x.done === "boolean";
    case "meal":
      return MEALS.includes(x.meal as Meal) && (x.state === null || x.state === "home" || x.state === "out" || x.state === "skip");
    case "reach":
      return isUuid(x.personId) && typeof x.done === "boolean";
    case "session":
      return isUuid(x.experimentId) && (x.enjoyment === null || isInt(x.enjoyment, 1, 10)) && isStr(x.note, 500);
    default:
      return false;
  }
}

/**
 * What a tap does to the day on screen, before the server confirms it. Used for each new tap,
 * and again for taps still waiting on the device when the page loads.
 */
export function applyTap(d: DayData, t: TapBody): DayData {
  switch (t.kind) {
    case "water":
      return d.water ? { ...d, water: { ...d.water, count: Math.max(0, d.water.count + t.delta) } } : d;
    case "supplement":
      return { ...d, supplements: d.supplements.map((s) => (s.habitId === t.habitId ? { ...s, taken: t.taken } : s)) };
    case "topText": {
      const text = cleanText(t.text);
      return { ...d, top3: d.top3.map((x) => (x.position === t.position ? { ...x, text, done: text ? x.done : false } : x)) };
    }
    case "topDone":
      return { ...d, top3: d.top3.map((x) => (x.position === t.position && x.text.trim() ? { ...x, done: t.done } : x)) };
    case "swap": {
      const a = d.top3.find((x) => x.position === t.a);
      const b = d.top3.find((x) => x.position === t.b);
      if (!a || !b || a.text !== t.expected) return d; // same rule as the server: only if the item is still there
      return { ...d, top3: d.top3.map((x) => (x.position === t.a ? { ...b, position: t.a } : x.position === t.b ? { ...a, position: t.b } : x)) };
    }
    case "carry": {
      const text = cleanText(t.text);
      if (d.top3.some((x) => x.text.toLowerCase() === text.toLowerCase())) return { ...d, carryOver: d.carryOver.filter((c) => c !== t.text) };
      const free = d.top3.find((x) => !x.text.trim());
      if (!free) return d;
      return {
        ...d,
        carryOver: d.carryOver.filter((c) => c !== t.text),
        top3: d.top3.map((x) => (x.position === free.position ? { ...x, text, done: false } : x)),
      };
    }
    case "checkin":
      return { ...d, checkins: [...d.checkins.filter((c) => c.part !== t.part), { part: t.part, mood: t.mood, note: cleanText(t.note, 280) }] };
    case "gratAdd": {
      const text = cleanText(t.text);
      if (!text || d.gratitude.entries.some((e) => e.text === text)) return d;
      const used = new Set(d.gratitude.entries.map((e) => e.position));
      const position = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].find((p) => !used.has(p));
      if (!position) return d;
      return { ...d, gratitude: { target: d.gratitude.target ?? 3, entries: [...d.gratitude.entries, { position, text }] } };
    }
    case "habit":
      return { ...d, habits: d.habits.map((h) => (h.habitId === t.habitId ? { ...h, count: Math.max(0, h.count + t.delta) } : h)) };
    case "habitDone":
      if (d.mealPrep?.habitId === t.habitId) return { ...d, mealPrep: { ...d.mealPrep, done: t.done } };
      if (d.workout?.habitId === t.habitId) return withWorkout(d, t.done);
      return { ...d, habits: d.habits.map((h) => (h.habitId === t.habitId ? { ...h, count: t.done ? 1 : 0 } : h)) };
    case "meal": {
      const was = d.meals[t.meal] === "out" ? 1 : 0;
      const now = t.state === "out" ? 1 : 0;
      const meals = { ...d.meals, [t.meal]: t.state };
      return {
        ...d,
        meals,
        mealsWeek: { ...d.mealsWeek, out: Math.max(0, d.mealsWeek.out - was + now) },
        mealsDays: d.mealsDays.map((m, i) => (i === d.weekToday ? meals : m)),
      };
    }
    case "reach":
      return { ...d, people: applyReach(d.people, d.day, t.personId, t.done) };
    case "session": {
      const next = { ...d, experiment: applySession(d.experiment, d.day, t.experimentId, t.enjoyment, cleanText(t.note, 200)) };
      return withWorkout(next, next.workout?.logged ?? false);
    }
    case "gratEdit": {
      const text = cleanText(t.text);
      return {
        ...d,
        gratitude: {
          ...d.gratitude,
          entries: text ? d.gratitude.entries.map((e) => (e.position === t.position ? { ...e, text } : e)) : d.gratitude.entries.filter((e) => e.position !== t.position),
        },
      };
    }
  }
}

/**
 * Taps worth keeping when the page loads: known kinds, not repeated, and not too old. Taps from an
 * earlier day are kept and sent (the server counts them toward their own day, or explains why not),
 * but only today's are shown on screen. A tap from an earlier day with no time on it is let go.
 */
export function keepWaiting(taps: unknown[], today: string, now: number): { keep: Tap[]; dropped: number } {
  const keep: Tap[] = [];
  let dropped = 0;
  const seen = new Set<string>();
  for (const t of taps) {
    if (!isValidTap(t) || seen.has(t.id) || t.day > today || (t.day < today && !t.at) || (t.at && now - t.at > MAX_AGE_MS)) {
      dropped++;
      continue;
    }
    seen.add(t.id);
    keep.push(t);
  }
  return { keep, dropped };
}

/** A UUID for a new tap. */
export function newTapId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  const hex = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

export type LateCheck = { ok: true } | { ok: false; message: string; retryLater?: boolean };

/** Can this tap still count toward its own day? `now` is the server's clock. */
export function checkLate(tap: Tap, today: string, now: number): LateCheck {
  if (tap.day > today) {
    // The device's clock is ahead of the server's (just past midnight there): try again shortly.
    return { ok: false, message: "A tap is waiting for Ember's clock to reach its day.", retryLater: true };
  }
  if (tap.kind === "swap" || tap.kind === "carry") {
    return { ok: false, message: "A change to an earlier day's top three reached Ember after midnight, so it wasn't saved." };
  }
  const refused = { ok: false as const, message: "A tap from an earlier day couldn't be added." };
  if (!LATE_KINDS.includes(tap.kind) || typeof tap.at !== "number") return refused;
  if (tap.at > now + CLOCK_SLACK_MS || now - tap.at > MAX_AGE_MS) return refused;
  if (tap.day < addDays(today, -2)) return refused;
  // The moment the tap was made must fall on its day (allowing for a slightly wrong device clock),
  // so a closed day only takes taps that were really made on it.
  const at = tap.at;
  if (![at, at - CLOCK_SLACK_MS, at + CLOCK_SLACK_MS].some((t) => dayKey(new Date(t)) === tap.day)) return refused;
  return { ok: true };
}

/** Today's workout after a tap: done if a workout is logged or today's session is rated. */
function withWorkout(d: DayData, logged: boolean): DayData {
  if (!d.workout) return d;
  const r = d.experiment?.running;
  const i = r ? Math.round((Date.parse(`${d.day}T12:00:00Z`) - Date.parse(`${r.startDay}T12:00:00Z`)) / 86_400_000) : -1;
  const rated = Boolean(r && i >= 0 && i < r.sessions.length && r.sessions[i]);
  const doneToday = logged || rated;
  if (doneToday === d.workout.doneToday && logged === d.workout.logged) return d;
  const week = Math.max(0, d.workout.week + (doneToday === d.workout.doneToday ? 0 : doneToday ? 1 : -1));
  const target = d.workout.target;
  // This week joins the run once it meets the target (and leaves it if it drops below).
  const metBefore = Boolean(target && d.workout.week >= target);
  const metNow = Boolean(target && week >= target);
  const weeksInARow = d.workout.weeksInARow + (metNow === metBefore ? 0 : metNow ? 1 : -1);
  return { ...d, workout: { ...d.workout, logged, doneToday, week, weeksInARow: Math.max(0, weeksInARow) } };
}
