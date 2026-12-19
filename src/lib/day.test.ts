import { describe, expect, it } from "vitest";
import { dayKey, dayPart, daysBetween, greeting, msUntilNextDay, todayHeader } from "./day";

describe("days in Mountain Time", () => {
  it("rolls over at local midnight, not UTC midnight", () => {
    // 11:30 p.m. MST on Jan 5 is 06:30 UTC on Jan 6.
    expect(dayKey(new Date("2027-01-06T06:30:00Z"))).toBe("2027-01-05");
    // 12:30 a.m. MST on Jan 6 is 07:30 UTC.
    expect(dayKey(new Date("2027-01-06T07:30:00Z"))).toBe("2027-01-06");
  });

  it("handles daylight saving (MDT is UTC-6)", () => {
    // 11:30 p.m. MDT on Jul 4 is 05:30 UTC on Jul 5.
    expect(dayKey(new Date("2027-07-05T05:30:00Z"))).toBe("2027-07-04");
    expect(dayKey(new Date("2027-07-05T06:30:00Z"))).toBe("2027-07-05");
  });

  it("handles the spring-forward day", () => {
    // Mar 14, 2027: clocks jump at 2 a.m. 1:59 a.m. MST = 08:59 UTC; 3:01 a.m. MDT = 09:01 UTC.
    expect(dayKey(new Date("2027-03-14T08:59:00Z"))).toBe("2027-03-14");
    expect(dayKey(new Date("2027-03-14T09:01:00Z"))).toBe("2027-03-14");
    expect(dayKey(new Date("2027-03-14T05:59:00Z"))).toBe("2027-03-13");
  });

  it("counts calendar days between dates", () => {
    expect(daysBetween("2026-12-18", "2027-01-01")).toBe(14);
    expect(daysBetween("2027-03-13", "2027-03-15")).toBe(2);
  });

  it("greets by Mountain Time hour, with or without a name", () => {
    expect(greeting("Sam", new Date("2027-01-06T15:00:00Z"))).toBe("Good morning, Sam."); // 8 a.m. MST
    expect(greeting("Sam", new Date("2027-01-06T21:00:00Z"))).toBe("Good afternoon, Sam."); // 2 p.m.
    expect(greeting(null, new Date("2027-01-07T02:00:00Z"))).toBe("Good evening."); // 7 p.m.
  });

  it("builds the Today header", () => {
    const h = todayHeader("Sam", new Date("2026-12-18T19:00:00Z"));
    expect(h).toMatchObject({ month: "DEC", day: "18", weekday: "Friday", nextYear: 2027, daysToNewYear: 14 });
  });
});

describe("day rollover", () => {
  it("finds the next Mountain Time midnight, in winter and across daylight saving", () => {
    // 11:30 p.m. MST on Jan 15 2027 is 06:30 UTC on Jan 16.
    expect(Math.round(msUntilNextDay(new Date("2027-01-16T06:30:00Z")) / 60_000)).toBe(30);
    // 11:00 p.m. MDT on Jul 4 2027 is 05:00 UTC on Jul 5.
    expect(Math.round(msUntilNextDay(new Date("2027-07-05T05:00:00Z")) / 60_000)).toBe(60);
  });
  it("names the part of the day", () => {
    expect(dayPart(new Date("2027-01-15T16:00:00Z"))).toBe("morning"); // 9 a.m. MST
    expect(dayPart(new Date("2027-01-15T21:00:00Z"))).toBe("afternoon"); // 2 p.m.
    expect(dayPart(new Date("2027-01-16T02:00:00Z"))).toBe("evening"); // 7 p.m.
  });
});
