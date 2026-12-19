import { requireUser } from "@/lib/auth";
import { todayHeader } from "@/lib/day";
import { TodayView } from "@/components/today/today-view";

export default async function TodayPage() {
  const user = await requireUser();
  return (
    <main>
      <TodayView {...todayHeader(user.firstName)} />
    </main>
  );
}
