import { describe, expect, it } from "vitest";
import { appliesOn, buildDay, dayProgress, mealsOn, mealsResult, rollDay, summarizeDay, weekGrid } from "./build";
import { applyTap, isValidTap } from "./taps";
import type { DayRaw, HabitRow, MealRow } from "./types";

// 2027-01-04 is a Monday.
const read: HabitRow = { id: "11111111-1111-1111-1111-111111111111", card: "custom", kind: "count", direction: "at_least", name: "Read", unit: "pages", time_of_day: "evening", sort: 1, active_from: "2027-01-01", retired_on: null, days: 127 };
const coffee: HabitRow = { id: "22222222-2222-2222-2222-222222222222", card: "custom", kind: "count", direction: "at_most", name: "Coffee", time_of_day: "any", sort: 2, active_from: "2027-01-01", retired_on: null, days: 127 };
const lift: HabitRow = { id: "33333333-3333-3333-3333-333333333333", card: "custom", kind: "yesno", name: "Lift", time_of_day: "morning", sort: 3, active_from: "2027-01-01", retired_on: null, days: 1 | 4 | 16 }; // Mon, Wed, Fri
const prep: HabitRow = { id: "44444444-4444-4444-4444-444444444444", card: "mealprep", kind: "yesno", name: "Meal prep", time_of_day: "any", sort: 0, active_from: "2027-01-01", retired_on: null, days: 64 }; // Sunday
const meals: HabitRow = { id: "55555555-5555-5555-5555-555555555555", card: "meals", kind: "count", direction: "at_most", name: "Meals", time_of_day: null, sort: 0, active_from: "2027-01-01", retired_on: null };
const targets = [
  { habit_id: read.id, target: 10, effective_from: "2027-01-01" },
  { habit_id: read.id, target: 20, effective_from: "2027-01-06" },
  { habit_id: coffee.id, target: 2, effective_from: "2027-01-01" },
  { habit_id: meals.id, target: 4, effective_from: "2027-01-01" },
];
const raw = (over: Partial<DayRaw> = {}): DayRaw => ({ habits: [read, coffee, lift, prep, meals], targets, logs: [], items: [], checkins: [], meals: [], ...over });
const logs = (id: string, n: number) => Array.from({ length: n }, () => ({ habit_id: id, value: 1, undone_at: null }));
const meal = (m: MealRow["meal"], state: MealRow["state"], at: string, undone: string | null = null): MealRow => ({ meal: m, state, logged_at: at, undone_at: undone });

describe("weekdays a habit applies to", () => {
  it("reads the Monday-first bitmask", () => {
    expect(appliesOn(lift, "2027-01-04")).toBe(true); // Monday
    expect(appliesOn(lift, "2027-01-05")).toBe(false); // Tuesday
    expect(appliesOn(prep, "2027-01-10")).toBe(true); // Sunday
  });
});

describe("your own habits are judged by the rules of the day", () => {
  it("at least: met at the target in force that day", () => {
    const tue = summarizeDay("2027-01-05", raw({ logs: logs(read.id, 10) }));
    expect(tue.find((r) => r.key === `h:${read.id}`)).toMatchObject({ value: 10, target: 10, met: true });
    const wed = summarizeDay("2027-01-06", raw({ logs: logs(read.id, 10) }));
    expect(wed.find((r) => r.key === `h:${read.id}`)).toMatchObject({ target: 20, met: false });
  });
  it("at most: met while under the limit, missed over it", () => {
    expect(summarizeDay("2027-01-05", raw({ logs: logs(coffee.id, 2) })).find((r) => r.key === `h:${coffee.id}`)?.met).toBe(true);
    expect(summarizeDay("2027-01-05", raw({ logs: logs(coffee.id, 3) })).find((r) => r.key === `h:${coffee.id}`)?.met).toBe(false);
  });
  it("a weekday-only habit has no result on other days", () => {
    expect(summarizeDay("2027-01-05", raw()).some((r) => r.key === `h:${lift.id}`)).toBe(false);
    expect(summarizeDay("2027-01-04", raw({ logs: logs(lift.id, 1) })).find((r) => r.key === `h:${lift.id}`)?.met).toBe(true);
  });
  it("only habits that apply today are on Today, and limits don't count toward the day's progress", () => {
    const d = buildDay("2027-01-05", raw({ logs: logs(read.id, 4) }));
    expect(d.habits.map((h) => h.name)).toEqual(["Read", "Coffee"]); // no Lift on Tuesday; "any time" sorts last
    expect(d.habits.find((h) => h.name === "Read")).toMatchObject({ count: 4, target: 10, unit: "pages" });
    const p = dayProgress(d);
    expect(p).toEqual({ done: 0, total: 1 }); // Read only; Coffee is a limit, not a task
  });
});

describe("meals", () => {
  it("the newest entry that isn't undone is a meal's state", () => {
    const m = mealsOn([meal("lunch", "home", "2027-01-05T18:00:00Z"), meal("lunch", "out", "2027-01-05T19:00:00Z"), meal("dinner", "out", "2027-01-06T01:00:00Z", "2027-01-06T01:05:00Z")]);
    expect(m).toEqual({ breakfast: null, lunch: "out", dinner: null });
  });
  it("green needs no meals out and all three logged; a skipped breakfast still counts as logged", () => {
    expect(mealsResult({ breakfast: "skip", lunch: "home", dinner: "home" })).toEqual({ out: 0, logged: 3, met: true });
    expect(mealsResult({ breakfast: "skip", lunch: "out", dinner: "home" })).toMatchObject({ out: 1, met: false });
    expect(mealsResult({ breakfast: null, lunch: "home", dinner: "home" })).toMatchObject({ out: 0, met: false });
  });
  it("a day's meals are summarized, and the week counts meals out against the limit", () => {
    const mon = summarizeDay("2027-01-04", raw({ meals: [meal("lunch", "out", "2027-01-04T19:00:00Z"), meal("dinner", "out", "2027-01-05T01:00:00Z")] }));
    expect(mon.find((r) => r.key === "meals")).toMatchObject({ value: 2, met: false });
    const d = buildDay("2027-01-05", raw({ meals: [meal("breakfast", "skip", "2027-01-05T15:00:00Z"), meal("lunch", "out", "2027-01-05T19:00:00Z")] }), {
      summaries: mon.map((r) => ({ ...r })),
    });
    expect(d.mealsWeek).toEqual({ out: 3, limit: 4 });
    const row = d.week.find((r) => r.key === "meals");
    expect(row?.days.slice(0, 2)).toEqual(["missed", "part"]); // Monday two out; today one out so far
  });
});

