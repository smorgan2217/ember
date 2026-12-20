import { describe, expect, it } from "vitest";
import { applySession, buildExperimentToday, buildHistory, canLog, dayNumber, reviewDue, sessionsByDay, sessionWeekdays, stats, type ExperimentRow, type SessionRow } from "./experiments";
import { applyTap, isValidTap } from "./day-data/taps";
import { emptyDay } from "./day-data/build";

const EXP = "00000000-0000-4000-8000-0000000000e1";
const row = (over: Partial<ExperimentRow>): ExperimentRow => ({
  id: EXP,
  title: "Morning rides",
  why: "feel strong",
  plan: "",
  status: "running",
  start_day: "2027-01-04",
  end_day: null,
  lesson: "",
  change: "",
  parent_id: null,
  ...over,
});
const s = (day: string, enjoyment: number, logged_at: string, undone_at: string | null = null, note = ""): SessionRow => ({ experiment_id: EXP, day, enjoyment, note, logged_at, undone_at });

describe("workout experiments", () => {
  it("numbers the days of a run and opens the review on day 7", () => {
    expect(dayNumber("2027-01-04", "2027-01-04")).toBe(1);
    expect(dayNumber("2027-01-04", "2027-01-10")).toBe(7);
    expect(reviewDue({ startDay: "2027-01-04" }, "2027-01-09")).toBe(false);
    expect(reviewDue({ startDay: "2027-01-04" }, "2027-01-10")).toBe(true);
    expect(reviewDue({ startDay: "2027-01-04" }, "2027-01-15")).toBe(true); // still waiting for the review
    expect(canLog({ startDay: "2027-01-04" }, "2027-01-10")).toBe(true);
    expect(canLog({ startDay: "2027-01-04" }, "2027-01-11")).toBe(false);
  });

  it("keeps the newest rating each day and ignores undone ones and days outside the run", () => {
    const by = sessionsByDay("2027-01-04", [
      s("2027-01-04", 6, "2027-01-04T15:00:00Z"),
      s("2027-01-04", 8, "2027-01-04T18:00:00Z"),
      s("2027-01-05", 9, "2027-01-05T15:00:00Z", "2027-01-05T16:00:00Z"),
      s("2027-01-11", 10, "2027-01-11T15:00:00Z"),
    ]);
    expect(by.map((x) => x?.enjoyment ?? null)).toEqual([8, null, null, null, null, null, null]);
  });

  it("works out sessions, average, best and notes for the review", () => {
    const st = stats([{ enjoyment: 7, note: "cold" }, null, { enjoyment: 9, note: "" }, { enjoyment: 8, note: "podcast" }, null, null, null]);
    expect(st).toEqual({ count: 3, average: 8, best: 9, notes: ["cold", "podcast"] });
    expect(stats([null, null]).average).toBeNull();
  });

  it("suggests a kept habit's days from the days that had a session", () => {
    // 2027-01-04 is a Monday: sessions on Monday and Wednesday.
    expect(sessionWeekdays("2027-01-04", [{ enjoyment: 7, note: "" }, null, { enjoyment: 8, note: "" }, null, null, null, null])).toBe(1 | 4);
    expect(sessionWeekdays("2027-01-04", [null, null, null, null, null, null, null])).toBe(127);
  });

  it("builds today's experiment and idea bank, with the tweak it follows", () => {
    const parent = row({ id: "p", status: "tweaked", title: "Lift alone", change: "with a friend", end_day: "2027-01-03", start_day: "2026-12-28" });
    const e = buildExperimentToday(
      [row({ id: "i1", status: "idea", start_day: null, title: "Swim" }), row({ parent_id: "p" })],
      [s("2027-01-05", 7, "2027-01-05T15:00:00Z")],
      [parent],
    );
    expect(e.ideas.map((i) => i.title)).toEqual(["Swim"]);
    expect(e.running?.sessions[1]?.enjoyment).toBe(7);
    expect(e.running?.tweakOf).toEqual({ title: "Lift alone", change: "with a friend" });
    expect(buildExperimentToday([], []).running).toBeNull();
  });

  it("lists finished experiments newest first with their ratings", () => {
    const h = buildHistory(
      [
        row({ id: "a", status: "dropped", start_day: "2026-12-01", end_day: "2026-12-03", lesson: "too late in the day" }),
        row({ id: "b", status: "kept", start_day: "2026-12-10", end_day: "2026-12-16", parent_id: "a" }),
        row({ id: "c", status: "idea", start_day: null }),
      ],
      [{ ...s("2026-12-10", 9, "2026-12-10T15:00:00Z"), experiment_id: "b" }],
    );
    expect(h.map((x) => x.id)).toEqual(["b", "a"]);
    expect(h[0].tweakOf).toBe("Morning rides");
    expect(h[0].sessions[0]?.enjoyment).toBe(9);
    expect(h[1].lesson).toBe("too late in the day");
    // A rating dated after the day it finished isn't counted.
    const late = buildHistory([row({ id: "d", status: "dropped", start_day: "2026-12-01", end_day: "2026-12-02" })], [{ ...s("2026-12-03", 5, "2026-12-03T15:00:00Z"), experiment_id: "d" }]);
    expect(late[0].sessions.every((x) => x === null)).toBe(true);
  });

  it("shows a session tap at once on today's bar, and clears it", () => {
    const d = { ...emptyDay("2027-01-06"), experiment: buildExperimentToday([row({})], []) };
    const tap = { kind: "session" as const, experimentId: EXP, enjoyment: 8, note: "  good  " };
    const after = applyTap(d, tap);
    expect(after.experiment?.running?.sessions[2]).toEqual({ enjoyment: 8, note: "good" });
    expect(applyTap(after, { ...tap, enjoyment: null }).experiment?.running?.sessions[2]).toBeNull();
    // Another experiment's tap, or one after the run's 7 days, changes nothing.
    expect(applySession(d.experiment, "2027-01-06", "00000000-0000-4000-8000-000000000999", 5, "")).toBe(d.experiment);
    expect(applySession(d.experiment, "2027-01-11", EXP, 5, "")).toBe(d.experiment);
  });

  it("checks a stored session tap before sending it", () => {
    const base = { id: "00000000-0000-4000-8000-000000000001", day: "2027-01-06", kind: "session", experimentId: EXP, note: "" };
    expect(isValidTap({ ...base, enjoyment: 7 })).toBe(true);
    expect(isValidTap({ ...base, enjoyment: null })).toBe(true);
    expect(isValidTap({ ...base, enjoyment: 11 })).toBe(false);
    expect(isValidTap({ ...base, enjoyment: 0 })).toBe(false);
    expect(isValidTap({ ...base, enjoyment: 7, experimentId: "nope" })).toBe(false);
  });
});
