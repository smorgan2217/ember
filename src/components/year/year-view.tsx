"use client";

import { useDay } from "@/components/today/day-state";
import { SampleTag } from "@/components/today/parts";
import { GoalList, habitOptions } from "@/components/goals/goals";

/**
 * The 2027 screen, Seth's pick A (one dashboard). Sprint 3.3 makes the year's goals real; the
 * habit heat maps and records (3.5) and the idea bank and experiments (3.4) show as labelled
 * samples where they will go.
 */
export function YearView({ today, year }: { today: string; year: number }) {
  const { data, save } = useDay();
  const goals = (data.goals ?? []).filter((g) => g.period === "year");
  const before = today < `${year}-01-01`;
  return (
    <main className="flex flex-col gap-3 pb-6">
      <header className="flex items-baseline gap-3 flex-wrap">
        <h1 className="num text-[28px] sm:text-[32px] font-bold leading-none">
          {year} <span className="text-accent text-xl">{before ? "ahead" : "so far"}</span>
        </h1>
        <span className="text-sm text-sub">{before ? `Set the year's goals now; they start on January 1.` : "Goals, habits, experiments and reviews on one screen."}</span>
      </header>
      <div className="grid gap-3 min-[1100px]:grid-cols-[340px_1fr_300px] items-start">
        <section className="card p-4 flex flex-col gap-3" aria-label={`${year} goals`}>
          <h2 className="label text-accent">{year} goals</h2>
          <GoalList goals={goals} habits={habitOptions(data)} save={save} today={today} period="year" empty={`What do you want from ${year}? Add a goal and the reason you want it.`} />
        </section>
        <section className="card p-4 flex flex-col gap-3 opacity-90" aria-label="Habits through the year">
          <h2 className="label text-sub flex items-center gap-2">
            Habits through the year <SampleTag />
          </h2>
          <HeatSample />
          <p className="text-xs text-sub">A year of days for each habit, streak records and saved weekly reviews arrive in Sprint 3.5.</p>
        </section>
        <section className="card p-4 flex flex-col gap-2 opacity-90" aria-label="Idea bank and experiments">
          <h2 className="label text-sub flex items-center gap-2">
            Idea bank <SampleTag />
          </h2>
          {["Swim twice a week", "Pickup basketball", "Kettlebell at home"].map((x) => (
            <div key={x} className="text-sm flex items-center gap-2 min-h-8">
              <span className="w-1.5 h-1.5 rounded-full bg-accent" />
              {x}
            </div>
          ))}
          <h2 className="label text-sub pt-2 border-t border-line">Experiments</h2>
          <p className="text-xs text-sub">Workout experiments and their history arrive in Sprint 3.4.</p>
        </section>
      </div>
    </main>
  );
}

/** A faint sample of the year heat map (no real data). */
function HeatSample() {
  return (
    <div className="flex gap-[3px] overflow-hidden" aria-hidden="true">
      {Array.from({ length: 52 }, (_, w) => (
        <span key={w} className="flex flex-col gap-[3px]">
          {Array.from({ length: 7 }, (_, d) => {
            const v = (w * 7 + d) % 5;
            return <span key={d} className="block w-2 h-2 rounded-[2px]" style={{ background: w < 26 && v ? "var(--water)" : "var(--track)", opacity: w < 26 ? 0.25 + v * 0.18 : 0.4 }} />;
          })}
        </span>
      ))}
    </div>
  );
}
