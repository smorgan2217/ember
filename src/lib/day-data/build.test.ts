import { describe, expect, it } from "vitest";
import { activeOn, addDays, buildDay, dayProgress, emptyDay, rollDay, streak, summarizeDay, targetOn, weekOf } from "./build";
import type { DayData, DayRaw, HabitRow, SummaryRow } from "./types";

const water: HabitRow = { id: "w", card: "water", name: "Water", time_of_day: null, sort: 0, active_from: "2027-01-01", retired_on: null };
const vitD: HabitRow = { id: "d", card: "supplements", name: "Vitamin D", time_of_day: "morning", sort: 1, active_from: "2027-01-01", retired_on: null };
const mag: HabitRow = { id: "m", card: "supplements", name: "Magnesium", time_of_day: "evening", sort: 2, active_from: "2027-01-01", retired_on: "2027-02-01" };
const grat: HabitRow = { id: "g", card: "gratitude", name: "Gratitude", time_of_day: null, sort: 0, active_from: "2027-01-01", retired_on: null };
const raw = (over: Partial<DayRaw> = {}): DayRaw => ({ habits: [], targets: [], logs: [], items: [], checkins: [], ...over });

describe("targets in force", () => {
  const targets = [
    { habit_id: "w", target: 8, effective_from: "2027-01-01" },
    { habit_id: "w", target: 10, effective_from: "2027-03-01" },
  ];
  it("uses the target that applied on that day, so a change never alters earlier days", () => {
    expect(targetOn(targets, "w", "2027-02-28")).toBe(8);
    expect(targetOn(targets, "w", "2027-03-01")).toBe(10);
    expect(targetOn(targets, "w", "2026-12-31")).toBeNull();
  });
});

describe("habits in use", () => {
  it("shows a retired supplement on earlier days only", () => {
    expect(activeOn(mag, "2027-01-31")).toBe(true);
    expect(activeOn(mag, "2027-02-01")).toBe(false);
    expect(activeOn(vitD, "2026-12-31")).toBe(false);
  });
});

describe("building a day", () => {
  const day = buildDay(
    "2027-01-15",
    raw({
      habits: [water, vitD, mag],
      targets: [{ habit_id: "w", target: 8, effective_from: "2027-01-01" }],
      logs: [
        { habit_id: "w", value: 1, undone_at: null },
        { habit_id: "w", value: 1, undone_at: "2027-01-15T10:00:00Z" },
        { habit_id: "w", value: 1, undone_at: null },
        { habit_id: "d", value: 1, undone_at: null },
      ],
      items: [{ position: 2, text: "Call a friend", done_at: "2027-01-15T12:00:00Z", list: "top3" }],
    }),
    { yesterdayTop: [{ text: "Call a friend", done: false }, { text: "Fix the gate", done: false }, { text: "Gym", done: true }] },
  );
  it("counts water without undone taps", () => expect(day.water).toEqual({ habitId: "w", name: "Water", target: 8, count: 2 }));
  it("lists supplements in order and marks the taken ones", () =>
    expect(day.supplements.map((s) => [s.name, s.taken])).toEqual([
      ["Vitamin D", true],
      ["Magnesium", false],
    ]));
  it("always has three top-three slots", () => expect(day.top3.map((t) => t.text)).toEqual(["", "Call a friend", ""]));
  it("offers yesterday's unfinished items that aren't already on today's list", () => expect(day.carryOver).toEqual(["Fix the gate"]));
  it("measures progress over set-up habits, filled-in items and the check-in", () => expect(dayProgress(day)).toEqual({ done: 2, total: 5 }));
  it("has no water card until a goal is set", () => expect(buildDay("2027-01-15", raw({ habits: [water] })).water).toBeNull());
});

describe("day summaries", () => {
  it("judges each day against the goal in force that day, so raising the goal leaves earlier days unchanged", () => {
    const r = raw({
      habits: [water],
      targets: [
        { habit_id: "w", target: 8, effective_from: "2027-01-01" },
        { habit_id: "w", target: 10, effective_from: "2027-01-05" },
      ],
      logs: Array.from({ length: 9 }, () => ({ habit_id: "w", value: 1, undone_at: null })),
    });
    expect(summarizeDay("2027-01-04", r).find((s) => s.key === "water")).toMatchObject({ value: 9, target: 8, met: true });
    expect(summarizeDay("2027-01-05", r).find((s) => s.key === "water")).toMatchObject({ value: 9, target: 10, met: false });
  });
  it("needs every supplement taken, enough gratitude entries, any check-in, and all filled top-three items done", () => {
    const rows = summarizeDay(
      "2027-01-10",
      raw({
        habits: [vitD, mag, grat],
        targets: [{ habit_id: "g", target: 3, effective_from: "2027-01-01" }],
        logs: [{ habit_id: "d", value: 1, undone_at: null }],
        items: [
          { position: 1, text: "Sun", done_at: null, list: "gratitude" },
          { position: 2, text: "Tea", done_at: null, list: "gratitude" },
          { position: 3, text: "Friends", done_at: null, list: "gratitude" },
          { position: 1, text: "Taxes", done_at: "x", list: "top3" },
        ],
        checkins: [{ part: "evening", mood: 4, note: "" }],
      }),
    );
    const by = Object.fromEntries(rows.map((r) => [r.key, r.met]));
    expect(by).toEqual({ day: true, supplements: false, gratitude: true, checkin: true, top3: true });
  });
});

