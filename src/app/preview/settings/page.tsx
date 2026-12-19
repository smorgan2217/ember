import { notFound } from "next/navigation";
import { HabitSettings } from "@/app/(app)/settings/habits";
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
          }}
        />
      </section>
    </main>
  );
}
