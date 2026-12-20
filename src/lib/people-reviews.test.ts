import { describe, expect, it } from "vitest";
import { applyReach, buildPeople, dueOn, dueText, everyText, isDue, sortPeople, type PersonRow } from "./people";
import { cleanAreas, DEFAULT_AREAS, mondayOf, openWeek, orderedRatings, showOnToday, weekLabel } from "./reviews";
import { keysIn, longestRun, records, weeksOf } from "./year";
import { applyTap, isValidTap } from "./day-data/taps";
import { emptyDay } from "./day-data/build";

const ID = "00000000-0000-4000-8000-0000000000a1";
const person = (over: Partial<PersonRow> = {}): PersonRow => ({ id: ID, name: "Mom", how: "call", every_days: 7, snoozed_until: null, sort: 1, added_on: "2026-11-01", ...over });

describe("reach-outs", () => {
  it("is due once the gap since the last contact reaches its frequency", () => {
    const p = buildPeople([person()], [{ person_id: ID, day: "2026-12-10", logged_at: "x", undone_at: null }], "2026-12-16", "2026-12-14").list[0];
    expect(dueOn(p)).toBe("2026-12-17");
    expect(isDue(p, "2026-12-16")).toBe(false);
    expect(dueText(p, "2026-12-16")).toBe("due tomorrow");
    expect(isDue(p, "2026-12-17")).toBe(true);
    expect(dueText(p, "2026-12-19")).toBe("2 days late");
  });

  it("treats someone never reached as due, and a snooze hides them until it ends", () => {
    const p = buildPeople([person()], [], "2026-12-16", "2026-12-14").list[0];
    expect(isDue(p, "2026-12-16")).toBe(true);
    expect(dueText(p, "2026-12-16")).toBe("due today");
    const snoozed = buildPeople([person({ snoozed_until: "2026-12-20" })], [], "2026-12-16", "2026-12-14").list[0];
    expect(isDue(snoozed, "2026-12-16")).toBe(false);
    expect(dueText(snoozed, "2026-12-16")).toBe("snoozed to Sun");
  });

  it("counts this week's reach-outs and ignores undone ones", () => {
    const p = buildPeople(
      [person()],
      [
        { person_id: ID, day: "2026-12-15", logged_at: "a", undone_at: null },
        { person_id: ID, day: "2026-12-16", logged_at: "b", undone_at: "c" },
        { person_id: ID, day: "2026-12-12", logged_at: "d", undone_at: null },
      ],
      "2026-12-16",
      "2026-12-14",
    );
    expect(p.weekCount).toBe(1);
    expect(p.list[0].lastContact).toBe("2026-12-15");
    expect(p.list[0].doneToday).toBe(false);
  });

  it("shows Done at once, and taking it back restores the earlier gap", () => {
    const d = { ...emptyDay("2026-12-16"), people: buildPeople([person()], [{ person_id: ID, day: "2026-12-05", logged_at: "a", undone_at: null }], "2026-12-16", "2026-12-14") };
    const done = applyTap(d, { kind: "reach", personId: ID, done: true });
    expect(done.people?.list[0]).toMatchObject({ doneToday: true, lastContact: "2026-12-16" });
    expect(done.people?.weekCount).toBe(1);
    const back = applyTap(done, { kind: "reach", personId: ID, done: false });
    expect(back.people?.list[0]).toMatchObject({ doneToday: false, lastContact: "2026-12-05" });
    expect(applyReach(back.people, "2026-12-16", ID, false)).toBe(back.people);
    expect(isValidTap({ id: ID, day: "2026-12-16", kind: "reach", personId: ID, done: true })).toBe(true);
    expect(isValidTap({ id: ID, day: "2026-12-16", kind: "reach", personId: "nope", done: true })).toBe(false);
  });

  it("puts who's due first, and says how often in words", () => {
    const rows = [person({ id: "b", name: "B", every_days: 30 }), person({ id: "a", name: "A", every_days: 7 })];
    const reaches = [
      { person_id: "a", day: "2026-12-01", logged_at: "x", undone_at: null },
      { person_id: "b", day: "2026-12-10", logged_at: "x", undone_at: null },
    ];
    expect(sortPeople(buildPeople(rows, reaches, "2026-12-16", "2026-12-14").list, "2026-12-16").map((p) => p.name)).toEqual(["A", "B"]);
    expect([1, 7, 14, 30, 10].map(everyText)).toEqual(["every day", "every week", "every 2 weeks", "every month", "every 10 days"]);
  });
});

