/** Today's logged state for one person, as the cards and the edge menu show it. */
export type TimeOfDay = "morning" | "midday" | "evening" | "any";
export type DayPart = "morning" | "afternoon" | "evening";
export type StreakKey = "water" | "supplements" | "gratitude" | "checkin" | "top3";
/** A row of the week grid: a fixed habit group, meals, or one of your own habits ('h:' + its ID). */
export type WeekKey = StreakKey | "meals" | "workout" | `h:${string}`;
export type Meal = "breakfast" | "lunch" | "dinner";
export type MealState = "home" | "out" | "skip";
export const MEALS: Meal[] = ["breakfast", "lunch", "dinner"];
export const MEAL_LABEL: Record<Meal, string> = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner" };
export type Area = "body" | "fuel" | "mind" | "people" | "home" | "other";
export const AREAS: Area[] = ["body", "fuel", "mind", "people", "home", "other"];
export const AREA_LABEL: Record<Area, string> = { body: "Body", fuel: "Fuel", mind: "Mind", people: "People", home: "Home", other: "Other" };
/** How far back a forgotten entry can be added from Week (the database allows the same). */
export const LATE_ENTRY_DAYS = 14;
export const WEEKDAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** One of your own habits, as Today shows it. */
export type CustomHabit = {
  habitId: string;
  name: string;
  kind: "count" | "yesno";
  direction: "at_least" | "at_most";
  target: number; // per day; 1 for yes/no
  unit: string | null;
  area: Area | null;
  timeOfDay: TimeOfDay | null;
  count: number;
};

export type DayData = {
  day: string; // YYYY-MM-DD, Mountain Time
  water: { habitId: string; name: string; target: number; count: number } | null;
  supplements: { habitId: string; name: string; timeOfDay: TimeOfDay | null; taken: boolean }[];
  top3: { position: 1 | 2 | 3; text: string; done: boolean }[];
  /** Today's gratitude entries (positions 1 to 10) and the daily target, once set up. */
  gratitude: { target: number | null; entries: { position: number; text: string }[] };
  checkins: { part: DayPart; mood: number; note: string }[];
  /** Your own habits that apply today. */
  habits: CustomHabit[];
  /** Today's meals, once meals are being logged (null: not logged yet). */
  meals: Record<Meal, MealState | null>;
  /** Meals out this week so far (Monday on), and the weekly limit if one is set. */
  mealsWeek: { out: number; limit: number | null };
  /** Each day of this week (Monday first): its three meals, or null for days still ahead. */
  mealsDays: (Record<Meal, MealState | null> | null)[];
  /**
   * Workouts: today done (a workout logged or a session rated), this week's count against the
   * weekly target, and weeks in a row that met it. habitId is null until a target is set.
   */
  workout?: { habitId: string | null; target: number | null; doneToday: boolean; logged: boolean; week: number; weeksInARow: number };
  /** Meal prep: the prep weekdays (bitmask) and whether today's prep is done. */
  mealPrep: { habitId: string; name: string; days: number; dueToday: boolean; done: boolean } | null;
  /** Unfinished top-three items from yesterday that aren't on today's list. */
  carryOver: string[];
  /** Streaks shown on Today (the three chosen), current and best. */
  streaks: { key: StreakKey; current: number; best: number }[];
  /** This week, Monday to Sunday, per habit group: met, partly, missed, or not yet (future/not set up). */
  week: { key: WeekKey; label?: string; days: ("met" | "part" | "missed" | null)[] }[];
  weekToday: number; // 0 = Monday
  loadFailed?: boolean;
  /** Goals for this week, this month and the year, with their progress. */
  goals?: import("../goals").Goal[];
  /** Show a habit's goal inside that habit's card on Today (a setting, on unless turned off). */
  goalsOnToday?: boolean;
  /** The running workout experiment and the idea bank (none before database update 0011). */
  experiment?: import("../experiments").ExperimentToday;
  /** People to stay in touch with, and reach-outs this week (none before database update 0012). */
  people?: import("../people").PeopleToday;
  /** The life areas and this week's and last week's reviews (none before database update 0012). */
  reviews?: import("../reviews").ReviewsToday;
  /** Database update 0009 isn't applied yet: your own habits, meals and meal prep wait for it. */
  needsUpdate?: boolean;
};

export const TIME_LABEL: Record<TimeOfDay, string> = {
  morning: "Morning",
  midday: "Midday",
  evening: "Evening",
  any: "Any time",
};

export const STREAK_LABEL: Record<StreakKey, string> = {
  water: "Water",
  supplements: "Supplements",
  gratitude: "Gratitude",
  checkin: "Check-in",
  top3: "Top 3",
};
export const STREAK_KEYS = Object.keys(STREAK_LABEL) as StreakKey[];
export const DEFAULT_STREAKS: StreakKey[] = ["water", "checkin", "gratitude"];

export const MOODS = ["Rough", "Low", "Okay", "Good", "Great"] as const;

/** Raw rows as they come from the database. */
export type HabitRow = {
  id: string;
  card: "water" | "supplements" | "gratitude" | "custom" | "meals" | "mealprep" | "workout";
  kind?: "count" | "yesno";
  name: string;
  time_of_day: TimeOfDay | null;
  sort: number;
  active_from: string;
  retired_on: string | null;
  direction?: "at_least" | "at_most";
  unit?: string | null;
  area?: Area | null;
  days?: number;
};
export type TargetRow = { habit_id: string; target: number; effective_from: string };
export type LogRow = { habit_id: string; value: number; undone_at: string | null; day?: string };
export type ItemRow = { position: number; text: string; done_at: string | null; list?: string; day?: string };
export type CheckinRow = { part: DayPart; mood: number; note: string; day?: string };
export type MealRow = { meal: Meal; state: MealState; logged_at: string; undone_at: string | null; day?: string };
export type SummaryRow = { day: string; key: "day" | WeekKey; value: number; target: number; met: boolean };

/** Everything recorded for one day, as raw rows. */
export type DayRaw = {
  habits: HabitRow[];
  targets: TargetRow[];
  logs: LogRow[];
  items: ItemRow[]; // top3 and gratitude
  checkins: CheckinRow[];
  meals?: MealRow[];
  /** This week's meals before today (with their day), for the Fuel card's week. */
  weekMeals?: MealRow[];
  /** Rated workout sessions (not undone) on the day. */
  sessions?: { day: string }[];
};

const OWN_COLORS = ["#A98BFF", "#FF7AA8", "#2EC4B6", "#4C8DFF", "#C9A0FF", "#7AD3FF"];
const FIXED_COLOR: Record<StreakKey | "meals" | "workout", string> = {
  workout: "#FF6A3D",
  water: "var(--water)",
  supplements: "var(--accent)",
  gratitude: "var(--amber)",
  checkin: "var(--green)",
  top3: "#F0562C",
  meals: "var(--green)",
};

/** A week row's name: the fixed groups by their label, meals and your own habits by the name the row carries. */
export function weekLabel(r: { key: WeekKey; label?: string }): string {
  return r.label ?? STREAK_LABEL[r.key as StreakKey] ?? "Habit";
}

/** A week row's colour. Your own habits get one of a few colours, the same one each time. */
export function weekColor(key: WeekKey): string {
  if (key in FIXED_COLOR) return FIXED_COLOR[key as StreakKey];
  let h = 0;
  for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return OWN_COLORS[h % OWN_COLORS.length];
}
