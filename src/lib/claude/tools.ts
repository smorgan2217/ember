/**
 * Claude's tools (ARCHITECTURE, "Claude"; docs/AGENT.md): the only way any Claude reaches a
 * person's data. Pure parts live here (definitions, turning a request into the same taps the app
 * makes, receipts, quick replies, cost); the server runs them in run.ts.
 */
import type { DayData, DayPart, Meal, MealState } from "../day-data/types";
import type { TapBody } from "../day-data/taps";
import { canLog, dayNumber } from "../experiments";

export type Source = "claude_dashboard" | "claude_app" | "duet";

export const TOOL_NAMES = [
  "get_today",
  "get_week",
  "get_history",
  "log_habit",
  "undo_log",
  "set_top_three",
  "add_event",
  "move_event",
  "remove_event",
  "propose_change",
  "remember",
  "forget",
] as const;
export type ToolName = (typeof TOOL_NAMES)[number];

type Schema = { type: "object"; properties: Record<string, unknown>; required?: string[] };
export type ToolDef = { name: ToolName; description: string; input_schema: Schema };

const str = (description: string, maxLength = 200) => ({ type: "string", description, maxLength });
const day = { type: "string", description: "A date, YYYY-MM-DD (Mountain Time)", pattern: "^\\d{4}-\\d{2}-\\d{2}$" };
const time = { type: "string", description: "A time of day, HH:MM in 24 hours (Mountain Time)", pattern: "^\\d{2}:\\d{2}$" };

/** The tools, with descriptions the model reads (the connector serves the same ones). */
export const TOOLS: ToolDef[] = [
  { name: "get_today", description: "Today's habits, targets, logs, top three, check-ins, gratitude, meals, workouts, the running experiment, goals, people due, and today's calendar events (with which can be changed).", input_schema: { type: "object", properties: {} } },
  { name: "get_week", description: "This week's habit grid, week goals and calendar events, Monday to Sunday.", input_schema: { type: "object", properties: {} } },
  {
    name: "get_history",
    description: "Day results (met or not, value and target) for each habit, for a range of up to 92 days.",
    input_schema: { type: "object", properties: { from: day, to: day }, required: ["from", "to"] },
  },
  {
    name: "log_habit",
    description:
      "Log something the user says happened today: water (glasses), a supplement (by name), one of their own habits (by name), a workout, the running experiment's session rating (1-10), mood (1-5), a gratitude entry, a meal (home, out or skipped), or a reach-out to a person (by name). Only log what the user said happened.",
    input_schema: {
      type: "object",
      properties: {
        kind: { type: "string", enum: ["water", "supplement", "habit", "workout", "rating", "mood", "gratitude", "meal", "reach_out"] },
        glasses: { type: "integer", minimum: 1, maximum: 12, description: "water: how many glasses" },
        name: str("supplement, habit or person: its name", 80),
        amount: { type: "integer", minimum: 1, maximum: 50, description: "habit: how many (for count habits)" },
        enjoyment: { type: "integer", minimum: 1, maximum: 10, description: "rating: 1 to 10" },
        mood: { type: "integer", minimum: 1, maximum: 5, description: "mood: 1 (rough) to 5 (great)" },
        part: { type: "string", enum: ["morning", "afternoon", "evening"], description: "mood: which check-in (defaults to now)" },
        meal: { type: "string", enum: ["breakfast", "lunch", "dinner"] },
        state: { type: "string", enum: ["home", "out", "skip"], description: "meal: eaten at home, out, or skipped" },
        text: str("gratitude: the entry; rating or mood: an optional note", 200),
      },
      required: ["kind"],
    },
  },
  {
    name: "undo_log",
    description: "Undo one of today's actions by its action ID (from a receipt or get_today's recent actions).",
    input_schema: { type: "object", properties: { action_id: { type: "string" } }, required: ["action_id"] },
  },
  {
    name: "set_top_three",
    description: "Set or change today's top three (one to three short items, in order).",
    input_schema: { type: "object", properties: { items: { type: "array", items: str("an item", 120), minItems: 1, maxItems: 3 } }, required: ["items"] },
  },
  {
    name: "add_event",
    description: "Add an event to the user's own Life calendar. Ask before adding more than one at a time.",
    input_schema: { type: "object", properties: { title: str("what it is", 120), day, all_day: { type: "boolean" }, start: time, end: time, location: str("where (optional)", 120) }, required: ["title", "day"] },
  },
  {
    name: "move_event",
    description: "Move one of the user's own Life calendar events (by event ID) to a new day or time. Calendar-feed events (school, the kids' schedule) can't be changed.",
    input_schema: { type: "object", properties: { event_id: { type: "string" }, day, start: time, end: time }, required: ["event_id", "day", "start", "end"] },
  },
  {
    name: "remove_event",
    description: "Remove one of the user's own Life calendar events by event ID. Calendar-feed events can't be removed.",
    input_schema: { type: "object", properties: { event_id: { type: "string" } }, required: ["event_id"] },
  },
  {
    name: "propose_change",
    description: "Suggest a new workout experiment, goal or reach-out. It appears as a card the user accepts or dismisses; nothing changes until they accept.",
    input_schema: {
      type: "object",
      properties: {
        kind: { type: "string", enum: ["experiment", "goal", "reach_out"] },
        title: str("experiment or goal name, or the person's name", 80),
        why: str("why the user wants it, in their words if they gave them", 200),
        plan: str("experiment: rough plan", 300),
        period: { type: "string", enum: ["week", "month", "year"], description: "goal: its period" },
        how: str("reach_out: call, text, visit...", 20),
        every_days: { type: "integer", minimum: 1, maximum: 365, description: "reach_out: how often, in days" },
      },
      required: ["kind", "title"],
    },
  },
  { name: "remember", description: "Save a one-line note about a lasting preference or fact about the user's routine.", input_schema: { type: "object", properties: { note: str("the note, one line", 200) }, required: ["note"] } },
  { name: "forget", description: "Remove a memory note by its ID.", input_schema: { type: "object", properties: { note_id: { type: "string" } }, required: ["note_id"] } },
];

