import { notFound } from "next/navigation";
import { todayHeader } from "@/lib/day";
import { TodayView } from "@/components/today/today-view";
import { AppShell } from "@/components/app-shell/app-shell";
import { parseTheme } from "@/lib/theme";
import { dayKey } from "@/lib/day";
import { emptyDay } from "@/lib/day-data/build";
import { sampleDay } from "@/components/today/sample";
import type { Agenda } from "@/lib/calendar/types";

/**
 * Development-only preview of the Today screen without signing in, used to check layouts.
 * With `?offline=1` the outbox is switched on, to test taps waiting with the browser offline;
 * `?side=left` puts the edge menu on the left; `?calendar=1` shows the real Plan and Next up
 * cards with made-up events (`?calendar=none` with no calendars); `?exp=review` or `?exp=none` shows
 * the workout experiment at its day 7 review, or with none running; `?review=1` opens the weekly review.
 * Returns 404 in production.
 */
export default async function PreviewToday({ searchParams }: PageProps<"/preview/today">) {
  const { theme, empty, offline, side, calendar, exp, review } = await searchParams;
  if (process.env.NODE_ENV === "production" && process.env.EMBER_PREVIEW !== "1") notFound();
  const t = typeof theme === "string" ? parseTheme(theme) : undefined;
  return (
    <div data-theme={t} className="relative text-text">
      {t && <div aria-hidden="true" className="fixed inset-0 -z-10 bg-bg" />}
      <AppShell title="Sam's 2027" theme={t ?? "classic"} side={side === "left" ? "left" : "right"} isAdmin day={empty ? emptyDay(dayKey()) : sampleDay(dayKey(), exp === "review" || exp === "none" ? exp : "run", review === "1")} sample={!offline} userId={offline ? "00000000-0000-4000-8000-000000000000" : undefined}>
        <main>
          <TodayView {...todayHeader("Sam")} agenda={calendar ? previewAgenda(dayKey(), calendar === "none") : undefined} />
        </main>
      </AppShell>
    </div>
  );
}

/** Made-up events around now, for checking the calendar cards' layout. */
function previewAgenda(day: string, none: boolean): Agenda {
  const at = (h: number, m = 0) => new Date(Date.now() + (h * 60 + m) * 60_000).toISOString();
  const ev = (id: string, title: string, start: string, end: string, feedName: string, color: Agenda["events"][number]["color"], extra: Partial<Agenda["events"][number]> = {}): Agenda["events"][number] => ({
    id, uid: id, title, location: "", allDay: false, startsAt: start, endsAt: end, startDay: day, endDay: day, source: "feed", feedName, color, kidsDays: false, ...extra,
  });
  return none
    ? { day, events: [], feedCount: 0, failing: 0, google: null }
    : {
        day,
        feedCount: 3,
        failing: 0,
        events: [
          ev("1", "Winter break", at(-12), at(12), "School", "blue", { allDay: true }),
          ev("2", "Staff meeting", at(-3), at(-2), "Work", "violet"),
          ev("3", "Dentist", at(0, -20), at(0, 40), "Family", "green", { location: "Main St Dental" }),
          ev("4", "School pickup", at(2), at(2, 30), "Coparent", "orange", { location: "Main St School" }),
          ev("5", "Exchange", at(4), at(4, 15), "Coparent", "orange"),
          ev("6", "Gym with Alex", at(1), at(2), "Life", "orange", { source: "life" }),
        ],
        google: { email: "sam.ember@gmail.com", problem: null },
      };
}
