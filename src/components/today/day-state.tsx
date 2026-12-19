"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { dayProgress } from "@/lib/day-data/build";
import type { DayData, TimeOfDay } from "@/lib/day-data/types";
import { addSupplement, changeWater, getToday, setSupplement, setTopDone, setTopText, setWaterGoal } from "@/app/(app)/day-actions";

/**
 * Today's logged state, shared by the Today cards and the edge menu.
 * Taps show at once; the server saves them in order and the screen then settles on what was
 * saved. When the window comes back into view, it reloads, so taps from another device appear.
 * In sample mode (the layout preview) nothing is saved.
 */

type Result = Awaited<ReturnType<typeof getToday>>;

type DayState = {
  sample: boolean;
  data: DayData;
  error: string | null;
  clearError: () => void;
  addWater: () => void;
  subWater: () => void;
  toggleSupp: (habitId: string) => void;
  toggleTop: (position: 1 | 2 | 3) => void;
  setTop: (position: 1 | 2 | 3, text: string) => void;
  setupWater: (target: number) => Promise<boolean>;
  addSupp: (name: string, time: TimeOfDay) => Promise<boolean>;
  mood: number | null; // check-in stays sample until Sprint 1.4
  setMood: (m: number) => void;
  done: number;
  total: number;
};

const Ctx = createContext<DayState | null>(null);
const OFFLINE = "That didn't save. Check your connection and try again.";

export function DayProvider({ initial, sample = false, children }: { initial: DayData; sample?: boolean; children: ReactNode }) {
  const [data, setData] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [mood, setMood] = useState<number | null>(3);
  const router = useRouter();
  const pending = useRef(0);
  const chain = useRef<Promise<void>>(Promise.resolve());
  const confirmed = useRef(initial); // the last day the server sent back
  const failed = useRef(false); // a save failed since the queue was last empty
  const shownDay = useRef(initial.day);

  /** Takes a day from the server. A new calendar day also refreshes the header. */
  const accept = useCallback(
    (d: DayData) => {
      setData(d);
      if (d.day !== shownDay.current) {
        shownDay.current = d.day;
        router.refresh();
      }
    },
    [router],
  );

  const settle = useCallback(
    async (r: Result | null) => {
      if (r?.day) confirmed.current = r.day;
      if (!r || !r.ok) {
        failed.current = true;
        setError(r ? r.error : OFFLINE);
      }
      if (pending.current > 0) return;
      // The queue is empty: show what the server has. After a failure with no day sent back,
      // ask for it, and if that fails too, go back to the last confirmed day.
      if (failed.current && !r?.day) {
        try {
          const fresh = await getToday();
          if (fresh.day) confirmed.current = fresh.day;
        } catch {
          /* still offline */
        }
      }
      failed.current = false;
      if (pending.current === 0) accept(confirmed.current);
    },
    [accept],
  );

  /** Shows a change at once, then saves it after any earlier taps. */
  const run = useCallback(
    (optimistic: (d: DayData) => DayData, save: () => Promise<Result>) => {
      setError(null);
      setData(optimistic);
      if (sample) return;
      pending.current++;
      chain.current = chain.current.then(async () => {
        let r: Result | null = null;
        try {
          r = await save();
        } catch {
          r = null;
        }
        pending.current--;
        await settle(r);
      });
    },
    [sample, settle],
  );

  // When the server sends a newer day (after a Settings change, or a new day), take it,
  // unless taps are still being saved.
  const initialKey = JSON.stringify(initial);
  const lastInitial = useRef(initialKey);
  useEffect(() => {
    if (initialKey === lastInitial.current) return;
    lastInitial.current = initialKey;
    confirmed.current = initial;
    shownDay.current = initial.day;
    if (pending.current === 0) setData(initial);
  }, [initialKey, initial]);

  // Pick up changes made on another device when this window comes back.
  useEffect(() => {
    if (sample) return;
    const refresh = async () => {
      if (document.visibilityState !== "visible" || pending.current > 0) return;
      try {
        const r = await getToday();
        if (r.ok && pending.current === 0) {
          confirmed.current = r.day;
          accept(r.day);
        }
      } catch {
        /* offline: keep what is shown */
      }
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [sample, accept]);

  const { done, total } = dayProgress(data);

  const value: DayState = {
    sample,
    data,
    error,
    clearError: () => setError(null),
    addWater: () =>
      data.water &&
      run(
        (d) => (d.water ? { ...d, water: { ...d.water, count: d.water.count + 1 } } : d),
        () => changeWater(1),
      ),
    subWater: () =>
      data.water &&
      data.water.count > 0 &&
      run(
        (d) => (d.water ? { ...d, water: { ...d.water, count: Math.max(0, d.water.count - 1) } } : d),
        () => changeWater(-1),
      ),
    toggleSupp: (habitId) => {
      const s = data.supplements.find((x) => x.habitId === habitId);
      if (!s) return;
      run(
        (d) => ({ ...d, supplements: d.supplements.map((x) => (x.habitId === habitId ? { ...x, taken: !s.taken } : x)) }),
        () => setSupplement(habitId, !s.taken),
      );
    },
    toggleTop: (position) => {
      const t = data.top3.find((x) => x.position === position);
      if (!t || !t.text.trim()) return;
      run(
        (d) => ({ ...d, top3: d.top3.map((x) => (x.position === position ? { ...x, done: !t.done } : x)) }),
        () => setTopDone(position, !t.done),
      );
    },
    setTop: (position, text) => {
      const t = data.top3.find((x) => x.position === position);
      if (!t || t.text === text.trim()) return;
      run(
        (d) => ({ ...d, top3: d.top3.map((x) => (x.position === position ? { ...x, text: text.trim(), done: text.trim() ? x.done : false } : x)) }),
        () => (text.trim() ? setTopText(position, text) : setTopText(position, "").then(() => setTopDone(position, false))),
      );
    },
    setupWater: async (target) => {
      if (sample) {
        setData((d) => ({ ...d, water: { habitId: "sample-water", name: "Water", target, count: d.water?.count ?? 0 } }));
        return true;
      }
      const r = await setWaterGoal(target).catch(() => null);
      await settle(r);
      return Boolean(r?.ok);
    },
    addSupp: async (name, time) => {
      if (sample) {
        setData((d) => ({ ...d, supplements: [...d.supplements, { habitId: `sample-${name}`, name, timeOfDay: time, taken: false }] }));
        return true;
      }
      const r = await addSupplement(name, time).catch(() => null);
      await settle(r);
      return Boolean(r?.ok);
    },
    mood,
    setMood,
    done,
    total,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useDay(): DayState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useDay needs DayProvider");
  return v;
}
