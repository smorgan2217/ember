import { describe, expect, it } from "vitest";
import { allDayBars, dayRuns, dropTarget, hourRange, kidsDays, pieceOn, placeDay, weekDays } from "./week";
import type { AgendaEvent } from "./types";

const ev = (id: string, startsAt: string, endsAt: string, extra: Partial<AgendaEvent> = {}): AgendaEvent => ({
  id,
  uid: id,
  title: id,
  location: "",
  allDay: false,
  startsAt,
  endsAt,
  startDay: extra.startDay ?? "2026-12-21",
  endDay: extra.endDay ?? extra.startDay ?? "2026-12-21",
  source: "life",
  feedName: "Life",
  color: "orange",
  kidsDays: false,
  ...extra,
});

describe("the Week view's layout", () => {
  const days = weekDays("2026-12-23");
  it("runs Monday to Sunday", () => {
    expect(days).toEqual(["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27"]);
    expect(weekDays("2026-12-27")[0]).toBe("2026-12-21");
  });
  it("puts overlapping events side by side, and others full width", () => {
    const placed = placeDay(
      [
        ev("a", "2026-12-21T16:00:00Z", "2026-12-21T17:00:00Z"), // 9-10 am Mountain
        ev("b", "2026-12-21T16:30:00Z", "2026-12-21T17:30:00Z"), // 9:30-10:30
        ev("c", "2026-12-21T20:00:00Z", "2026-12-21T21:00:00Z"), // 1-2 pm
      ],
      "2026-12-21",
    );
    expect(placed.map((p) => [p.e.id, p.start, p.lane, p.lanes])).toEqual([
      ["a", 540, 0, 2],
      ["b", 570, 1, 2],
      ["c", 780, 0, 1],
    ]);
  });
  it("splits an overnight event across its two days, and widens the hours to fit", () => {
    const late = ev("late", "2026-12-22T05:00:00Z", "2026-12-22T09:00:00Z", { startDay: "2026-12-21", endDay: "2026-12-22" }); // 10 pm to 2 am
    expect(pieceOn(late, "2026-12-21")).toEqual({ start: 1320, end: 1440 });
    expect(pieceOn(late, "2026-12-22")).toEqual({ start: 0, end: 120 });
    expect(hourRange([late], days)).toEqual({ from: 0, to: 24 });
    expect(hourRange([], days)).toEqual({ from: 7, to: 21 });
  });
  it("stacks all-day events that share days into separate rows", () => {
    const bars = allDayBars(
      [ev("break", "", "", { allDay: true, startDay: "2026-12-21", endDay: "2026-12-25" }), ev("xmas", "", "", { allDay: true, startDay: "2026-12-25", endDay: "2026-12-25" }), ev("trip", "", "", { allDay: true, startDay: "2026-12-26", endDay: "2027-01-02" })],
      days,
    );
    expect(bars.map((b) => [b.e.id, b.from, b.to, b.row])).toEqual([
      ["break", 0, 4, 0],
      ["xmas", 4, 4, 1],
      ["trip", 5, 6, 0],
    ]);
  });
  it("shades kids' days from calendars marked that way, and names them", () => {
    const set = kidsDays([ev("k", "", "", { allDay: true, source: "feed", kidsDays: true, startDay: "2026-12-25", endDay: "2026-12-27" }), ev("x", "", "", { allDay: true, source: "feed", startDay: "2026-12-21" })], days);
    expect([...set]).toEqual(["2026-12-25", "2026-12-26", "2026-12-27"]);
    expect(dayRuns(days, set)).toBe("Fri–Sun");
    expect(dayRuns(days, new Set(["2026-12-21", "2026-12-23", "2026-12-24"]))).toBe("Mon, Wed–Thu");
  });
  it("drops a dragged event on a 15-minute mark, on the new day, keeping its length", () => {
    expect(dropTarget("2026-12-21", 540, 600, 2, 37)).toEqual({ day: "2026-12-23", start: "09:30", end: "10:30" });
    expect(dropTarget("2026-12-21", 1380, 1440 - 1, 0, 120)).toEqual({ day: "2026-12-21", start: "23:00", end: "23:59" });
    expect(dropTarget("2026-12-21", 30, 90, -1, -120)).toEqual({ day: "2026-12-20", start: "00:00", end: "01:00" });
  });
});

