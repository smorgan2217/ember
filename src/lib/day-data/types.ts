/** Today's logged state for one person, as the cards and the edge menu show it. */
export type TimeOfDay = "morning" | "midday" | "evening" | "any";
export type DayPart = "morning" | "afternoon" | "evening";
export type StreakKey = "water" | "supplements" | "gratitude" | "checkin" | "top3";

export type DayData = {
  day: string; // YYYY-MM-DD, Mountain Time
  water: { habitId: string; name: string; target: number; count: number } | null;
  supplements: { habitId: string; name: string; timeOfDay: TimeOfDay | null; taken: boolean }[];
  top3: { position: 1 | 2 | 3; text: string; done: boolean }[];
  /** Today's gratitude entries (positions 1 to 10) and the daily target, once set up. */
  gratitude: { target: number | null; entries: { position: number; text: string }[] };
  checkins: { part: DayPart; mood: number; note: string }[];
  /** Unfinished top-three items from yesterday that aren't on today's list. */
  carryOver: string[];
  /** Streaks shown on Today (the three chosen), current and best. */
  streaks: { key: StreakKey; current: number; best: number }[];
  /** This week, Monday to Sunday, per habit group: met, partly, missed, or not yet (future/not set up). */
  week: { key: StreakKey; days: ("met" | "part" | "missed" | null)[] }[];
  weekToday: number; // 0 = Monday
  loadFailed?: boolean;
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
  card: "water" | "supplements" | "gratitude";
  name: string;
  time_of_day: TimeOfDay | null;
  sort: number;
  active_from: string;
  retired_on: string | null;
};
export type TargetRow = { habit_id: string; target: number; effective_from: string };
export type LogRow = { habit_id: string; value: number; undone_at: string | null; day?: string };
export type ItemRow = { position: number; text: string; done_at: string | null; list?: string; day?: string };
export type CheckinRow = { part: DayPart; mood: number; note: string; day?: string };
export type SummaryRow = { day: string; key: "day" | StreakKey; value: number; target: number; met: boolean };

/** Everything recorded for one day, as raw rows. */
export type DayRaw = {
  habits: HabitRow[];
  targets: TargetRow[];
  logs: LogRow[];
  items: ItemRow[]; // top3 and gratitude
  checkins: CheckinRow[];
};
