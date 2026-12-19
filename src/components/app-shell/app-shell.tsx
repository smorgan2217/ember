import Link from "next/link";
import type { ReactNode } from "react";
import { EdgeMenu } from "@/components/edge-menu/edge-menu";
import { EmberMark } from "@/components/ember-mark";
import { Icon } from "@/components/icons";
import { MainNav } from "@/components/main-nav";
import { DayProvider } from "@/components/today/day-state";
import { SaveError } from "@/components/today/live-cards";
import type { DayData } from "@/lib/day-data/types";
import type { ThemeId } from "@/lib/theme";

/**
 * The signed-in frame. Desktop and tablet: no header, just the edge menu on the right.
 * Phone: a slim header with a settings gear, and the bottom tab bar.
 */
export function AppShell({
  title,
  theme,
  isAdmin,
  day,
  userId,
  sample,
  children,
}: {
  title: string;
  theme: ThemeId;
  isAdmin: boolean;
  day: DayData;
  userId?: string;
  sample?: boolean;
  children: ReactNode;
}) {
  return (
    <DayProvider initial={day} userId={userId} sample={sample}>
      <div className="mx-auto max-w-[1400px] sm:max-w-none px-4 pt-[max(16px,calc(env(safe-area-inset-top)+14px))] pb-24 sm:pt-[max(20px,env(safe-area-inset-top))] sm:pb-[max(20px,env(safe-area-inset-bottom))] sm:pl-6 sm:pr-[30px] flex flex-col gap-3">
        <header className="sm:hidden flex items-center justify-between gap-3 min-h-10">
          <span className="flex items-center gap-2.5">
            <EmberMark size={30} />
            <span className="font-bold text-[15px]">{title}</span>
          </span>
          <Link href="/settings" aria-label="Settings" className="w-11 h-11 rounded-full border border-line bg-card flex items-center justify-center">
            <Icon name="gear" />
          </Link>
        </header>
        {children}
      </div>
      <MainNav />
      <SaveError />
      <EdgeMenu theme={theme} isAdmin={isAdmin} version={process.env.NEXT_PUBLIC_APP_VERSION ?? ""} />
    </DayProvider>
  );
}
