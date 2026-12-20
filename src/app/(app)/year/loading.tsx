import { dayKey } from "@/lib/day";
import { goalYear } from "@/lib/goals";

/** Shown the moment the year screen is opened, while it loads. */
export default function YearLoading() {
  const year = goalYear(dayKey());
  return (
    <main aria-busy="true" aria-label={`Loading ${year}`} className="flex flex-col gap-3">
      <h1 className="num text-[28px] font-bold leading-none">{year}</h1>
      <div className="card animate-pulse opacity-60 min-h-[60vh]" />
    </main>
  );
}
