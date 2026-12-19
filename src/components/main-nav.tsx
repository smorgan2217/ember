"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// Week, 2027 and Notes arrive in later milestones; until then they show as coming soon.
const TABS = [
  { href: "/", label: "Today", ready: true },
  { href: "/week", label: "Week", ready: false },
  { href: "/year", label: "2027", ready: false },
  { href: "/settings", label: "Settings", ready: true },
];

export function MainNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Main"
      className="fixed sm:static bottom-0 inset-x-0 z-20 sm:z-auto flex justify-around sm:justify-start gap-1 p-1.5 sm:p-1 sm:rounded-xl border-t sm:border border-line bg-card backdrop-blur-xl pb-[calc(env(safe-area-inset-bottom)+6px)] sm:pb-1"
    >
      {TABS.map((tab) => {
        const active = tab.href === "/" ? pathname === "/" : pathname.startsWith(tab.href);
        if (!tab.ready) {
          return (
            <span
              key={tab.href}
              aria-disabled="true"
              title="Coming in a later milestone"
              className="min-w-16 min-h-11 sm:min-h-0 px-4 py-2 rounded-lg text-[13px] font-semibold text-sub/60 text-center"
            >
              {tab.label}
            </span>
          );
        }
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={`min-w-16 min-h-11 sm:min-h-0 px-4 py-2 rounded-lg text-[13px] font-semibold text-center ${
              active ? "bg-accent text-on-accent" : "text-sub"
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