describe("day-long events", () => {
  it("puts a 5 pm to 5 pm event along the top, not in the grid", async () => {
    const { isBanner, bannerLabel } = await import("./types");
    const { allDayBars, placeDay, weekDays } = await import("./week");
    const e = {
      id: "k", uid: "k", title: "Kids", location: "", allDay: false,
      startsAt: "2026-12-15T00:00:00.000Z", endsAt: "2026-12-16T00:00:00.000Z", // 5 pm Mon to 5 pm Tue, Denver
      startDay: "2026-12-14", endDay: "2026-12-15", source: "feed" as const, feedName: "Coparent", color: "orange" as const, kidsDays: true,
    };
    expect(isBanner(e)).toBe(true);
    expect(placeDay([e], "2026-12-14")).toEqual([]);
    const bars = allDayBars([e], weekDays("2026-12-14"));
    expect(bars.map((b) => [b.from, b.to])).toEqual([[0, 1]]);
    expect(bannerLabel(e, "2026-12-14")).toBe("from 5pm");
    expect(bannerLabel(e, "2026-12-15")).toBe("until 5pm");
    expect(isBanner({ ...e, endsAt: "2026-12-15T02:00:00.000Z" })).toBe(false);
  });
});

describe("kids' days on a shared calendar", () => {
  it("counts only events whose name includes the match", async () => {
    const { countsAsKids, cleanKidsMatch } = await import("./types");
    expect(countsAsKids("Kids with Dad, 5pm", true, "with dad")).toBe(true);
    expect(countsAsKids("Kids with Mom", true, "with Dad")).toBe(false);
    expect(countsAsKids("Anything", true, null)).toBe(true);
    expect(countsAsKids("with Dad", false, "with Dad")).toBe(false);
    expect(cleanKidsMatch("  with   Dad ")).toBe("with Dad");
    expect(cleanKidsMatch("   ")).toBe(null);
  });
});

describe("day-long bars meet end to end", () => {
  it("puts a stretch ending at 4 pm and one starting at 4 pm on one row, placed by time", async () => {
    const { allDayBars, weekDays } = await import("./week");
    const { rangeLabel } = await import("./types");
    const base = { location: "", allDay: false, source: "feed" as const, feedName: "Coparent", color: "orange" as const, kidsDays: true };
    const a = { ...base, id: "a", uid: "a", title: "With Dad", startsAt: "2026-12-18T22:30:00.000Z", endsAt: "2026-12-24T23:00:00.000Z", startDay: "2026-12-18", endDay: "2026-12-24" }; // Fri 3:30 pm to Thu 4 pm
    const b = { ...base, id: "b", uid: "b", title: "With Mom", startsAt: "2026-12-24T23:00:00.000Z", endsAt: "2026-12-31T23:00:00.000Z", startDay: "2026-12-24", endDay: "2026-12-31" }; // Thu 4 pm on
    const bars = allDayBars([a, b], weekDays("2026-12-21"));
    expect(bars.map((x) => x.row)).toEqual([0, 0]);
    expect(bars[0].x0).toBe(0); // started last week
    expect(bars[0].x1).toBeCloseTo(3 + 16 / 24); // Thursday, 4 pm
    expect(bars[1].x0).toBeCloseTo(3 + 16 / 24);
    expect(bars[1].x1).toBe(7);
    expect(rangeLabel(a)).toBe("Fri, Dec 18, 3:30 pm to Thu, Dec 24, 4:00 pm");
  });
});
