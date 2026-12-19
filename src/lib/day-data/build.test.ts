import { describe, expect, it } from "vitest";
import { activeOn, buildDay, dayProgress, targetOn } from "./build";
import type { HabitRow } from "./types";

const water: HabitRow = { id: "w", card: "water", name: "Water", time_of_day: null, sort: 0, active_from: "2027-01-01", retired_on: null };
const vitD: HabitRow = { id: "d", card: "supplements", name: "Vitamin D", time_of_day: "morning", sort: 1, active_from: "2027-01-01", retired_on: null };
const mag: HabitRow = { id: "m", card: "supplements", name: "Magnesium", time_of_day: "evening", sort: 2, active_from: "2027-01-01", retired_on: "2027-02-01" };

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
    [water, vitD, mag],
    [{ habit_id: "w", target: 8, effective_from: "2027-01-01" }],
    [
      { habit_id: "w", value: 1, undone_at: null },
      { habit_id: "w", value: 1, undone_at: "2027-01-15T10:00:00Z" },
      { habit_id: "w", value: 1, undone_at: null },
      { habit_id: "d", value: 1, undone_at: null },
    ],
    [{ position: 2, text: "Call a friend", done_at: "2027-01-15T12:00:00Z" }],
  );
  it("counts water without undone taps", () => expect(day.water).toEqual({ habitId: "w", name: "Water", target: 8, count: 2 }));
  it("lists supplements in order and marks the taken ones", () =>
    expect(day.supplements.map((s) => [s.name, s.taken])).toEqual([
      ["Vitamin D", true],
      ["Magnesium", false],
    ]));
  it("always has three top-three slots", () => expect(day.top3.map((t) => t.text)).toEqual(["", "Call a friend", ""]));
  it("measures progress over set-up habits and filled-in items", () => expect(dayProgress(day)).toEqual({ done: 2, total: 4 }));
  it("has no water card until a goal is set", () =>
    expect(buildDay("2027-01-15", [water], [], [], []).water).toBeNull());
});
