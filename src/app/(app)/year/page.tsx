import { requireUser } from "@/lib/auth";
import { dayKey } from "@/lib/day";
import { goalYear } from "@/lib/goals";
import { createClient } from "@/lib/supabase/server";
import { loadExperimentHistory, loadYear } from "@/lib/day-data/load";
import { YearView } from "@/components/year/year-view";

/** The 2027 screen: year goals and reviews, habits through the year, the idea bank and past experiments. */
export default async function YearPage() {
  await requireUser();
  const today = dayKey();
  const year = goalYear(today);
  const supabase = await createClient();
  // Each part can fail on its own; the rest of the screen still shows and it comes back on the next load.
  const [history, yearData] = await Promise.all([loadExperimentHistory(supabase).catch(() => []), loadYear(supabase, today, year).catch(() => null)]);
  return <YearView today={today} year={year} history={history} yearData={yearData} />;
}
