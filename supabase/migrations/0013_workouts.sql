-- Ember 0013: workouts count (Sprint 3.7, added at the Milestone 3 gate)
-- Apply in Supabase: SQL Editor > New query > paste this file > Run.
--
-- * A workout habit (one per person): a yes/no habit whose target is workouts a week, stored with
--   the date it takes effect like every target. "Log a workout" ticks it for the day.
-- * A day counts as a workout if it has a workout logged or a rated experiment session. Its day
--   result is saved under the key "workout", so the week, streaks and the 2027 screen can use it.

alter table public.habits drop constraint habits_card_check;
alter table public.habits add constraint habits_card_check
  check (card in ('water', 'supplements', 'gratitude', 'custom', 'meals', 'mealprep', 'workout'));

create unique index habits_one_workout on public.habits (user_id) where card = 'workout' and retired_on is null;

alter table public.day_summaries drop constraint day_summaries_key_check;
alter table public.day_summaries add constraint day_summaries_key_check
  check (key in ('day', 'water', 'supplements', 'gratitude', 'checkin', 'top3', 'meals', 'workout') or key ~ '^h:[0-9a-f-]{36}$');

-- Goals can be tied to workouts (days worked out, or a total).
alter table public.goals drop constraint goals_habit_key_check;
alter table public.goals add constraint goals_habit_key_check
  check (habit_key is null or habit_key in ('water', 'supplements', 'gratitude', 'checkin', 'top3', 'meals', 'workout') or habit_key ~ '^h:[0-9a-f-]{36}$');