export const isToolName = (n: unknown): n is ToolName => typeof n === "string" && (TOOL_NAMES as readonly string[]).includes(n);

/** The planned taps for a log, the taps that take it back, and the receipt line. */
export type Plan = { taps: TapBody[]; undo: TapBody[] | null; summary: string } | { error: string };

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
/** The one item whose name matches (exact first, then contains); none if zero or several. */
export function findByName<T extends { name: string }>(list: T[], name: string): T | null {
  const n = norm(name);
  if (!n) return null;
  const exact = list.filter((x) => norm(x.name) === n);
  if (exact.length === 1) return exact[0];
  const near = list.filter((x) => norm(x.name).includes(n) || n.includes(norm(x.name)));
  return near.length === 1 ? near[0] : null;
}

/** The check-in part for an hour in Mountain Time. */
export const partOf = (hour: number): DayPart => (hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening");
const MOOD = ["", "rough", "low", "okay", "good", "great"];
const MEAL_WORD: Record<MealState, string> = { home: "at home", out: "out", skip: "skipped" };

type LogInput = { kind?: unknown; glasses?: unknown; name?: unknown; amount?: unknown; enjoyment?: unknown; mood?: unknown; part?: unknown; meal?: unknown; state?: unknown; text?: unknown };
const int = (v: unknown, lo: number, hi: number) => (typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi ? v : null);
const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** Turns a log request into the same taps the app makes, from today's data. */
export function planLog(d: DayData, input: LogInput, hour: number): Plan {
  switch (input?.kind) {
    case "water": {
      const n = int(input.glasses, 1, 12);
      if (!n) return { error: "Say how many glasses, 1 to 12." };
      if (!d.water) return { error: "Water isn't tracked yet. It's set up in Settings." };
      return {
        taps: Array.from({ length: n }, () => ({ kind: "water", delta: 1 }) as TapBody),
        undo: Array.from({ length: n }, () => ({ kind: "water", delta: -1 }) as TapBody),
        summary: `Logged ${n} ${n === 1 ? "glass" : "glasses"} of water (${d.water.count + n} of ${d.water.target})`,
      };
    }
    case "supplement": {
      const s = findByName(d.supplements, text(input.name, 80));
      if (!s) return { error: `No single supplement matches "${text(input.name, 80)}". Today's are: ${d.supplements.map((x) => x.name).join(", ") || "none"}.` };
      if (s.taken) return { error: `${s.name} is already logged today.` };
      return { taps: [{ kind: "supplement", habitId: s.habitId, taken: true }], undo: [{ kind: "supplement", habitId: s.habitId, taken: false }], summary: `Logged ${s.name}` };
    }
    case "habit": {
      const h = findByName(d.habits, text(input.name, 80));
      if (!h) return { error: `No single habit matches "${text(input.name, 80)}". Today's are: ${d.habits.map((x) => x.name).join(", ") || "none"}.` };
      if (h.kind === "yesno") {
        if (h.count > 0) return { error: `${h.name} is already done today.` };
        return { taps: [{ kind: "habitDone", habitId: h.habitId, done: true }], undo: [{ kind: "habitDone", habitId: h.habitId, done: false }], summary: `Logged ${h.name}` };
      }
      const n = int(input.amount, 1, 50) ?? 1;
      return {
        taps: Array.from({ length: n }, () => ({ kind: "habit", habitId: h.habitId, delta: 1 }) as TapBody),
        undo: Array.from({ length: n }, () => ({ kind: "habit", habitId: h.habitId, delta: -1 }) as TapBody),
        summary: `Logged ${n} ${h.unit ?? ""} ${h.name}`.replace(/\s+/g, " "),
      };
    }
    case "workout": {
      const w = d.workout;
      if (!w?.habitId) return { error: "Workouts don't have a weekly target yet. It's set in Settings > Habits." };
      if (w.logged) return { error: "Today's workout is already logged." };
      return { taps: [{ kind: "habitDone", habitId: w.habitId, done: true }], undo: [{ kind: "habitDone", habitId: w.habitId, done: false }], summary: `Logged a workout (${w.week + (w.doneToday ? 0 : 1)} this week)` };
    }
    case "rating": {
      const r = d.experiment?.running;
      const v = int(input.enjoyment, 1, 10);
      if (!r || !canLog(r, d.day)) return { error: "No workout experiment is running today." };
      if (!v) return { error: "Give the session a rating from 1 to 10." };
      const prev = r.sessions[dayNumber(r.startDay, d.day) - 1];
      return {
        taps: [{ kind: "session", experimentId: r.id, enjoyment: v, note: text(input.text, 200) }],
        undo: [{ kind: "session", experimentId: r.id, enjoyment: prev?.enjoyment ?? null, note: prev?.note ?? "" }],
        summary: `Rated today's ${r.title} session ${v}`,
      };
    }
    case "mood": {
      const v = int(input.mood, 1, 5);
      if (!v) return { error: "Give the mood from 1 (rough) to 5 (great)." };
      const part = input.part === "morning" || input.part === "afternoon" || input.part === "evening" ? input.part : partOf(hour);
      const prev = d.checkins.find((c) => c.part === part);
      return {
        taps: [{ kind: "checkin", part, mood: v, note: text(input.text, 280) }],
        undo: prev ? [{ kind: "checkin", part, mood: prev.mood, note: prev.note }] : null,
        summary: `Checked in: ${MOOD[v]} (${part})`,
      };
    }
    case "gratitude": {
      const t = text(input.text, 200);
      if (!t) return { error: "What are they grateful for?" };
      return { taps: [{ kind: "gratAdd", text: t }], undo: null, summary: `Added to gratitude: ${t}` };
    }
    case "meal": {
      const meal = input.meal === "breakfast" || input.meal === "lunch" || input.meal === "dinner" ? (input.meal as Meal) : null;
      const state = input.state === "home" || input.state === "out" || input.state === "skip" ? (input.state as MealState) : null;
      if (!meal || !state) return { error: "Say which meal and whether it was at home, out or skipped." };
      if (d.needsUpdate) return { error: "Meals need a database update first." };
      return { taps: [{ kind: "meal", meal, state }], undo: [{ kind: "meal", meal, state: d.meals[meal] }], summary: `Logged ${meal}: ${MEAL_WORD[state]}` };
    }
    case "reach_out": {
      const p = findByName(d.people?.list ?? [], text(input.name, 80));
      if (!p) return { error: `No single person matches "${text(input.name, 80)}".` };
      if (p.doneToday) return { error: `${p.name} is already marked reached today.` };
      return { taps: [{ kind: "reach", personId: p.id, done: true }], undo: [{ kind: "reach", personId: p.id, done: false }], summary: `Marked ${p.name} reached` };
    }
    default:
      return { error: "That isn't something Ember can log." };
  }
}

/** Today's top three from a list (one to three items), with the taps that put the old ones back. */
export function planTopThree(d: DayData, items: unknown): Plan {
  if (!Array.isArray(items)) return { error: "Give one to three items." };
  const list = items.map((x) => text(x, 120)).filter(Boolean).slice(0, 3);
  if (!list.length) return { error: "Give one to three items." };
  const taps: TapBody[] = [];
  const undo: TapBody[] = [];
  for (let p = 1; p <= 3; p++) {
    const now = d.top3.find((t) => t.position === p)?.text ?? "";
    const next = list[p - 1] ?? now;
    if (next === now) continue;
    taps.push({ kind: "topText", position: p, text: next });
    undo.push({ kind: "topText", position: p, text: now });
  }
  if (!taps.length) return { error: "Those are already today's top three." };
  return { taps, undo, summary: `Set today's top three: ${list.join("; ")}` };
}

/** A short state of today for Claude (also what get_today returns). Only what a reply needs. */
export function snapshot(d: DayData) {
  const r = d.experiment?.running;
  return {
    day: d.day,
    water: d.water ? { glasses: d.water.count, target: d.water.target } : null,
    supplements: d.supplements.map((s) => ({ name: s.name, time: s.timeOfDay, taken: s.taken })),
    habits: d.habits.map((h) => ({ name: h.name, kind: h.kind, target: h.target, direction: h.direction, done: h.count, unit: h.unit })),
    top_three: d.top3.map((t) => ({ text: t.text, done: t.done })),
    check_ins: d.checkins.map((c) => ({ part: c.part, mood: `${c.mood} (${MOOD[c.mood]})`, note: c.note })),
    gratitude: { entries: d.gratitude.entries.map((g) => g.text), target: d.gratitude.target },
    meals: d.meals,
    meals_out_this_week: d.mealsWeek,
    workouts: d.workout ? { done_today: d.workout.doneToday, this_week: d.workout.week, weekly_target: d.workout.target, weeks_in_a_row: d.workout.weeksInARow } : null,
    experiment: r
      ? { title: r.title, why: r.why, plan: r.plan, day: Math.min(dayNumber(r.startDay, d.day), 7), of: 7, ratings: r.sessions.map((s) => s?.enjoyment ?? null), review_due: dayNumber(r.startDay, d.day) >= 7 }
      : null,
    workout_ideas: (d.experiment?.ideas ?? []).map((i) => i.title),
    goals: (d.goals ?? []).map((g) => ({ title: g.title, why: g.why, period: g.period, progress: g.measure === "yesno" ? (g.done ? "done" : "not yet") : `${g.value} of ${g.target}${g.direction === "at_most" ? " (at most)" : ""}`, done: g.done })),
    people: (d.people?.list ?? []).map((p) => ({ name: p.name, how: p.how, every_days: p.everyDays, last: p.lastContact, reached_today: p.doneToday })),
    streaks: d.streaks.map((s) => ({ habit: s.key, current: s.current, best: s.best })),
    meal_prep: d.mealPrep ? { due_today: d.mealPrep.dueToday, done: d.mealPrep.done } : null,
  };
}

/** Three quick replies that suit the time of day (Mountain Time). */
export function quickReplies(hour: number, d: DayData): string[] {
  const water = d.water && d.water.count < d.water.target ? "+1 water" : null;
  if (hour < 11) return [water ?? "How's my week?", "Plan today", d.top3.some((t) => t.text) ? "What's first?" : "Set my top three"].filter(Boolean) as string[];
  if (hour < 17) return [water ?? "How's my week?", d.workout?.habitId && !d.workout.doneToday ? "Log workout" : "How's my week?", "What's left today?"].filter((v, i, a) => a.indexOf(v) === i);
  return ["How did today go?", "Plan tomorrow", water ?? "Log dinner"];
}

/** Approximate price per million tokens (Sonnet), in US cents; kept here so it's easy to change. */
export const PRICE = { inputCentsPerM: 300, outputCentsPerM: 1500 };
export const costCents = (input: number, output: number) => Math.round(((input * PRICE.inputCentsPerM + output * PRICE.outputCentsPerM) / 1_000_000) * 10_000) / 10_000;
