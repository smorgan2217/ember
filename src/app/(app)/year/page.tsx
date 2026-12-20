import { requireUser } from "@/lib/auth";
import { dayKey } from "@/lib/day";
import { goalYear } from "@/lib/goals";
import { createClient } from "@/lib/supabase/server";
import { loadExperimentHistory } from "@/lib/day-data/load";
import { YearView } from "@/components/year/year-view";

/** The 2027 screen: year goals, the idea bank and past experiments (the rest arrives in 3.5). */
export default async function YearPage() {
  await requireUser();
  const today = dayKey();
  let history: Awaited<ReturnType<typeof loadExperimentHistory>> = [];
  try {
    history = await loadExperimentHistory(await createClient());
  } catch {
    // The rest of the screen still shows; the history comes back on the next load.
  }
  return <YearView today={today} year={goalYear(today)} history={history} />;
}
