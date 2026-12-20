-- Ember 0010: goals, and filling in a forgotten entry on a past day (Sprint 3.3)
-- Apply in Supabase: SQL Editor > New query > paste this file > Run.
--
-- * Goals: a name, the want behind it, a period (this week, this month or 2027), and a measure:
--   a yes/no milestone, or a habit (days it was met, or a running total, at least or at most).
--   A goal can be changed or removed while its period is running; once the period is over it is
--   kept as it was, so a goal's history is never rewritten. Each change is dated (goal_changes).
-- * Added late: a column marking entries filled in later. From Week's habit grid, a forgotten entry
--   can be added to one of the last 14 days; the server writes it (secret key, after the sign-in
--   check), as with late taps. Past days stay closed to the signed-in client.
-- * Settings: whether a habit's goal also shows inside that habit's card on Today.

create table public.goals (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title         text not null check (char_length(trim(title)) between 1 and 80),
  why           text not null default '' check (char_length(why) <= 200),
  period        text not null check (period in ('week', 'month', 'year')),
  period_start  date not null,
  period_end    date not null,
  measure       text not null check (measure in ('yesno', 'days', 'total')),
  -- The habit it is tied to: 'water', 'supplements', 'gratitude', 'checkin', 'top3', 'meals',
  -- or 'h:' and one of your own habits' IDs. Null for a yes/no milestone.
  habit_key     text check (habit_key is null or habit_key in ('water', 'supplements', 'gratitude', 'checkin', 'top3', 'meals') or habit_key ~ '^h:[0-9a-f-]{36}$'),
  direction     text not null default 'at_least' check (direction in ('at_least', 'at_most')),
  target        numeric not null default 1 check (target >= 0 and target <= 100000),
  sort          integer not null default 0,
  done_at       timestamptz,
  removed_at    timestamptz,
  created_at    timestamptz not null default now(),
  check (period_end >= period_start),
  check ((measure = 'yesno') = (habit_key is null))
);

create index goals_user_period on public.goals (user_id, period_start, period_end);

alter table public.goals enable row level security;
create policy "goals: read own" on public.goals for select to authenticated using (user_id = (select auth.uid()));
create policy "goals: add own" on public.goals for insert to authenticated with check (user_id = (select auth.uid()));
create policy "goals: change own" on public.goals for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "goals: authenticator step passed" on public.goals as restrictive for all to authenticated
  using ((select public.mfa_satisfied())) with check ((select public.mfa_satisfied()));
revoke all on public.goals from anon, authenticated;
grant select, insert on public.goals to authenticated;
grant update (title, why, target, sort, done_at, removed_at) on public.goals to authenticated;

-- A goal can be added for a period that hasn't ended, and changed only while its period runs.
create function public.guard_goals()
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
    if new.period_end < today then
      raise exception 'A goal can''t be added to a period that is over';
    end if;
    if not (
      (new.period = 'week' and extract(isodow from new.period_start) = 1 and new.period_end = new.period_start + 6)
      or (new.period = 'month' and new.period_start = date_trunc('month', new.period_start)::date
          and new.period_end = (date_trunc('month', new.period_start) + interval '1 month' - interval '1 day')::date)
      or (new.period = 'year' and new.period_start = make_date(extract(year from new.period_start)::int, 1, 1)
          and new.period_end = make_date(extract(year from new.period_start)::int, 12, 31))
    ) then
      raise exception 'A goal''s dates must be a whole week, month or year';
    end if;
    new.created_at := now();
    new.done_at := null;
    new.removed_at := null;
  else
    if old.period_end < today then
      raise exception 'A goal from a period that is over is kept as it was';
    end if;
    if old.removed_at is not null then
      raise exception 'A removed goal stays removed';
    end if;
  end if;
  if new.direction = 'at_least' and new.target < 1 then
    raise exception 'An "at least" goal needs a target of 1 or more';
  end if;
  if new.measure = 'days' and new.target > new.period_end - new.period_start + 1 then
    raise exception 'A goal can''t ask for more days than its period has';
  end if;
  return new;
end;
$$;

create trigger goals_guard before insert or update on public.goals
  for each row execute function public.guard_goals();

-- A goal's changes are dated: each change keeps what it said before, and when it changed.
create table public.goal_changes (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  goal_id     uuid not null references public.goals (id) on delete cascade,
  changed_at  timestamptz not null default now(),
  title       text not null,
  why         text,
  target      numeric not null,
  done_at     timestamptz,
  removed_at  timestamptz
);
create index goal_changes_goal on public.goal_changes (goal_id, changed_at);
alter table public.goal_changes enable row level security;
create policy "goal changes: read own" on public.goal_changes for select to authenticated using (user_id = (select auth.uid()));
create policy "goal changes: authenticator step passed" on public.goal_changes as restrictive for all to authenticated
  using ((select public.mfa_satisfied())) with check ((select public.mfa_satisfied()));
revoke all on public.goal_changes from anon, authenticated;
grant select on public.goal_changes to authenticated;

-- Written by the database itself, so no one can add or change these rows directly.
create function public.record_goal_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (old.title, old.why, old.target, old.done_at, old.removed_at) is distinct from (new.title, new.why, new.target, new.done_at, new.removed_at) then
    insert into public.goal_changes (user_id, goal_id, title, why, target, done_at, removed_at)
      values (old.user_id, old.id, old.title, old.why, old.target, old.done_at, old.removed_at);
  end if;
  return null;
end;
$$;
revoke all on function public.record_goal_change() from public;

create trigger goals_record_change after update on public.goals
  for each row execute function public.record_goal_change();

-- Added late.
alter table public.log_entries add column added_late boolean not null default false;
alter table public.meal_logs add column added_late boolean not null default false;

-- The history guard for logs, restated: signed-in people log today only and can't mark an entry added late.
-- Filling in one of the last 14 days goes through the server (secret key, after the sign-in check), like late taps.
create or replace function public.guard_history()
returns trigger
language plpgsql
set search_path = ''
as $$
declare today date := public.app_today();
begin
  if current_user <> 'authenticated' then
    return new;
  end if;

  if tg_table_name = 'habits' then
    if tg_op = 'INSERT' then
      new.active_from := today;
      new.retired_on := null;
    elsif new.retired_on is distinct from old.retired_on then
      if old.retired_on is not null then
        raise exception 'A removed habit stays removed';
      end if;
      if new.retired_on < today then
        raise exception 'A habit can only be removed from today on';
      end if;
    end if;

  elsif tg_table_name in ('habit_targets', 'settings') then
    if new.effective_from < today or (tg_op = 'UPDATE' and old.effective_from < today) then
      raise exception 'Past days cannot change';
    end if;

  elsif tg_table_name = 'log_entries' then
    if tg_op = 'INSERT' then
      if new.day <> today then
        raise exception 'Only today can be logged';
      end if;
      new.added_late := false;
      new.source := 'app';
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

  elsif tg_table_name in ('daily_items', 'checkins') then
    if new.day <> today or (tg_op = 'UPDATE' and old.day <> today) then
      raise exception 'Only today can change';
    end if;
  end if;

  return new;
end;
$$;

-- The same for meals.
create or replace function public.guard_meals()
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
    new.added_late := false;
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

-- Settings: one more key, whether habit goals also show in their habit's card on Today.
alter table public.settings drop constraint settings_key_check;
alter table public.settings add constraint settings_key_check check (key in ('streaks', 'habit_goals_on_today'));
