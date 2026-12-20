import { requireUser } from "@/lib/auth";
import { dayKey } from "@/lib/day";
import { goalYear } from "@/lib/goals";
import { YearView } from "@/components/year/year-view";

/** The 2027 screen (Sprint 3.3 starts it with the year's goals; more arrives in 3.4 and 3.5). */
export default async function YearPage() {
  await requireUser();
  const today = dayKey();
  return <YearView today={today} year={goalYear(today)} />;
}
