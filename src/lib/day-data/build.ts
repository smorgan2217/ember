import type { DayData, HabitRow, ItemRow, LogRow, TargetRow } from "./types";

/** Is a habit in use on this day? (Added on or before it, and not retired by it.) */
export function activeOn(h: Pick<HabitRow, "active_from" | "retired_on">, day: string): boolean {
  return h.active_from <= day && (h.retired_on === null || h.retired_on > day);
}

/** The target in force on a day: the newest one that took effect on or before it. */
export function targetOn(targets: TargetRow[], habitId: string, day: string): number | null {
  let best: TargetRow | null = null;
  for (const t of targets) {
    if (t.habit_id !== habitId || t.effective_from > day) continue;
    if (!best || t.effective_from > best.effective_from) best = t;
  }
  return best ? Number(best.target) : null;
}

/** Builds the day's state from raw rows. Undone log entries don't count. */
export function buildDay(day: string, habits: HabitRow[], targets: TargetRow[], logs: LogRow[], items: ItemRow[]): DayData {
  const active = habits.filter((h) => activeOn(h, day)).sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));
  const total = (habitId: string) => logs.filter((l) => l.habit_id === habitId && !l.undone_at).reduce((s, l) => s + Number(l.value), 0);

  const w = active.find((h) => h.card === "water");
  const target = w ? targetOn(targets, w.id, day) : null;

  return {
    day,
    water: w && target ? { habitId: w.id, name: w.name, target, count: total(w.id) } : null,
    supplements: active
      .filter((h) => h.card === "supplements")
      .map((h) => ({ habitId: h.id, name: h.name, timeOfDay: h.time_of_day, taken: total(h.id) > 0 })),
    top3: ([1, 2, 3] as const).map((position) => {
      const it = items.find((i) => i.position === position);
      return { position, text: it?.text ?? "", done: Boolean(it?.done_at) };
    }),
  };
}

/** How many of today's habits are met, out of how many: water, each supplement, each top-three item with text. */
export function dayProgress(d: DayData): { done: number; total: number } {
  let done = 0;
  let total = 0;
  if (d.water) {
    total++;
    if (d.water.count >= d.water.target) done++;
  }
  for (const s of d.supplements) {
    total++;
    if (s.taken) done++;
  }
  for (const t of d.top3) {
    if (!t.text.trim()) continue;
    total++;
    if (t.done) done++;
  }
  return { done, total };
}

/** A day with nothing set up. `loadFailed` marks one shown because loading failed. */
export function emptyDay(day: string, loadFailed = false): DayData {
  return { day, water: null, supplements: [], top3: ([1, 2, 3] as const).map((position) => ({ position, text: "", done: false })), ...(loadFailed ? { loadFailed } : {}) };
}
