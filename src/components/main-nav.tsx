"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type Tab = { href: string; label: string; ready: boolean; where: "both" | "desktop" | "phone" };

// The phone's bottom bar: Today, Week, Claude, 2027 (from the spec). Desktop and tablet use the edge menu.
const TABS: Tab[] = [
  { href: "/", label: "Today", ready: true, where: "both" },
  { href: "/week", label: "Week", ready: true, where: "both" },
  { href: "/claude", label: "Claude", ready: false, where: "phone" },
  { href: "/year", label: "2027", ready: false, where: "both" },
];

export function MainNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Main"
      className="sm:hidden fixed bottom-0 inset-x-0 z-20 flex justify-around gap-1 px-2 pt-1.5 border-t border-line bg-card backdrop-blur-xl pb-[calc(env(safe-area-inset-bottom)+6px)]"
    >
      {TABS.map((tab) => {
        const show = "inline-flex";
        const base = `${show} min-w-16 min-h-11 px-4 py-2 rounded-lg text-[13px] font-semibold items-center justify-center`;
        if (!tab.ready) {
          return (
            <span key={tab.href} aria-disabled="true" title="Coming in a later milestone" className={`${base} text-sub opacity-50`}>
              {tab.label}
            </span>
          );
        }
        const active = tab.href === "/" ? pathname === "/" || pathname === "/preview/today" : pathname.startsWith(tab.href) || pathname === `/preview${tab.href}`;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={`${base} ${active ? "bg-[#f0562c] text-[#1a0b06]" : "text-sub"}`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
