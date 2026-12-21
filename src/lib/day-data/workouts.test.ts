import { describe, expect, it } from "vitest";
import { buildDay, rollDay, summarizeDay, weekGrid, weeksInARow } from "./build";
import { applyTap } from "./taps";
import type { DayRaw, HabitRow, SummaryRow } from "./types";

// 2027-01-04 is a Monday.
const workout: HabitRow = { id: "66666666-6666-6666-6666-666666666666", card: "workout", kind: "yesno", direction: "at_least", name: "Workout", time_of_day: "any", sort: 0, active_from: "2027-01-01", retired_on: null };
const targets = [
  { habit_id: workout.id, target: 3, effective_from: "2027-01-01" },
  { habit_id: workout.id, target: 4, effective_from: "2027-01-11" },
];
const raw = (over: Partial<DayRaw> = {}): DayRaw => ({ habits: [workout], targets, logs: [], items: [], checkins: [], ...over });
const tick = [{ habit_id: workout.id, value: 1, undone_at: null }];
const done = (day: string, target = 3): SummaryRow => ({ day, key: "workout", value: 1, target, met: true });

describe("workouts", () => {
  it("counts a day with a workout logged or a rated session, with the week's target in force", () => {
    expect(summarizeDay("2027-01-05", raw({ logs: tick })).find((r) => r.key === "workout")).toMatchObject({ value: 1, target: 3, met: true });
    expect(summarizeDay("2027-01-12", raw({ sessions: [{ day: "2027-01-12" }] })).find((r) => r.key === "workout")).toMatchObject({ target: 4 });
    // A rest day has no result (it isn't a miss).
    expect(summarizeDay("2027-01-05", raw()).find((r) => r.key === "workout")).toBeUndefined();
    // A rated session counts even before a target is set.
    expect(summarizeDay("2027-01-05", raw({ habits: [], sessions: [{ day: "2027-01-05" }] })).find((r) => r.key === "workout")).toMatchObject({ target: 0 });
  });

  it("shows workout days on the week grid and leaves rest days blank", () => {
    const g = weekGrid("2027-01-04", "2027-01-07", [done("2027-01-04"), done("2027-01-06")], []);
    expect(g.find((r) => r.key === "workout")?.days).toEqual(["met", null, "met", null, null, null, null]);
    expect(g.find((r) => r.key === "workout")?.label).toBe("Workout");
  });

  it("counts this week against the target, and weeks in a row that met it", () => {
    const summaries = [
      // Two weeks back: 3 of 3. Last week: 3 of 3. This week so far: 1.
      done("2026-12-21"), done("2026-12-23"), done("2026-12-25"),
      done("2026-12-28"), done("2026-12-30"), done("2027-01-01"),
      done("2027-01-04"),
    ];
    const d = buildDay("2027-01-06", raw({ logs: tick }), { summaries });
    expect(d.workout).toMatchObject({ target: 3, week: 2, doneToday: true, logged: true, weeksInARow: 2 });
    // A week that fell short breaks the run.
    expect(weeksInARow([done("2026-12-21"), done("2026-12-28"), done("2026-12-30"), done("2027-01-01")], "2027-01-04", 0, 3)).toBe(1);
    // This week joins once it meets its target.
    expect(weeksInARow(summaries, "2027-01-04", 3, 3)).toBe(3);
  });

  it("logs a workout at once, and a rated session counts the same day", () => {
    const d = buildDay("2027-01-06", raw(), { summaries: [done("2027-01-04"), done("2027-01-05")] });
    expect(d.workout).toMatchObject({ week: 2, doneToday: false, weeksInARow: 0 });
    const logged = applyTap(d, { kind: "habitDone", habitId: workout.id, done: true });
    expect(logged.workout).toMatchObject({ logged: true, doneToday: true, week: 3, weeksInARow: 1 });
    const back = applyTap(logged, { kind: "habitDone", habitId: workout.id, done: false });
    expect(back.workout).toMatchObject({ logged: false, doneToday: false, week: 2, weeksInARow: 0 });

    const withRun = {
      ...d,
      experiment: { running: { id: "00000000-0000-4000-8000-0000000000e1", title: "Rides", why: "", plan: "", startDay: "2027-01-05", sessions: [null, null, null, null, null, null, null] }, ideas: [] },
    };
    const rated = applyTap(withRun, { kind: "session", experimentId: "00000000-0000-4000-8000-0000000000e1", enjoyment: 7, note: "" });
    expect(rated.workout).toMatchObject({ doneToday: true, week: 3 });
  });

  it("starts a new day without a workout, and a new week from zero", () => {
    const d = buildDay("2027-01-10", raw({ logs: tick }), { summaries: [done("2027-01-04"), done("2027-01-06")] });
    expect(d.workout).toMatchObject({ week: 3, weeksInARow: 1 });
    const monday = rollDay(d, "2027-01-11");
    expect(monday.workout).toMatchObject({ doneToday: false, logged: false, week: 0, weeksInARow: 1 });
  });
});