describe("weekly review", () => {
  it("opens this week's review on Sunday at 6 pm, and last week's from Monday to Saturday", () => {
    expect(openWeek("2026-12-20", 17)).toBeNull(); // Sunday, before 6 pm
    expect(openWeek("2026-12-20", 18)).toEqual({ weekStart: "2026-12-14", which: "this" });
    expect(openWeek("2026-12-21", 9)).toEqual({ weekStart: "2026-12-14", which: "last" });
    expect(openWeek("2026-12-26", 23)).toEqual({ weekStart: "2026-12-14", which: "last" });
    expect(mondayOf("2026-12-20")).toBe("2026-12-14");
  });

  it("shows on Today from Sunday 6 pm through Monday while it isn't saved", () => {
    const r = { areas: DEFAULT_AREAS, thisWeek: null, lastWeek: null };
    expect(showOnToday("2026-12-20", 19, r)).toBe(true);
    expect(showOnToday("2026-12-21", 9, r)).toBe(true);
    expect(showOnToday("2026-12-22", 9, r)).toBe(false); // Tuesday on, it waits on Week
    const saved = { weekStart: "2026-12-14", wentWell: "", hard: "", tryNext: "", ratings: {}, savedAt: "x" };
    expect(showOnToday("2026-12-21", 9, { ...r, lastWeek: saved })).toBe(false);
    expect(showOnToday("2026-12-20", 19, undefined)).toBe(false);
  });

  it("cleans life areas and keeps ratings in their order", () => {
    expect(cleanAreas(null)).toEqual(DEFAULT_AREAS);
    expect(cleanAreas([" Body ", "body", "", "Mind", 3])).toEqual(["Body", "Mind"]);
    expect(cleanAreas(["a", "b", "c", "d", "e", "f", "g", "h", "i"])).toHaveLength(8);
    const r = { weekStart: "2026-12-14", wentWell: "", hard: "", tryNext: "", ratings: { Mind: 8, Body: 7, Old: 5 }, savedAt: "x" };
    expect(orderedRatings(r, ["Body", "Mind"])).toEqual([
      ["Body", 7],
      ["Mind", 8],
      ["Old", 5],
    ]);
    expect(weekLabel("2026-12-14")).toBe("Dec 14–20");
    expect(weekLabel("2026-12-28")).toBe("Dec 28–Jan 3");
  });
});

describe("the year", () => {
  it("lays days out in Monday-first weeks", () => {
    const w = weeksOf("2027-01-01", "2027-01-10"); // a Friday
    expect(w).toHaveLength(2);
    expect(w[0].slice(0, 4)).toEqual([null, null, null, null]);
    expect(w[0][4]).toBe("2027-01-01");
    expect(w[1][6]).toBe("2027-01-10");
  });

  it("finds each habit's longest run of met days", () => {
    const rows = ["01", "02", "03", "05", "06"].map((d) => ({ day: `2027-01-${d}`, key: "water", met: true, value: 8 }));
    rows.push({ day: "2027-01-04", key: "water", met: false, value: 3 });
    rows.push({ day: "2027-01-01", key: "h:x", met: true, value: 1 });
    expect(longestRun("water", rows)).toBe(3);
    expect(records(rows)).toEqual([
      { key: "water", days: 3 },
      { key: "h:x", days: 1 },
    ]);
    expect(keysIn(rows)).toEqual(["water", "h:x"]);
  });
});
