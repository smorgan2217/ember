import { describe, expect, it } from "vitest";
import { goalLine, goalProgress, goalYear, periodOf, suggestHabit, type GoalRow } from "./goals";
import type { SummaryRow } from "./day-data/types";

const base: GoalRow = { id: "g", title: "Lift 3 times", why: "feel strong", period: "week", period_start: "2027-01-04", period_end: "2027-01-10", measure: "days", habit_key: "h:11111111-1111-1111-1111-111111111111", direction: "at_least", target: 3, sort: 1, done_at: null };
const row = (day: string, key: SummaryRow["key"], value: number, met: boolean): SummaryRow => ({ day, key, value, target: 1, met });

describe("periods", () => {
  it("weeks run Monday to Sunday, months to their last day", () => {
    expect(periodOf("week", "2027-01-07")).toEqual({ start: "2027-01-04", end: "2027-01-10" });
    expect(periodOf("month", "2027-02-14")).toEqual({ start: "2027-02-01", end: "2027-02-28" });
  });
  it("year goals are for 2027 even when set up in December 2026", () => {
    expect(goalYear("2026-12-20")).toBe(2027);
    expect(periodOf("year", "2026-12-20")).toEqual({ start: "2027-01-01", end: "2027-12-31" });
    expect(periodOf("year", "2028-03-01").start).toBe("2028-01-01");
  });
});

describe("progress matches the habit data", () => {
  it("days met: counts days in the period, with today live, and nothing outside it", () => {
    const g = goalProgress(base, "2027-01-07", [row("2027-01-03", base.habit_key!, 1, true), row("2027-01-04", base.habit_key!, 1, true), row("2027-01-05", base.habit_key!, 0, false)], [row("2027-01-07", base.habit_key!, 1, true)]);
    expect(g.value).toBe(2);
    expect(g.pct).toBeCloseTo(2 / 3);
    expect(g.done).toBe(false);
    expect(goalLine(g)).toBe("2 of 3 days");
  });
  it("a total, at most: meals out against an allowance, over is flagged", () => {
    const meals: GoalRow = { ...base, title: "Eat out 3 or fewer", measure: "total", habit_key: "meals", direction: "at_most", target: 3 };
    const g = goalProgress(meals, "2027-01-07", [row("2027-01-04", "meals", 2, false), row("2027-01-05", "meals", 1, false)], [row("2027-01-07", "meals", 1, false)]);
    expect(g.value).toBe(4);
    expect(g.over).toBe(true);
    expect(goalLine(g, "meals out")).toBe("4 of at most 3 meals out");
  });
  it("yes/no: done when ticked", () => {
    const g = goalProgress({ ...base, measure: "yesno", habit_key: null, target: 1, done_at: "2027-01-05T10:00:00Z" }, "2027-01-07", [], []);
    expect(g.done).toBe(true);
    expect(g.pct).toBe(1);
  });
  it("a period that is over is closed", () => {
    expect(goalProgress(base, "2027-01-11", [], []).closed).toBe(true);
  });
});

describe("suggesting the habit from a goal's words", () => {
  const own = [
    { key: "h:11111111-1111-1111-1111-111111111111" as const, name: "Lift" },
    { key: "h:22222222-2222-2222-2222-222222222222" as const, name: "Read" },
  ];
  it("prefers your own habits, then the fixed groups", () => {
    expect(suggestHabit("Lift 3 times", own)).toBe(own[0].key);
    expect(suggestHabit("Read 300 pages this month", own)).toBe(own[1].key);
    expect(suggestHabit("Eat out 3 or fewer", own)).toBe("meals");
    expect(suggestHabit("8 glasses of water 6 days", own)).toBe("water");
    expect(suggestHabit("Book the race", own)).toBeNull();
  });
});
