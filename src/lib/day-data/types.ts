/** Today's logged state for one person, as the cards and the edge menu show it. */
export type TimeOfDay = "morning" | "midday" | "evening" | "any";

export type DayData = {
  day: string; // YYYY-MM-DD, Mountain Time
  water: { habitId: string; name: string; target: number; count: number } | null;
  supplements: { habitId: string; name: string; timeOfDay: TimeOfDay | null; taken: boolean }[];
  top3: { position: 1 | 2 | 3; text: string; done: boolean }[];
  loadFailed?: boolean;
};

export const TIME_LABEL: Record<TimeOfDay, string> = {
  morning: "Morning",
  midday: "Midday",
  evening: "Evening",
  any: "Any time",
};

/** Raw rows as they come from the database. */
export type HabitRow = {
  id: string;
  card: "water" | "supplements";
  name: string;
  time_of_day: TimeOfDay | null;
  sort: number;
  active_from: string;
  retired_on: string | null;
};
export type TargetRow = { habit_id: string; target: number; effective_from: string };
export type LogRow = { habit_id: string; value: number; undone_at: string | null };
export type ItemRow = { position: number; text: string; done_at: string | null };
