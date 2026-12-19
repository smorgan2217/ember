"use client";

import { useOptimistic, useTransition } from "react";
import type { MenuSide } from "@/lib/menu-side";
import { setMenuSide } from "./actions";

export const MENU_SIDE_EVENT = "ember:menu-side";

/** Left or right for the edge menu; applies at once and is remembered on this device. */
export function SidePicker({ current, compact }: { current: MenuSide; compact?: boolean }) {
  const [chosen, setChosen] = useOptimistic(current);
  const [, startTransition] = useTransition();
  const options: { id: MenuSide; label: string }[] = [
    { id: "left", label: "Left" },
    { id: "right", label: "Right" },
  ];
  return (
    <div role="radiogroup" aria-label="Menu side" className="grid grid-cols-2 gap-2">
      {options.map((o) => {
        const on = chosen === o.id;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() =>
              startTransition(async () => {
                setChosen(o.id);
                window.dispatchEvent(new CustomEvent(MENU_SIDE_EVENT, { detail: o.id }));
                await setMenuSide(o.id);
              })
            }
            className={`flex items-center gap-2.5 rounded-2xl border text-left min-h-11 ${compact ? "px-2.5 py-2" : "px-3 py-2.5"} ${on ? "border-accent bg-accent-soft" : "border-line"}`}
          >
            <span aria-hidden="true" className="relative w-6 h-9 rounded-md border border-line shrink-0">
              <span className={`absolute top-1/2 -translate-y-1/2 w-[3px] h-4 rounded-full bg-[#f0562c] ${o.id === "left" ? "left-0" : "right-0"}`} />
            </span>
            <span className={`font-semibold ${compact ? "text-xs" : "text-sm"}`}>{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}
