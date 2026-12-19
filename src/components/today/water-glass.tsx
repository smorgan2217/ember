"use client";

import { useEffect, useRef } from "react";

/** Restarts a CSS animation class on an element (removing and re-adding it) whenever `key` changes. */
function useReplay(className: string, key: unknown, when = true) {
  const ref = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false; // no animation on first paint
      return;
    }
    const el = ref.current;
    if (!el || !when) return;
    el.classList.remove(className);
    void el.offsetWidth; // let the browser see the removal before re-adding
    el.classList.add(className);
  }, [className, key, when]);
  return ref;
}

/**
 * The water glass. Each change makes the glass give a small hop and the surface slosh in a wave
 * that settles flat. Once the glass is full it only hops; the water stays still.
 */
export function WaterGlass({ value, target, className = "" }: { value: number; target: number; className?: string }) {
  const full = value >= target;
  const glass = useReplay("water-hop", value);
  const wave = useReplay("water-slosh", value, !full);
  const pct = Math.min(1, value / target) * 100;

  return (
    <div ref={glass} className={`rounded-xl border-2 border-track relative overflow-hidden shrink-0 shadow-[0_0_26px_-6px_var(--water)] ${className}`}>
      <div
        className="absolute inset-x-0 bottom-0 transition-[height] duration-500 ease-[cubic-bezier(0.3,1.25,0.5,1)]"
        style={{ height: `${pct}%`, background: "linear-gradient(180deg, var(--water), var(--water-2))" }}
      >
        {/* The surface: a wide wave that drifts sideways while its height settles to flat. */}
        <div ref={wave} aria-hidden="true" className="water-wave absolute left-0 bottom-[calc(100%-1px)] w-[200%] h-[9px] origin-bottom" style={{ transform: "scaleY(0)" }}>
          <svg viewBox="0 0 200 9" preserveAspectRatio="none" className="w-full h-full block">
            <path d="M0 4.5 Q12.5 0 25 4.5 T50 4.5 T75 4.5 T100 4.5 T125 4.5 T150 4.5 T175 4.5 T200 4.5 V9 H0 Z" fill="var(--water)" />
          </svg>
        </div>
      </div>
    </div>
  );
}
