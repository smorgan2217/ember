import { describe, expect, it } from "vitest";
import { emptyDay } from "./build";
import { applyTap, checkLate, cleanText, isValidTap, keepWaiting, MAX_AGE_MS, newTapId, type Tap } from "./taps";
import type { DayData } from "./types";

const day = "2027-01-15";
const base = (): DayData => ({
  ...emptyDay(day),
  water: { habitId: "w", name: "Water", target: 8, count: 3 },
  supplements: [{ habitId: "d", name: "Vitamin D", timeOfDay: "morning", taken: false }],
  top3: [
    { position: 1, text: "Taxes", done: false },
    { position: 2, text: "Gym", done: true },
    { position: 3, text: "", done: false },
  ],
  carryOver: ["Call the bank"],
});
const t = (body: object, extra: Partial<Tap> = {}): Tap => ({ id: newTapId(), day, at: Date.now(), ...body, ...extra }) as Tap;

describe("what a tap does on screen", () => {
  it("adds and takes back water, never below zero", () => {
    expect(applyTap(base(), { kind: "water", delta: 1 }).water?.count).toBe(4);
    expect(applyTap({ ...base(), water: { habitId: "w", name: "Water", target: 8, count: 0 } }, { kind: "water", delta: -1 }).water?.count).toBe(0);
  });
  it("swaps two items only while the first still holds the item that was moved (like the server)", () => {
    const once = applyTap(base(), { kind: "swap", a: 1, b: 2, expected: "Taxes" });
    expect(once.top3.map((x) => [x.text, x.done])).toEqual([
      ["Gym", true],
      ["Taxes", false],
      ["", false],
    ]);
    // The same swap again (a replay) changes nothing.
    expect(applyTap(once, { kind: "swap", a: 1, b: 2, expected: "Taxes" })).toEqual(once);
  });
  it("moves yesterday's item into the first free slot, once", () => {
    const once = applyTap(base(), { kind: "carry", text: "Call the bank" });
    expect(once.top3[2].text).toBe("Call the bank");
    expect(once.carryOver).toEqual([]);
    expect(applyTap(once, { kind: "carry", text: "Call the bank" }).top3).toEqual(once.top3);
  });
  it("adds gratitude once, and clearing an entry removes it", () => {
    const once = applyTap(base(), { kind: "gratAdd", text: "  Sun   on the porch " });
    expect(once.gratitude.entries).toEqual([{ position: 1, text: "Sun on the porch" }]);
    expect(applyTap(once, { kind: "gratAdd", text: "Sun on the porch" }).gratitude.entries).toHaveLength(1);
    expect(applyTap(once, { kind: "gratEdit", position: 1, text: " " }).gratitude.entries).toEqual([]);
  });
  it("keeps one check-in per part of the day", () => {
    const d = applyTap(applyTap(base(), { kind: "checkin", part: "morning", mood: 2, note: "" }), { kind: "checkin", part: "morning", mood: 4, note: "better" });
    expect(d.checkins).toEqual([{ part: "morning", mood: 4, note: "better" }]);
  });
  it("cleans text the way the server stores it", () => expect(cleanText("  a   b ".repeat(40)).length).toBeLessThanOrEqual(120));
});

