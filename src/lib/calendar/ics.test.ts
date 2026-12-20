import { describe, expect, it } from "vitest";
import { parseFeed } from "./ics";

const cal = (...events: string[]) => ["BEGIN:VCALENDAR", "VERSION:2.0", ...events, "END:VCALENDAR"].join("\r\n");
const ev = (...lines: string[]) => ["BEGIN:VEVENT", ...lines, "END:VEVENT"].join("\r\n");

describe("reading a calendar feed", () => {
  it("puts an all-day event on its own day, and a several-day one on each day", () => {
    const out = parseFeed(
      cal(ev("UID:a", "DTSTART;VALUE=DATE:20261225", "DTEND;VALUE=DATE:20261226", "SUMMARY:Christmas"), ev("UID:b", "DTSTART;VALUE=DATE:20261228", "DTEND;VALUE=DATE:20261231", "SUMMARY:Break")),
      "2026-12-20",
      "2027-01-10",
    );
    expect(out.map((e) => [e.title, e.allDay, e.startDay, e.endDay])).toEqual([
      ["Christmas", true, "2026-12-25", "2026-12-25"],
      ["Break", true, "2026-12-28", "2026-12-30"],
    ]);
  });
  it("expands a weekly event, skips an excluded date, and uses Mountain Time days", () => {
    const out = parseFeed(
      cal(
        ev(
          "UID:p",
          "DTSTART;TZID=America/Denver:20261221T150000",
          "DTEND;TZID=America/Denver:20261221T153000",
          "RRULE:FREQ=WEEKLY;COUNT=4",
          "EXDATE;TZID=America/Denver:20261228T150000",
          "SUMMARY:School pickup",
          "LOCATION:Main St School",
        ),
      ),
      "2026-12-15",
      "2027-01-31",
    );
    expect(out.map((e) => e.startDay)).toEqual(["2026-12-21", "2027-01-04", "2027-01-11"]);
    expect(out[0]).toMatchObject({ title: "School pickup", location: "Main St School", allDay: false, startsAt: "2026-12-21T22:00:00.000Z" });
    expect(new Set(out.map((e) => e.uid)).size).toBe(3);
  });
  it("gives an evening event in UTC its Mountain Time day, and an overnight one both days", () => {
    const out = parseFeed(cal(ev("UID:o", "DTSTART:20261222T040000Z", "DTEND:20261222T080000Z", "SUMMARY:Late")), "2026-12-15", "2026-12-31");
    expect([out[0].startDay, out[0].endDay]).toEqual(["2026-12-21", "2026-12-22"]); // 9 pm to 1 am Mountain
  });
  it("leaves out cancelled events and events outside the window, and names untitled ones Busy", () => {
    const out = parseFeed(
      cal(
        ev("UID:c", "DTSTART:20261222T180000Z", "DTEND:20261222T190000Z", "STATUS:CANCELLED", "SUMMARY:Off"),
        ev("UID:f", "DTSTART:20270322T180000Z", "DTEND:20270322T190000Z", "SUMMARY:Far"),
        ev("UID:n", "DTSTART:20261223T180000Z", "DTEND:20261223T190000Z"),
      ),
      "2026-12-15",
      "2027-01-31",
    );
    expect(out.map((e) => e.title)).toEqual(["Busy"]);
  });
  it("reads a time with no time zone as Mountain Time, whatever zone the server runs in", () => {
    const out = parseFeed(cal(ev("UID:fl", "DTSTART:20261221T150000", "DTEND:20261221T160000", "SUMMARY:Floating")), "2026-12-15", "2026-12-31");
    expect(out[0].startsAt).toBe("2026-12-21T22:00:00.000Z"); // 3:00 pm Mountain
    const summer = parseFeed(cal(ev("UID:fs", "DTSTART:20270621T150000", "DTEND:20270621T160000", "SUMMARY:Summer")), "2027-06-15", "2027-06-30");
    expect(summer[0].startsAt).toBe("2027-06-21T21:00:00.000Z"); // 3:00 pm Mountain daylight time
  });
});
