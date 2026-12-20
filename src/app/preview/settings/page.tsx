import { notFound } from "next/navigation";
import { HabitSettings } from "@/app/(app)/settings/habits";
import { CalendarSettings } from "@/app/(app)/settings/calendars";
import { GoogleRow } from "@/app/(app)/settings/google";
import { SampleTag } from "@/components/today/parts";

/** Development-only preview of the Habits settings with sample data. Nothing saves here. */
export default function PreviewSettings() {
  if (process.env.NODE_ENV === "production" && process.env.EMBER_PREVIEW !== "1") notFound();
  return (
    <main className="mx-auto w-full max-w-2xl p-6 flex flex-col gap-4 text-text">
      <section className="card p-5 flex flex-col gap-4">
        <h2 className="label text-sub flex items-center gap-2">
          Habits <SampleTag />
        </h2>
        <HabitSettings
          preview
          data={{
            water: { habitId: "w", name: "Water", history: [{ target: 10, from: "2027-03-01" }, { target: 8, from: "2027-01-01" }] },
            supplements: [
              { habitId: "a", name: "Vitamin D", timeOfDay: "morning" },
              { habitId: "b", name: "Omega-3", timeOfDay: "morning" },
              { habitId: "c", name: "Magnesium", timeOfDay: "evening" },
            ],
            gratitudeTarget: 3,
            streaks: ["water", "checkin", "gratitude"],
            ready: true,
            own: [
              { habitId: "r", name: "Read", kind: "count", direction: "at_least", target: 10, unit: "pages", area: "mind", days: 127, timeOfDay: "evening" },
              { habitId: "p", name: "Phone down by 9", kind: "yesno", direction: "at_least", target: 1, unit: "", area: "mind", days: 127, timeOfDay: "evening" },
            ],
            mealsLimit: 4,
            mealPrepDays: 64,
            goalsOnToday: true,
          }}
        />
      </section>
      <section className="card p-5 flex flex-col gap-4">
        <h2 className="label text-sub flex items-center gap-2">
          Calendars <SampleTag />
        </h2>
        <GoogleRow preview info={null} />
        <GoogleRow preview info={{ email: "sam.ember@gmail.com", lastSyncedAt: new Date().toISOString(), failCount: 0, lastError: null }} result="connected" />
        <CalendarSettings
          preview
          feeds={[
            { id: "s1", name: "School", linkHint: "calendar.example.org/…/school.ics", color: "blue", showsOn: "today", kidsDays: false, kidsMatch: null, paused: false, failCount: 0, lastError: null, lastFetchedAt: null },
            { id: "s2", name: "Coparent", linkHint: "coparentsidekick.com/…/feed.ics", color: "orange", showsOn: "today", kidsDays: true, kidsMatch: "with Sam", paused: false, failCount: 3, lastError: "The calendar didn't answer. Check the link, or try again later.", lastFetchedAt: null },
            { id: "s3", name: "US holidays", linkHint: "calendar.google.com/…/basic.ics", color: "green", showsOn: "week", kidsDays: false, kidsMatch: null, paused: true, failCount: 0, lastError: null, lastFetchedAt: null },
          ]}
        />
      </section>
    </main>
  );
}
