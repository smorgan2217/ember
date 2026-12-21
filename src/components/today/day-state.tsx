"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { dayProgress, rollDay } from "@/lib/day-data/build";
import type { DayData, DayPart, Meal, MealState, TimeOfDay } from "@/lib/day-data/types";
import { applyTap, cleanText, isValidTap, keepWaiting, MAX_AGE_MS, MAX_REFUSALS, newTapId, outboxKey, type Tap, type TapBody } from "@/lib/day-data/taps";
import { dayKey, msUntilNextDay } from "@/lib/day";
import { addSupplement, getToday, sendTap, setWaterGoal } from "@/app/(app)/day-actions";

/**
 * Today's logged state, shared by the Today cards and the edge menu.
 *
 * Every tap shows at once and goes into an outbox kept in this browser's storage. The outbox is
 * sent to the server one tap at a time, in order. If the connection drops, the taps wait on the
 * device and are sent when it's back (on reconnecting, on returning to the window, every
 * 20 seconds, or on the next open). Each tap carries its own ID, so a tap that is sent twice is
 * only counted once. When the outbox is empty, the screen settles on what the server has.
 * Lost connections never count against a tap; a tap the server keeps refusing is let go after a
 * few tries, and one still waiting after 48 hours is let go (its day is long over).
 * If midnight passes with no connection, the device starts the new day itself, so new taps go to
 * the new day; taps from the day before still count toward that day when they get through.
 * In sample mode (the layout preview) nothing is saved.
 */

type Result = Awaited<ReturnType<typeof getToday>> & { stale?: boolean; retry?: boolean; later?: boolean };

type DayState = {
  sample: boolean;
  /** The signed-in person (none in the preview). */
  userId?: string;
  data: DayData;
  error: string | null;
  clearError: () => void;
  /** Taps waiting on this device for a connection. */
  unsent: number;
  /** Sends any waiting taps and fetches the day again (pull to refresh). */
  resync: () => Promise<void>;
  addWater: () => void;
  subWater: () => void;
  toggleSupp: (habitId: string) => void;
  toggleTop: (position: 1 | 2 | 3) => void;
  setTop: (position: 1 | 2 | 3, text: string) => void;
  setupWater: (target: number) => Promise<boolean>;
  addSupp: (name: string, time: TimeOfDay) => Promise<boolean>;
  checkin: (part: DayPart, mood: number, note: string) => void;
  addGrat: (text: string) => void;
  editGrat: (position: number, text: string) => void;
  moveTop: (from: 1 | 2 | 3, to: 1 | 2 | 3) => void;
  carry: (text: string) => void;
  /** One more (or one fewer) for a counted habit of your own. */
  bumpHabit: (habitId: string, delta: 1 | -1) => void;
  /** Ticks or unticks a yes/no habit (including meal prep). */
  toggleHabit: (habitId: string) => void;
  /** Sets a meal to home, out or skipped; the same choice again clears it. */
  setMeal: (meal: Meal, state: MealState) => void;
  /** Rates today's workout session 1 to 10 with an optional note, or clears it (null). */
  rateSession: (experimentId: string, enjoyment: number | null, note: string) => void;
  /** Marks a person reached today, or takes it back. */
  toggleReach: (personId: string) => void;
  /** Saves straight to the server (goals, settings) and settles on the day it returns. */
  save: (fn: () => Promise<{ ok: boolean; error?: string; day?: DayData }>) => Promise<boolean>;
  done: number;
  total: number;
};

const Ctx = createContext<DayState | null>(null);
const OFFLINE = "That didn't save. Check your connection and try again.";

/**
 * The outbox lives in the browser's storage, shared by every tab, so two tabs never overwrite
 * each other's waiting taps. Only one tab sends at a time (a browser lock), and each change
 * reads, changes and writes the stored list. Without storage (private mode), it lives in memory.
 */
