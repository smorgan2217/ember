"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type Tab = { href: string; label: string; ready: boolean; where: "both" | "desktop" | "phone" };

// From the spec: desktop shows Today, Week, 2027, Notes; the phone bar shows Today, Week, Claude, 2027.
// Settings opens from the Ember mark and name at the top left.
const TABS: Tab[] = [
  { href: "/", label: "Today", ready: true, where: "both" },
  { href: "/week", label: "Week", ready: false, where: "both" },
  { href: "/claude", label: "Claude", ready: false, where: "phone" },
  { href: "/year", label: "2027", ready: false, where: "both" },
  { href: "/notes", label: "Notes", ready: false, where: "desktop" },
];

export function MainNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Main"
      className="fixed sm:static bottom-0 inset-x-0 z-20 flex justify-around sm:justify-start gap-1 px-2 pt-1.5 sm:p-1 sm:rounded-xl border-t sm:border border-line bg-card backdrop-blur-xl pb-[calc(env(safe-area-inset-bottom)+6px)] sm:pb-1"
    >
      {TABS.map((tab) => {
        const show = tab.where === "both" ? "inline-flex" : tab.where === "desktop" ? "hidden sm:inline-flex" : "inline-flex sm:hidden";
        const base = `${show} min-w-16 min-h-11 sm:min-h-0 px-4 py-2 rounded-lg text-[13px] font-semibold items-center justify-center`;
        if (!tab.ready) {
          return (
            <span key={tab.href} aria-disabled="true" title="Coming in a later milestone" className={`${base} text-sub opacity-50`}>
              {tab.label}
            </span>
          );
        }
        const active = tab.href === "/" ? pathname === "/" || pathname.startsWith("/preview") : pathname.startsWith(tab.href);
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
