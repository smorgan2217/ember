import { describe, expect, it } from "vitest";
import { checkInput, clashes, denverToUtc, fromGoogle, nameOnly, toGoogle } from "./map";
import { seal, unseal } from "./crypto";

describe("Life calendar events", () => {
  it("reads Google's timed and all-day events onto Mountain Time days", () => {
    expect(fromGoogle({ id: "a", summary: "Gym", start: { dateTime: "2026-12-21T17:30:00-07:00" }, end: { dateTime: "2026-12-21T18:30:00-07:00" } })).toMatchObject({
      all_day: false,
      start_day: "2026-12-21",
      starts_at: "2026-12-22T00:30:00.000Z",
    });
    expect(fromGoogle({ id: "b", summary: "Trip", start: { date: "2026-12-26" }, end: { date: "2026-12-29" } })).toMatchObject({ all_day: true, start_day: "2026-12-26", end_day: "2026-12-28" });
    expect(fromGoogle({ id: "c", status: "cancelled" })).toBeNull();
    expect(fromGoogle({ id: "d", start: { dateTime: "2026-12-21T10:00:00Z" }, end: { dateTime: "2026-12-21T11:00:00Z" } })?.title).toBe("Busy");
  });
  it("writes what was typed as Mountain Time, and checks it first", () => {
    expect(toGoogle({ title: " Dinner  out ", day: "2026-12-21", allDay: false, start: "18:00", end: "19:30" })).toEqual({
      summary: "Dinner out",
      location: undefined,
      start: { dateTime: "2026-12-21T18:00:00", timeZone: "America/Denver" },
      end: { dateTime: "2026-12-21T19:30:00", timeZone: "America/Denver" },
    });
    expect(toGoogle({ title: "Off", day: "2026-12-31", allDay: true })).toMatchObject({ start: { date: "2026-12-31" }, end: { date: "2027-01-01" } });
    expect(checkInput({ title: "", day: "2026-12-21", allDay: true })).toMatch(/name/);
    expect(checkInput({ title: "X", day: "2026-12-21", allDay: false, start: "10:00", end: "09:00" })).toMatch(/after/);
    expect(checkInput({ title: "X", day: "2026-12-21", allDay: false, start: "10:00", end: "11:00" })).toBeNull();
  });
  it("turns Mountain Time into the right moment in winter and summer", () => {
    expect(denverToUtc("2026-12-21", "15:00").toISOString()).toBe("2026-12-21T22:00:00.000Z");
    expect(denverToUtc("2027-07-04", "15:00").toISOString()).toBe("2027-07-04T21:00:00.000Z");
  });
  it("finds clashes with timed events only", () => {
    const ev = [
      { id: "1", allDay: false, startsAt: "2026-12-21T22:00:00Z", endsAt: "2026-12-21T22:30:00Z" },
      { id: "2", allDay: true, startsAt: "2026-12-21T07:00:00Z", endsAt: "2026-12-22T07:00:00Z" },
    ];
    expect(clashes(ev, "2026-12-21T22:15:00Z", "2026-12-21T23:00:00Z").map((e) => e.id)).toEqual(["1"]);
    expect(clashes(ev, "2026-12-21T22:30:00Z", "2026-12-21T23:00:00Z")).toEqual([]);
    expect(clashes(ev, "2026-12-21T22:15:00Z", "2026-12-21T23:00:00Z", "1")).toEqual([]);
  });
  it("locks the Google token so the database copy alone is useless", () => {
    const k = Buffer.alloc(32, 7).toString("base64");
    const sealed = seal("1//refresh-token", k);
    expect(sealed).not.toContain("refresh");
    expect(unseal(sealed, k)).toBe("1//refresh-token");
    expect(() => unseal(sealed, Buffer.alloc(32, 8).toString("base64"))).toThrow();
    expect(() => seal("x", "short")).toThrow();
  });
  it("clears the other kind of time when switching between all-day and timed, and renames without touching times", () => {
    expect(toGoogle({ title: "Off", day: "2026-12-21", allDay: true }, true)).toMatchObject({
      start: { date: "2026-12-21", dateTime: null, timeZone: null },
      end: { date: "2026-12-22", dateTime: null, timeZone: null },
    });
    expect(toGoogle({ title: "Gym", day: "2026-12-21", allDay: false, start: "06:00", end: "07:00" }, true)).toMatchObject({ start: { date: null }, end: { date: null } });
    const rename = nameOnly({ title: "  Trip to  Denver " });
    expect(rename).toEqual({ summary: "Trip to Denver", location: undefined });
    expect("start" in rename).toBe(false);
  });
});
