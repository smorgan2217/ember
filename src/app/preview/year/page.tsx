import { notFound } from "next/navigation";
import { AppShell } from "@/components/app-shell/app-shell";
import { YearView } from "@/components/year/year-view";
import { parseTheme } from "@/lib/theme";
import { dayKey } from "@/lib/day";
import { sampleDay, sampleHistory, sampleYear } from "@/components/today/sample";
import { goalYear } from "@/lib/goals";

/** Development-only preview of the 2027 screen with sample goals. `?theme=`. Nothing saves. Returns 404 in production. */
export default async function PreviewYear({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (process.env.NODE_ENV === "production" && process.env.EMBER_PREVIEW !== "1") notFound();
  const { theme } = await searchParams;
  const t = typeof theme === "string" ? parseTheme(theme) : undefined;
  const today = dayKey();
  return (
    <div data-theme={t} className="relative text-text">
      {t && <div aria-hidden="true" className="fixed inset-0 -z-10 bg-bg" />}
      <AppShell title="Sam's 2027" theme={t ?? "classic"} isAdmin day={sampleDay(today)} sample>
        <YearView today={today} year={goalYear(today)} history={sampleHistory(today)} yearData={sampleYear(today)} />
      </AppShell>
    </div>
  );
}
