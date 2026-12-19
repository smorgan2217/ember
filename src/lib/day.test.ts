import { describe, expect, it } from "vitest";
import { dayKey, daysBetween } from "./day";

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
});
