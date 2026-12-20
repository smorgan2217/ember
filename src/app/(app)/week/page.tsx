import { cookies } from "next/headers";
import { requireUser } from "@/lib/auth";
import { dayKey } from "@/lib/day";
import { createClient } from "@/lib/supabase/server";
import { addDays, weekOf } from "@/lib/day-data/build";
import { loadWeekGoals, loadWeekGrid, loadWeekReview } from "@/lib/day-data/load";
import { loadEvents } from "@/lib/calendar/sync";
import { WEEK_LAYOUT_COOKIE, WeekView } from "@/components/week/week-view";

/** The Week view: Monday to Sunday (this week, or another with ?w=YYYY-MM-DD). */
export default async function WeekPage({ searchParams }: PageProps<"/week">) {
  await requireUser();
  const today = dayKey();
  const w = (await searchParams).w;
  const ok = typeof w === "string" && /^\d{4}-\d{2}-\d{2}$/.test(w) && !Number.isNaN(Date.parse(w)) && w >= addDays(today, -5 * 366) && w <= addDays(today, 5 * 366);
  const asked = ok ? w : today; // five years either side
  const monday = weekOf(asked).monday;
  const thisWeek = monday === weekOf(today).monday;
  const supabase = await createClient();
  const [agenda, grid, goals, review] = await Promise.all([
    loadEvents(supabase, monday, addDays(monday, 6), "week"),
    thisWeek ? Promise.resolve(null) : loadWeekGrid(supabase, monday, today).catch(() => []), // this week comes live from the day
    thisWeek ? Promise.resolve(null) : loadWeekGoals(supabase, monday, today),
    thisWeek ? Promise.resolve(null) : loadWeekReview(supabase, monday),
  ]);
  const layout = (await cookies()).get(WEEK_LAYOUT_COOKIE)?.value === "lanes" ? "lanes" : "grid";
  return <WeekView key={monday} monday={monday} today={today} initial={agenda} grid={grid} goals={goals} review={review} layout={layout} />;
}
