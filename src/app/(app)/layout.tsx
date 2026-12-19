import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { EmberMark } from "@/components/ember-mark";
import { MainNav } from "@/components/main-nav";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const title = user.firstName ? `${user.firstName}'s 2027` : "Ember";

  return (
    <div className="mx-auto max-w-[1400px] px-4 sm:px-7 pt-4 pb-24 sm:pb-6 flex flex-col gap-4">
      <header className="flex items-center justify-between gap-3 min-h-10">
        <Link href="/settings" className="flex items-center gap-2.5" aria-label="Settings">
          <EmberMark size={32} />
          <span className="font-bold text-[15px]">{title}</span>
        </Link>
        <MainNav />
        <span className="hidden sm:inline text-xs text-sub num">v{process.env.NEXT_PUBLIC_APP_VERSION}</span>
      </header>
      {children}
    </div>
  );
}
