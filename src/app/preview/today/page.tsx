import { notFound } from "next/navigation";
import { todayHeader } from "@/lib/day";
import { TodayView } from "@/components/today/today-view";
import { AppShell } from "@/components/app-shell/app-shell";
import { parseTheme } from "@/lib/theme";
import { dayKey } from "@/lib/day";
import { emptyDay } from "@/lib/day-data/build";
import { sampleDay } from "@/components/today/sample";

/**
 * Development-only preview of the Today screen without signing in, used to check layouts.
 * Returns 404 in production.
 */
export default async function PreviewToday({ searchParams }: PageProps<"/preview/today">) {
  const { theme, empty } = await searchParams;
  if (process.env.NODE_ENV === "production" && process.env.EMBER_PREVIEW !== "1") notFound();
  const t = typeof theme === "string" ? parseTheme(theme) : undefined;
  return (
    <div data-theme={t} className="relative text-text">
      {t && <div aria-hidden="true" className="fixed inset-0 -z-10 bg-bg" />}
      <AppShell title="Sam's 2027" theme={t ?? "classic"} isAdmin day={empty ? emptyDay(dayKey()) : sampleDay(dayKey())} sample>
        <main>
          <TodayView {...todayHeader("Sam")} />
        </main>
      </AppShell>
    </div>
  );
}
