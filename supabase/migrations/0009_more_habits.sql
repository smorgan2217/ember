-- Ember 0009: your own habits, meals and meal prep (Sprint 3.2)
-- Apply in Supabase: SQL Editor > New query > paste this file > Run.
--
-- * Habits gain three cards: 'custom' (habits you add, such as reading or phone down),
--   'meals' (one per person: breakfast, lunch and dinner logged as home, out or skipped) and
--   'mealprep' (one per person: a yes/no on the prep day).
-- * A habit can say which weekdays it applies to, whether its target is "at least" or
--   "at most", a unit ("pages"), and a life area. Weekdays and direction can't be changed
--   later, so past days are always judged by the rules they had; to change them, remove the
--   habit and add a new one.
-- * Meals are kept in their own table. The newest entry for a meal that isn't undone is the
--   meal's state; changing it undoes the old entry and adds a new one. Nothing is erased.
-- * Day summaries can hold a row per habit ('h:' and the habit's ID) and one for meals.

alter table public.habits drop constraint habits_card_check;
alter table public.habits add constraint habits_card_check
  check (card in ('water', 'supplements', 'gratitude', 'custom', 'meals', 'mealprep'));

alter table public.habits
  add column direction text not null default 'at_least' check (direction in ('at_least', 'at_most')),
  add column unit text check (unit is null or char_length(unit) between 1 and 20),
  add column area text check (area is null or area in ('body', 'fuel', 'mind', 'people', 'home', 'other')),
  -- Weekdays it applies to: Monday = 1, Tuesday = 2, Wednesday = 4 ... Sunday = 64. 127 is every day.
  add column days smallint not null default 127 check (days between 1 and 127);

create unique index habits_one_meals on public.habits (user_id) where card = 'meals';
-- One meal-prep habit in use at a time (changing the prep day retires the old one and starts a new one).
create unique index habits_one_mealprep on public.habits (user_id) where card = 'mealprep' and retired_on is null;

grant update (unit, area) on public.habits to authenticated;

-- Meals.
create table public.meal_logs (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day       date not null,
  meal      text not null check (meal in ('breakfast', 'lunch', 'dinner')),
  state     text not null check (state in ('home', 'out', 'skip')),
  logged_at timestamptz not null default now(),
  undone_at timestamptz,
  client_id uuid
);

create index meal_logs_day_idx on public.meal_logs (user_id, day);
create unique index meal_logs_client_id on public.meal_logs (user_id, client_id) where client_id is not null;

alter table public.meal_logs enable row level security;
create policy "meal_logs: read own" on public.meal_logs for select to authenticated using (user_id = (select auth.uid()));
create policy "meal_logs: add own" on public.meal_logs for insert to authenticated with check (user_id = (select auth.uid()));
create policy "meal_logs: change own" on public.meal_logs for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "meal_logs: authenticator step passed" on public.meal_logs as restrictive for all to authenticated
  using ((select public.mfa_satisfied())) with check ((select public.mfa_satisfied()));
revoke all on public.meal_logs from anon, authenticated;
grant select, insert on public.meal_logs to authenticated;
grant update (undone_at) on public.meal_logs to authenticated;

-- History guard for meals, as for other logs: a signed-in person logs and undoes today only,
-- and an undo can't be taken back. Late taps are written by the server (see late.ts).
create function public.guard_meals()
returns trigger
language plpgsql
set search_path = ''
as $$
declare today date := public.app_today();
begin
  if current_user <> 'authenticated' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.day <> today then
      raise exception 'Only today can be logged';
    end if;
    new.logged_at := now();
    new.undone_at := null;
  else
    if old.day <> today then
      raise exception 'Past days cannot change';
    end if;
    if old.undone_at is not null then
      raise exception 'An undo cannot be taken back';
    end if;
  end if;
  return new;
end;
$$;

create trigger meal_logs_guard before insert or update on public.meal_logs
  for each row execute function public.guard_meals();

-- Day summaries for each habit and for meals.
alter table public.day_summaries drop constraint day_summaries_key_check;
alter table public.day_summaries add constraint day_summaries_key_check
  check (key in ('day', 'water', 'supplements', 'gratitude', 'checkin', 'top3', 'meals') or key ~ '^h:[0-9a-f-]{36}$');