describe("meal prep", () => {
  it("is due on its weekday and done with a tap", () => {
    const sun = buildDay("2027-01-10", raw({ logs: logs(prep.id, 1) }));
    expect(sun.mealPrep).toMatchObject({ dueToday: true, done: true });
    expect(buildDay("2027-01-09", raw()).mealPrep).toMatchObject({ dueToday: false, done: false });
  });
});

describe("week rows for your own habits", () => {
  it("are named after the habit", () => {
    const rows = weekGrid("2027-01-04", "2027-01-08", [{ day: "2027-01-04", key: `h:${read.id}`, value: 10, target: 10, met: true }], [], [read]);
    expect(rows.find((r) => r.key === `h:${read.id}`)?.label).toBe("Read");
  });
});

describe("taps for habits and meals", () => {
  const base = { id: "66666666-6666-4666-8666-666666666666", day: "2027-01-05" };
  it("knows the new kinds and refuses damaged ones", () => {
    expect(isValidTap({ ...base, kind: "habit", habitId: read.id, delta: 1 })).toBe(true);
    expect(isValidTap({ ...base, kind: "habit", habitId: read.id, delta: 2 })).toBe(false);
    expect(isValidTap({ ...base, kind: "meal", meal: "lunch", state: "out" })).toBe(true);
    expect(isValidTap({ ...base, kind: "meal", meal: "brunch", state: "out" })).toBe(false);
    expect(isValidTap({ ...base, kind: "meal", meal: "lunch", state: null })).toBe(true);
  });
  it("shows at once: a meal out adds to the week, clearing it takes it back", () => {
    let d = buildDay("2027-01-05", raw());
    d = applyTap(d, { kind: "meal", meal: "lunch", state: "out" });
    expect(d.meals.lunch).toBe("out");
    expect(d.mealsWeek.out).toBe(1);
    d = applyTap(d, { kind: "meal", meal: "lunch", state: null });
    expect(d.mealsWeek.out).toBe(0);
    d = applyTap(d, { kind: "habit", habitId: read.id, delta: 1 });
    expect(d.habits.find((h) => h.name === "Read")?.count).toBe(1);
  });
  it("a new day on the device clears today's meals and habit counts", () => {
    const d = applyTap(applyTap(buildDay("2027-01-05", raw()), { kind: "meal", meal: "lunch", state: "out" }), { kind: "habit", habitId: read.id, delta: 1 });
    const next = rollDay(d, "2027-01-06");
    expect(next.meals.lunch).toBeNull();
    expect(next.mealsWeek.out).toBe(1); // same week
    expect(next.habits.every((h) => h.count === 0)).toBe(true);
  });
});

describe("week colours for a limit", () => {
  it("over the limit is missed; within it is met once the day is over, and open today", () => {
    const rows = weekGrid(
      "2027-01-04",
      "2027-01-06",
      [
        { day: "2027-01-04", key: `h:${coffee.id}`, value: 3, target: 2, met: false },
        { day: "2027-01-05", key: `h:${coffee.id}`, value: 1, target: 2, met: true },
      ],
      [{ day: "2027-01-06", key: `h:${coffee.id}`, value: 0, target: 2, met: true }],
      [coffee],
    );
    expect(rows.find((r) => r.key === `h:${coffee.id}`)?.days.slice(0, 3)).toEqual(["missed", "met", null]);
  });
  it("a habit ID that isn't a UUID is refused before it reaches the server", () => {
    expect(isValidTap({ id: "66666666-6666-4666-8666-666666666666", day: "2027-01-05", kind: "habit", habitId: "nope", delta: 1 })).toBe(false);
  });
});

describe("the Fuel card's week of meals", () => {
  it("holds each day's three meals, today live, days ahead empty, and counts meals out from them", () => {
    const week = [
      { ...meal("lunch", "out", "2027-01-04T19:00:00Z"), day: "2027-01-04" },
      { ...meal("dinner", "home", "2027-01-05T01:00:00Z"), day: "2027-01-04" },
    ];
    let d = buildDay("2027-01-05", raw({ weekMeals: week, meals: [meal("breakfast", "skip", "2027-01-05T15:00:00Z")] }));
    expect(d.mealsDays[0]).toEqual({ breakfast: null, lunch: "out", dinner: "home" });
    expect(d.mealsDays[1]).toEqual({ breakfast: "skip", lunch: null, dinner: null });
    expect(d.mealsDays[2]).toBeNull();
    expect(d.mealsWeek.out).toBe(1);
    d = applyTap(d, { kind: "meal", meal: "lunch", state: "out" });
    expect(d.mealsDays[1]?.lunch).toBe("out");
    expect(d.mealsWeek.out).toBe(2);
    const next = rollDay(d, "2027-01-06");
    expect(next.mealsDays[1]?.lunch).toBe("out");
    expect(next.mealsDays[2]).toEqual({ breakfast: null, lunch: null, dinner: null });
  });
});