describe("taps waiting on the device", () => {
  it("knows its own tap kinds and refuses anything else", () => {
    expect(isValidTap(t({ kind: "water", delta: 1 }))).toBe(true);
    expect(isValidTap(t({ kind: "water", delta: 5 }))).toBe(false);
    expect(isValidTap(t({ kind: "rename-habit", name: "x" }))).toBe(false);
    expect(isValidTap({ kind: "water", delta: 1, day })).toBe(false); // no id
    expect(isValidTap(t({ kind: "checkin", part: "night", mood: 3, note: "" }))).toBe(false);
  });
  it("keeps waiting taps in order, earlier days' included, without repeats, old ones or unknown ones", () => {
    const a = t({ kind: "water", delta: 1 });
    const b = t({ kind: "topDone", position: 1, done: true });
    const old = t({ kind: "water", delta: 1 }, { at: Date.now() - MAX_AGE_MS - 1000 });
    const yesterday = t({ kind: "water", delta: 1 }, { day: "2027-01-14", at: Date.now() - 3600_000 });
    const noTime = t({ kind: "water", delta: 1 }, { day: "2027-01-14", at: undefined });
    const tomorrow = t({ kind: "water", delta: 1 }, { day: "2027-01-16" });
    const { keep, dropped } = keepWaiting([a, yesterday, b, a, old, noTime, tomorrow, { kind: "mystery" }], day, Date.now());
    expect(keep.map((x) => x.id)).toEqual([a.id, yesterday.id, b.id]);
    expect(dropped).toBe(5);
  });
  it("shows waiting taps on top of what the server sent, after a reload", () => {
    const { keep } = keepWaiting([t({ kind: "water", delta: 1 }), t({ kind: "water", delta: 1 }), t({ kind: "supplement", habitId: "d", taken: true })], day, Date.now());
    const shown = keep.reduce(applyTap, base());
    expect(shown.water?.count).toBe(5);
    expect(shown.supplements[0].taken).toBe(true);
  });
  it("makes tap IDs the database accepts", () => {
    for (let i = 0; i < 20; i++) expect(newTapId()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
  });
});

describe("taps that reach Ember after their day ended", () => {
  const now = Date.parse("2027-01-16T07:10:00Z"); // 12:10 am on Jan 16 in Mountain Time
  const today = "2027-01-16";
  const late = (body: object, extra: Partial<Tap> = {}) => t(body, { day: "2027-01-15", at: now - 20 * 60_000, ...extra });
  it("counts water, supplements, top-three ticks and text, check-ins and gratitude toward their own day", () => {
    for (const body of [
      { kind: "water", delta: 1 },
      { kind: "water", delta: -1 },
      { kind: "supplement", habitId: "d", taken: true },
      { kind: "topDone", position: 1, done: true },
      { kind: "topText", position: 1, text: "Taxes" },
      { kind: "checkin", part: "evening", mood: 4, note: "" },
      { kind: "gratAdd", text: "Quiet house" },
      { kind: "gratEdit", position: 1, text: "Quiet morning" },
    ])
      expect(checkLate(late(body), today, now)).toEqual({ ok: true });
  });
  it("doesn't save a late move or carry of top-three items, and says so", () => {
    const r = checkLate(late({ kind: "swap", a: 1, b: 2, expected: "Taxes" }), today, now);
    expect(r.ok).toBe(false);
    expect(checkLate(late({ kind: "carry", text: "Taxes" }), today, now).ok).toBe(false);
  });
  it("lets go of taps more than 48 hours old, more than two days back, with no time, or from the future", () => {
    expect(checkLate(late({ kind: "water", delta: 1 }, { at: now - MAX_AGE_MS - 1 }), today, now).ok).toBe(false);
    expect(checkLate(late({ kind: "water", delta: 1 }, { day: "2027-01-13" }), today, now).ok).toBe(false);
    expect(checkLate(late({ kind: "water", delta: 1 }, { at: undefined }), today, now).ok).toBe(false);
    expect(checkLate(late({ kind: "water", delta: 1 }, { at: now + 3600_000 }), today, now).ok).toBe(false);
  });
  it("only takes a late tap whose time really falls on its day (a few minutes' slack for the device clock)", () => {
    expect(checkLate(late({ kind: "water", delta: 1 }, { at: now }), today, now).ok).toBe(false); // made today, stamped yesterday
    expect(checkLate(late({ kind: "water", delta: 1 }, { at: Date.parse("2027-01-16T07:03:00Z") }), today, now).ok).toBe(true); // 12:03 am, within slack
  });
  it("asks the device to try again when its clock reached the new day before the server's", () => {
    const r = checkLate(late({ kind: "water", delta: 1 }, { day: "2027-01-17" }), today, now);
    expect(r).toMatchObject({ ok: false, retryLater: true });
  });
});
