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
export function ThemePicker({ current }: { current: ThemeId }) {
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
            className={`flex flex-col items-start gap-2 p-3 rounded-2xl border text-left min-h-11 ${
              on ? "border-accent bg-accent-soft" : "border-line"
            }`}
          >
            <span
              aria-hidden="true"
              className="w-full h-8 rounded-lg border border-line"
              style={{ background: `linear-gradient(135deg, ${SWATCH[t.id][0]} 60%, ${SWATCH[t.id][1]})` }}
            />
            <span className="text-sm font-semibold">{t.label}</span>
            <span className="text-xs text-sub">{t.hint}</span>
          </button>
        );
      })}
    </div>
  );
}
