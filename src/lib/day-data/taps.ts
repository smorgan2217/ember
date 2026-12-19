import type { DayData, DayPart } from "./types";

/**
 * A tap on Today, as kept on the device until the server has it. `id` is made on the device and
 * lets the server ignore a tap it already has. `day` is the day it was made on: a tap that only
 * reaches the server after that day has ended is not added (past days don't change).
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
  | { kind: "gratEdit"; position: number; text: string };

/** Taps are kept in the browser's storage under the person's ID, so a shared device never mixes them up. */
export const OUTBOX_PREFIX = "ember-outbox:";
export const outboxKey = (userId: string) => `${OUTBOX_PREFIX}${userId}`;

/** A server refusal is retried this many times before the tap is let go. Lost connections don't count. */
export const MAX_REFUSALS = 8;
/** A tap still waiting after this long is let go (its day is long over). */
export const MAX_AGE_MS = 48 * 3600_000;

/** Text as the server stores it: single spaces, trimmed, at most `max` characters. */
export function cleanText(s: string, max = 120): string {
  return s.replace(/\s+/g, " ").trim().slice(0, max);
}

const PARTS: DayPart[] = ["morning", "afternoon", "evening"];
const isInt = (n: unknown, lo: number, hi: number) => typeof n === "number" && Number.isInteger(n) && n >= lo && n <= hi;
const isStr = (s: unknown, max: number) => typeof s === "string" && s.length <= max;

/** Is this a tap Ember knows how to save? (Stored taps can outlive an app update.) */
export function isValidTap(t: unknown): t is Tap {
  if (!t || typeof t !== "object") return false;
  const x = t as Record<string, unknown>;
  if (typeof x.id !== "string" || !/^[0-9a-f-]{36}$/i.test(x.id)) return false;
  if (typeof x.day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(x.day)) return false;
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
 * Taps worth keeping when the page loads: known kinds, not too old, and only for the day on
 * screen. Taps from a day that has ended can't be added any more (past days don't change).
 */
export function keepWaiting(taps: unknown[], today: string, now: number): { keep: Tap[]; dropped: number } {
  const keep: Tap[] = [];
  let dropped = 0;
  const seen = new Set<string>();
  for (const t of taps) {
    if (!isValidTap(t) || seen.has(t.id) || t.day !== today || (t.at && now - t.at > MAX_AGE_MS)) {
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