function useOutbox(key: string | null) {
  const mem = useRef<Tap[]>([]);
  const read = useCallback((): Tap[] => {
    if (!key) return mem.current;
    try {
      const v = JSON.parse(localStorage.getItem(key) ?? "[]");
      return Array.isArray(v) ? v.filter(isValidTap) : [];
    } catch {
      return mem.current;
    }
  }, [key]);
  const write = useCallback(
    (list: Tap[]) => {
      mem.current = list;
      if (!key) return;
      try {
        if (list.length) localStorage.setItem(key, JSON.stringify(list));
        else localStorage.removeItem(key);
      } catch {
        /* storage full or blocked: the in-memory list still sends while this page is open */
      }
    },
    [key],
  );
  // One stable object, so effects that use the outbox run once, not on every render.
  return useMemo(() => ({ read, write }), [read, write]);
}

/** Runs `fn` while holding the outbox lock, or skips if another tab is sending. */
async function withLock(name: string, fn: () => Promise<void>) {
  const locks = typeof navigator !== "undefined" ? (navigator as Navigator & { locks?: LockManager }).locks : undefined;
  if (!locks) return fn();
  await locks.request(name, { ifAvailable: true }, async (lock) => {
    if (lock) await fn();
  });
}

export function DayProvider({ initial, userId, sample = false, children }: { initial: DayData; userId?: string; sample?: boolean; children: ReactNode }) {
  const [data, setData] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [unsent, setUnsent] = useState(0);
  const [waiting, setWaiting] = useState(false); // a send failed; taps are waiting for a connection
  const router = useRouter();
  const sending = useRef(false);
  const shownDay = useRef(initial.day);
  const refreshRef = useRef<(() => Promise<void>) | null>(null);
  const rolledLocally = useRef(false); // the device started the day; the server hasn't confirmed it yet
  const unreachable = useRef(false); // the last attempt to reach the server failed
  const key = !sample && userId ? outboxKey(userId) : null;
  const box = useOutbox(key);

  /** Takes a day from the server. A new calendar day also refreshes the header. */
  const accept = useCallback(
    (d: DayData) => {
      // The server's day always wins, even if the device started a later one (a fast device clock).
      unreachable.current = false;
      setData(d);
      if (d.day !== shownDay.current || rolledLocally.current) {
        shownDay.current = d.day;
        rolledLocally.current = false;
        router.refresh();
      }
    },
    [router],
  );

  /** Midnight passed with no connection: start the new day on the device. Only when the server can't be reached. */
  const rollLocal = useCallback(() => {
    const next = dayKey();
    if (sample || next <= shownDay.current) return;
    if (!unreachable.current && (typeof navigator === "undefined" || navigator.onLine)) return;
    shownDay.current = next;
    rolledLocally.current = true;
    setData((d) => rollDay(d, next));
  }, [sample]);

  /** Sends waiting taps in order, stopping at the first one that can't get through. */
  const flush = useCallback(async () => {
    if (sample || sending.current) return;
    sending.current = true;
    let latest: DayData | undefined;
    try {
      await withLock(key ?? "ember-outbox", async () => {
        for (;;) {
          const list = box.read();
          setUnsent(list.length);
          const tap = list[0];
          if (!tap) break;
          if (tap.at && Date.now() - tap.at > MAX_AGE_MS) {
            box.write(list.slice(1));
            continue;
          }
          let r: Result | null = null;
          try {
            r = (await sendTap(tap)) as Result;
          } catch {
            r = null; // no connection: keep it, and don't count it against the tap
          }
          if (!r) {
            unreachable.current = true;
            setWaiting(true);
            break;
          }
          unreachable.current = false;
          if (r.day) latest = r.day;
          if (r.later) {
            setWaiting(true); // the server's clock hasn't reached this tap's day yet: not a refusal
            break;
          }
          if (r.retry) {
            const tries = (tap.tries ?? 0) + 1;
            if (tries < MAX_REFUSALS) {
              box.write(box.read().map((t) => (t.id === tap.id ? { ...t, tries } : t)));
              setWaiting(true);
              break; // try again later
            }
          }
          box.write(box.read().filter((t) => t.id !== tap.id));
          if (!r.ok) setError(r.error);
        }
      });
    } finally {
      sending.current = false;
    }
    const left = box.read().length;
    setUnsent(left);
    if (!left) {
      setWaiting(false);
      if (latest) accept(latest);
    }
  }, [sample, key, box, accept]);

  /** Shows a tap at once and puts it in the outbox. */
  const tap = useCallback(
    (t: TapBody) => {
      setError(null);
      if (!sample && dayKey() > shownDay.current) {
        rollLocal(); // midnight passed and the server can't be reached: start the new day here
        if (dayKey() > shownDay.current) void refreshRef.current?.(); // online: fetch the new day
      }
      setData((d) => applyTap(d, t));
      if (sample) return;
      box.write([...box.read(), { ...t, id: newTapId(), day: shownDay.current, at: Date.now() } as Tap]);
      setUnsent(box.read().length);
      void flush();
    },
    [sample, box, flush, rollLocal],
  );

  // Taps left on this device from before (a reload, or the app closed while offline) are sent
  // first. Today's are shown on screen; earlier days' are sent to count toward their own day.
  const restored = useRef<string | null>(null);
  useEffect(() => {
    if (!key || restored.current === key) return; // once per person per page load
    const timer = setTimeout(() => {
      restored.current = key;
      let stored: unknown[] = [];
      try {
        stored = JSON.parse(localStorage.getItem(key) ?? "[]");
      } catch {
        stored = [];
      }
      if (!Array.isArray(stored) || !stored.length) return;
      const { keep, dropped } = keepWaiting(stored, shownDay.current, Date.now());
      box.write(keep);
      if (dropped) setError(dropped === 1 ? "A tap saved on this device couldn't be added." : `${dropped} taps saved on this device couldn't be added.`);
      if (keep.length) {
        setData((d) => keep.filter((t) => t.day === d.day).reduce(applyTap, d));
        setUnsent(keep.length);
        void flush();
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [key, box, flush]);

  // Another tab changed the outbox: keep the count in step.
  useEffect(() => {
    if (!key) return;
    const onStorage = (e: StorageEvent) => e.key === key && setUnsent(box.read().length);
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [key, box]);

  // When the server sends a newer day (after a Settings change, or a new day), take it,
  // with any waiting taps still shown on top.
  const initialKey = JSON.stringify(initial);
  const lastInitial = useRef(initialKey);
  useEffect(() => {
    if (initialKey === lastInitial.current) return;
    lastInitial.current = initialKey;
    shownDay.current = initial.day;
    rolledLocally.current = false;
    setData(box.read().filter((t) => t.day === initial.day).reduce(applyTap, initial));
  }, [initialKey, initial, box]);

  /** Reloads the day from the server, after sending anything waiting. */
  const refresh = useCallback(async () => {
    if (sample) return;
    await flush();
    if (box.read().length || sending.current) return;
    try {
      const r = await getToday();
      unreachable.current = false;
      if (r.day && !box.read().length) accept(r.day);
    } catch {
      unreachable.current = true; // offline: keep what is shown
    }
  }, [sample, flush, accept, box]);
  useEffect(() => {
    refreshRef.current = refresh;
  }, [refresh]);

  // Back online, back to the window, or every 20 seconds while taps are waiting: try again.
  useEffect(() => {
    if (sample) return;
    const onVisible = () => document.visibilityState === "visible" && void refresh();
    const onOnline = () => void refresh();
    window.addEventListener("focus", onVisible);
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisible);
    const timer = setInterval(() => box.read().length && void flush(), 20_000);
    return () => {
      window.removeEventListener("focus", onVisible);
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(timer);
    };
  }, [sample, refresh, flush, box]);

  // At midnight Mountain Time, move to the new day (and close yesterday for streaks). If the
  // server isn't on the new day yet (a fast device clock, or offline), try again every 30 seconds.
  useEffect(() => {
    if (sample) return;
    let timer: ReturnType<typeof setTimeout>;
    const check = async () => {
      const before = shownDay.current;
      await refresh();
      if (shownDay.current === before && dayKey() > before) rollLocal(); // offline: start the day here
      // Until the server has confirmed the new day, keep asking; then wait for the next midnight.
      if (rolledLocally.current || dayKey() > shownDay.current) timer = setTimeout(check, 30_000);
      else arm();
    };
    const arm = () => {
      timer = setTimeout(check, msUntilNextDay() + 2000);
    };
    arm();
    return () => clearTimeout(timer);
  }, [sample, refresh, rollLocal]);

  /** For the setup steps, which save directly rather than through the outbox. */
  const direct = useCallback(
    async (save: () => Promise<Result>) => {
      if (box.read().length) await flush();
      const r = await save().catch(() => null);
      if (!r) setError(OFFLINE);
      else if (!r.ok) setError(r.error);
      if (r?.day && !box.read().length) accept(r.day);
      return Boolean(r?.ok);
    },
    [flush, accept, box],
  );

  const { done, total } = dayProgress(data);

  const value: DayState = {
    sample,
    userId,
    data,
    error,
    clearError: () => setError(null),
    unsent: waiting ? unsent : 0,
    addWater: () => data.water && tap({ kind: "water", delta: 1 }),
    subWater: () => data.water && data.water.count > 0 && tap({ kind: "water", delta: -1 }),
    toggleSupp: (habitId) => {
      const s = data.supplements.find((x) => x.habitId === habitId);
      if (s) tap({ kind: "supplement", habitId, taken: !s.taken });
    },
    toggleTop: (position) => {
      const t = data.top3.find((x) => x.position === position);
      if (t && t.text.trim()) tap({ kind: "topDone", position, done: !t.done });
    },
    setTop: (position, text) => {
      const t = data.top3.find((x) => x.position === position);
      const clean = cleanText(text);
      if (!t || t.text === clean) return;
      tap({ kind: "topText", position, text: clean });
      if (!clean && t.done) tap({ kind: "topDone", position, done: false });
    },
    setupWater: async (target) => {
      if (sample) {
        setData((d) => ({ ...d, water: { habitId: "sample-water", name: "Water", target, count: d.water?.count ?? 0 } }));
        return true;
      }
      return direct(() => setWaterGoal(target));
    },
    addSupp: async (name, time) => {
      if (sample) {
        setData((d) => ({ ...d, supplements: [...d.supplements, { habitId: `sample-${name}`, name, timeOfDay: time, taken: false }] }));
        return true;
      }
      return direct(() => addSupplement(name, time));
    },
    checkin: (part, mood, note) => tap({ kind: "checkin", part, mood, note: cleanText(note, 280) }),
    addGrat: (text) => {
      const t = cleanText(text);
      if (t) tap({ kind: "gratAdd", text: t });
    },
    editGrat: (position, text) => tap({ kind: "gratEdit", position, text: cleanText(text) }),
    moveTop: (from, to) => {
      if (from === to) return;
      const A = data.top3.find((t) => t.position === from);
      if (A) tap({ kind: "swap", a: from, b: to, expected: A.text });
    },
    carry: (text) => {
      if (!data.top3.some((t) => !t.text.trim())) {
        setError("Today's top three is full. Clear one first.");
        return;
      }
      tap({ kind: "carry", text });
    },
    bumpHabit: (habitId, delta) => {
      const h = data.habits.find((x) => x.habitId === habitId);
      if (!h || h.kind !== "count" || (delta === -1 && h.count === 0)) return;
      tap({ kind: "habit", habitId, delta });
    },
    toggleHabit: (habitId) => {
      if (data.mealPrep?.habitId === habitId) return void tap({ kind: "habitDone", habitId, done: !data.mealPrep.done });
      if (data.workout?.habitId === habitId) return void tap({ kind: "habitDone", habitId, done: !data.workout.logged });
      const h = data.habits.find((x) => x.habitId === habitId);
      if (h && h.kind === "yesno") tap({ kind: "habitDone", habitId, done: h.count === 0 });
    },
    save: async (fn) => (sample ? true : direct(fn as () => Promise<Result>)),
    setMeal: (meal, state) => tap({ kind: "meal", meal, state: data.meals[meal] === state ? null : state }),
    rateSession: (experimentId, enjoyment, note) => tap({ kind: "session", experimentId, enjoyment, note: cleanText(note, 200) }),
    toggleReach: (personId) => {
      const p = data.people?.list.find((x) => x.id === personId);
      if (p) tap({ kind: "reach", personId, done: !p.doneToday });
    },
    done,
    total,
    resync: refresh,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useDay(): DayState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useDay needs DayProvider");
  return v;
}
