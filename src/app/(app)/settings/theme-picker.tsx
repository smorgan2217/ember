"use client";

import { useOptimistic, useTransition } from "react";
import { THEMES, type ThemeId } from "@/lib/theme";
import { setTheme } from "./actions";

const SWATCH: Record<ThemeId, [string, string]> = {
  classic: ["#0b0b0c", "#ff6a3d"],
  dark: ["#0a1120", "#ff7a4d"],
  light: ["#f4f2ef", "#c93f14"],
};

/** Three theme buttons; the choice applies at once and is remembered on this device. */
export function ThemePicker({ current, compact }: { current: ThemeId; compact?: boolean }) {
  const [chosen, setChosen] = useOptimistic(current);
  const [, startTransition] = useTransition();

  return (
    <div role="radiogroup" aria-label="Theme" className="grid grid-cols-3 gap-2">
      {THEMES.map((t) => {
        const on = chosen === t.id;
        return (
          <button
            key={t.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() =>
              startTransition(async () => {
                setChosen(t.id);
                document.documentElement.dataset.theme = t.id;
                await setTheme(t.id);
              })
            }
            className={`flex flex-col items-start rounded-2xl border text-left min-h-11 ${compact ? "gap-1.5 p-2" : "gap-2 p-3"} ${
              on ? "border-accent bg-accent-soft" : "border-line"
            }`}
          >
            <span
              aria-hidden="true"
              className={`w-full rounded-lg border border-line ${compact ? "h-6" : "h-8"}`}
              style={{ background: `linear-gradient(135deg, ${SWATCH[t.id][0]} 60%, ${SWATCH[t.id][1]})` }}
            />
            <span className={`font-semibold ${compact ? "text-xs" : "text-sm"}`}>{compact ? t.label.replace("Classic Dark", "Classic") : t.label}</span>
            {!compact && <span className="text-xs text-sub">{t.hint}</span>}
          </button>
        );
      })}
    </div>
  );
}
