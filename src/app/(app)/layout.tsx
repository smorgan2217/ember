import { cookies } from "next/headers";
import { requireUser } from "@/lib/auth";
import { parseTheme, THEME_COOKIE } from "@/lib/theme";
import { MENU_SIDE_COOKIE, parseMenuSide } from "@/lib/menu-side";
import { createClient } from "@/lib/supabase/server";
import { dayKey } from "@/lib/day";
import { closePastDays, loadDay } from "@/lib/day-data/load";
import { emptyDay } from "@/lib/day-data/build";
import { AppShell } from "@/components/app-shell/app-shell";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const jar = await cookies();
  const theme = parseTheme(jar.get(THEME_COOKIE)?.value);
  const side = parseMenuSide(jar.get(MENU_SIDE_COOKIE)?.value);
  const title = user.firstName ? `${user.firstName}'s 2027` : "Ember";
  const today = dayKey();
  // If today's data can't load (a database hiccup, or a migration not yet applied), the frame,
  // Settings and sign-out still work; Today shows a note instead of the logging cards.
  // The day rollover: close any days since the last visit (summaries for streaks), then load today.
  // A failure here only delays streaks; it never blocks the app.
  await closePastDays(user.id, today).catch((e) => console.error("Day rollover failed", e));
  const day = await loadDay(await createClient(), today).catch(() => emptyDay(today, true));

  return (
    <AppShell title={title} theme={theme} side={side} isAdmin={user.isAdmin} day={day} userId={user.id}>
      {children}
    </AppShell>
  );
}
