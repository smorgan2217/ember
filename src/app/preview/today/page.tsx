import { notFound } from "next/navigation";
import { todayHeader } from "@/lib/day";
import { TodayView } from "@/components/today/today-view";
import { MainNav } from "@/components/main-nav";
import { EmberMark } from "@/components/ember-mark";

/**
 * Development-only preview of the Today screen without signing in, used to check layouts.
 * Returns 404 in production.
 */
export default async function PreviewToday({ searchParams }: PageProps<"/preview/today">) {
  const { theme } = await searchParams;
  if (process.env.NODE_ENV === "production" && process.env.EMBER_PREVIEW !== "1") notFound();
  return (
    <div data-theme={typeof theme === "string" ? theme : undefined} className="relative mx-auto max-w-[1400px] px-4 sm:px-7 pt-4 pb-24 sm:pb-4 flex flex-col gap-3 text-text">
      {typeof theme === "string" && <div aria-hidden="true" className="fixed inset-0 -z-10 bg-bg" />}
      <header className="flex items-center justify-between gap-3 min-h-10">
        <span className="flex items-center gap-2.5">
          <EmberMark size={32} />
          <span className="font-bold text-[15px]">Sam&apos;s 2027</span>
        </span>
        <MainNav />
        <span className="hidden sm:inline text-xs text-sub num">preview</span>
      </header>
      <main>
        <TodayView {...todayHeader("Sam")} />
      </main>
    </div>
  );
}
