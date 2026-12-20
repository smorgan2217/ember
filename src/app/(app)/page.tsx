import { requireUser } from "@/lib/auth";
import { dayKey, todayHeader } from "@/lib/day";
import { createClient } from "@/lib/supabase/server";
import { loadEvents } from "@/lib/calendar/sync";
import { TodayView } from "@/components/today/today-view";
import { addDays } from "@/lib/day-data/build";

export default async function TodayPage() {
  const user = await requireUser();
  const today = dayKey();
  // What Ember last stored; the screen then reads any feeds that are due.
  const agenda = await loadEvents(await createClient(), today, addDays(today, 6)); // the week ahead too, for "kids with you"
  return (
    <main>
      <TodayView {...todayHeader(user.firstName)} agenda={agenda} />
    </main>
  );
}
