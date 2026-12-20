import { notFound } from "next/navigation";
import { AppShell } from "@/components/app-shell/app-shell";
import { WeekView } from "@/components/week/week-view";
import { parseTheme } from "@/lib/theme";
import { dayKey } from "@/lib/day";
import { addDays, weekOf } from "@/lib/day-data/build";
import { sampleDay } from "@/components/today/sample";
import { denverToUtc } from "@/lib/google/map";
import type { Agenda, AgendaEvent } from "@/lib/calendar/types";

/**
 * Development-only preview of the Week view with made-up events, for checking layouts.
 * `?layout=lanes` for day lanes; `?theme=`. Nothing saves. Returns 404 in production.
 */
export default async function PreviewWeek({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (process.env.NODE_ENV === "production" && process.env.EMBER_PREVIEW !== "1") notFound();
  const { theme, layout, review } = await searchParams;
  const t = typeof theme === "string" ? parseTheme(theme) : undefined;
  const today = dayKey();
  const monday = weekOf(today).monday;
  return (
    <div data-theme={t} className="relative text-text">
      {t && <div aria-hidden="true" className="fixed inset-0 -z-10 bg-bg" />}
      <AppShell title="Sam's 2027" theme={t ?? "classic"} isAdmin day={sampleDay(today, "run", review === "1")} sample>
        <WeekView monday={monday} today={today} initial={previewWeek(monday)} grid={null} layout={layout === "lanes" ? "lanes" : "grid"} />
      </AppShell>
    </div>
  );
}

function previewWeek(monday: string): Agenda {
  const d = (i: number) => addDays(monday, i);
  const ev = (id: string, day: number, start: string, end: string, title: string, extra: Partial<AgendaEvent> = {}): AgendaEvent => ({
    id,
    uid: id,
    title,
    location: "",
    allDay: false,
    startsAt: denverToUtc(d(day), start).toISOString(),
    endsAt: denverToUtc(d(day), end).toISOString(),
    startDay: d(day),
    endDay: d(day),
    source: "life",
    feedName: "Life",
    color: "orange",
    kidsDays: false,
    ...extra,
  });
  const feed = (color: AgendaEvent["color"], feedName: string, kids = false) => ({ source: "feed" as const, color, feedName, kidsDays: kids });
  const allDay = (id: string, from: number, to: number, title: string, extra: Partial<AgendaEvent>): AgendaEvent => ({
    ...ev(id, from, "00:00", "23:59", title, extra),
    allDay: true,
    startDay: d(from),
    endDay: d(to),
  });
  return {
    day: monday,
    feedCount: 3,
    failing: 0,
    google: { email: "sam.ember@gmail.com", problem: null },
    events: [
      allDay("a1", 0, 4, "Winter break", feed("blue", "School")),
      allDay("a2", 4, 6, "Kids with you", feed("orange", "Coparent", true)),
      allDay("a3", 4, 4, "Christmas", feed("violet", "US holidays")),
      { ...ev("k1", 0, "17:00", "17:00", "Kids with Sam", feed("orange", "Coparent", true)), endsAt: denverToUtc(d(1), "17:00").toISOString(), endDay: d(1) },
      { ...ev("k2", 1, "17:00", "17:00", "Kids with Pat", feed("orange", "Coparent", true)), endsAt: denverToUtc(d(3), "16:00").toISOString(), endDay: d(3) },
      { ...ev("k3", 3, "16:00", "16:00", "Kids with Sam", feed("orange", "Coparent", true)), endsAt: denverToUtc(d(9), "16:00").toISOString(), endDay: d(9) },
      ev("e1", 0, "06:30", "07:30", "Gym"),
      ev("e2", 0, "15:00", "15:30", "School pickup", feed("orange", "Coparent")),
      ev("e3", 0, "18:00", "19:30", "Dinner with Mom"),
      ev("e4", 1, "12:00", "13:00", "Dentist", feed("green", "Family")),
      ev("e5", 1, "12:30", "13:30", "Lunch with Alex"),
      ev("e6", 1, "17:30", "18:15", "Walk + podcast"),
      ev("e7", 2, "09:00", "10:00", "Plan the week"),
      ev("e8", 2, "15:00", "15:30", "School pickup", feed("orange", "Coparent")),
      ev("e9", 3, "10:00", "11:00", "Groceries"),
      ev("e10", 3, "19:00", "21:00", "Movie night"),
      ev("e11", 4, "16:00", "16:30", "Exchange", feed("orange", "Coparent")),
      ev("e12", 5, "09:00", "11:00", "Sledding"),
      ev("e13", 6, "10:00", "11:00", "Church"),
    ],
  };
}