describe("streaks across a week, with a missed day", () => {
  // Mon 4 to Sun 10 January 2027: met Mon-Wed, missed Thu, met Fri-Sat; today is Sunday.
  const met = new Map([
    ["2027-01-04", true],
    ["2027-01-05", true],
    ["2027-01-06", true],
    ["2027-01-07", false],
    ["2027-01-08", true],
    ["2027-01-09", true],
  ]);
  it("counts the run since the missed day, plus today once it is met", () => {
    expect(streak(met, "2027-01-10", false)).toEqual({ current: 2, best: 3 });
    expect(streak(met, "2027-01-10", true)).toEqual({ current: 3, best: 3 });
  });
  it("treats a day with no result as missed", () => {
    const gap = new Map([
      ["2027-01-04", true],
      ["2027-01-06", true],
    ]);
    expect(streak(gap, "2027-01-07", false)).toEqual({ current: 1, best: 1 });
  });
  it("is zero when yesterday was missed and today isn't met yet", () => expect(streak(met, "2027-01-08", false)).toEqual({ current: 0, best: 3 }));
});

describe("the week card", () => {
  it("starts on Monday", () => {
    expect(weekOf("2027-01-10")).toEqual({ monday: "2027-01-04", index: 6 });
    expect(weekOf("2027-01-04")).toEqual({ monday: "2027-01-04", index: 0 });
    expect(addDays("2027-03-13", 1)).toBe("2027-03-14");
  });
  it("shows met, partly and missed days, today as it stands, and nothing for days to come", () => {
    const summaries: SummaryRow[] = [
      { day: "2027-01-04", key: "day", value: 0, target: 0, met: true },
      { day: "2027-01-04", key: "water", value: 8, target: 8, met: true },
      { day: "2027-01-04", key: "checkin", value: 1, target: 1, met: true },
      { day: "2027-01-05", key: "day", value: 0, target: 0, met: true },
      { day: "2027-01-05", key: "water", value: 3, target: 8, met: false },
    ];
    const d = buildDay("2027-01-06", raw({ habits: [water], targets: [{ habit_id: "w", target: 8, effective_from: "2027-01-01" }] }), { summaries });
    const w = d.week.find((r) => r.key === "water")!.days;
    expect(w).toEqual(["met", "part", null, null, null, null, null]); // nothing logged yet today: not missed
    const c = d.week.find((r) => r.key === "checkin")!.days;
    expect(c).toEqual(["met", "missed", null, null, null, null, null]);
  });
});

describe("starting the next day on the device (no connection at midnight)", () => {
  const thu = "2027-01-14"; // a Thursday
  const d: DayData = {
    ...emptyDay(thu),
    water: { habitId: "w", name: "Water", target: 8, count: 8 },
    supplements: [{ habitId: "s", name: "Vitamin D", timeOfDay: "morning", taken: true }],
    top3: [
      { position: 1, text: "Taxes", done: true },
      { position: 2, text: "Call the bank", done: false },
      { position: 3, text: "", done: false },
    ],
    gratitude: { target: 3, entries: [{ position: 1, text: "Sun" }] },
    checkins: [{ part: "evening", mood: 4, note: "" }],
    streaks: [
      { key: "water", current: 5, best: 9 },
      { key: "gratitude", current: 2, best: 4 },
    ],
    week: [{ key: "water", days: ["met", "met", "missed", null, null, null, null] }],
    weekToday: 3,
  };
  it("starts empty with the same habits and goals, and offers unfinished items to carry over", () => {
    const n = rollDay(d, "2027-01-15");
    expect(n.day).toBe("2027-01-15");
    expect(n.water).toEqual({ habitId: "w", name: "Water", target: 8, count: 0 });
    expect(n.supplements[0].taken).toBe(false);
    expect(n.top3.every((t) => !t.text && !t.done)).toBe(true);
    expect(n.gratitude).toEqual({ target: 3, entries: [] });
    expect(n.checkins).toEqual([]);
    expect(n.carryOver).toEqual(["Call the bank"]);
  });
  it("keeps a streak whose day was met and ends one that wasn't; fills in the week", () => {
    const n = rollDay(d, "2027-01-15");
    expect(n.streaks).toEqual([
      { key: "water", current: 5, best: 9 },
      { key: "gratitude", current: 0, best: 4 },
    ]);
    expect(n.week[0].days.slice(0, 5)).toEqual(["met", "met", "missed", "met", null]);
    expect(n.weekToday).toBe(4);
  });
  it("clears the week on a Monday, and never goes backwards", () => {
    const sun = rollDay({ ...d, day: "2027-01-17", weekToday: 6 }, "2027-01-18");
    expect(sun.week[0].days.every((x) => x === null)).toBe(true);
    expect(sun.weekToday).toBe(0);
    expect(rollDay(d, thu)).toBe(d);
  });
});
