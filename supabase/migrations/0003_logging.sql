-- Ember 0003: habits, dated targets, logs and the top three (Sprint 1.3)
-- Apply in Supabase: SQL Editor > New query > paste this file > Run.
--
-- History is never rewritten:
--   * a target change adds a row with the day it takes effect; earlier rows stay,
--   * a supplement that is removed is retired from a day on, never deleted,
--   * an undo marks the log entry undone; nothing is erased.
-- Every table: each person sees and changes only their own rows, and nothing comes back
-- until the authenticator step is passed when they have one turned on (see 0002).

-- Habits: what is tracked. `card` says which Today card shows it.
create table public.habits (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  card        text not null check (card in ('water', 'supplements')),
  kind        text not null check (kind in ('count', 'yesno')),
  name        text not null check (char_length(trim(name)) between 1 and 60),
  time_of_day text check (time_of_day in ('morning', 'midday', 'evening', 'any')),
  sort        integer not null default 0,
  active_from date not null,
  retired_on  date, -- first day it no longer shows; null while in use
  created_at  timestamptz not null default now(),
  unique (id, user_id),
  check (retired_on is null or retired_on >= active_from)
);

-- One water habit per person.
create unique index habits_one_water on public.habits (user_id) where card = 'water';
create index habits_user_idx on public.habits (user_id, card, sort);

-- Targets, each with the day it takes effect. The value in force on a day is the newest row
-- whose effective_from is on or before that day.
create table public.habit_targets (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid(),
  habit_id       uuid not null,
  target         numeric not null check (target > 0 and target <= 1000),
  effective_from date not null,
  created_at     timestamptz not null default now(),
  foreign key (habit_id, user_id) references public.habits (id, user_id) on delete cascade,
  unique (user_id, habit_id, effective_from)
);

-- Every tap. An undo sets undone_at; the row stays.
create table public.log_entries (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null default auth.uid(),
  habit_id  uuid not null,
  day       date not null,
  value     numeric not null default 1 check (value > 0 and value <= 100),
  logged_at timestamptz not null default now(),
  source    text not null default 'app' check (source in ('app', 'claude_dashboard', 'claude_app', 'duet')),
  undone_at timestamptz,
  foreign key (habit_id, user_id) references public.habits (id, user_id) on delete cascade
);

create index log_entries_day_idx on public.log_entries (user_id, day);

-- Items for a day: the top three (positions 1 to 3).
create table public.daily_items (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day        date not null,
  list       text not null default 'top3' check (list in ('top3')),
  position   smallint not null check (position between 1 and 3),
  text       text not null default '' check (char_length(text) <= 120),
  done_at    timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, day, list, position)
);

-- Row rules: own rows only, for every table, plus the authenticator rule.
do $$
declare t text;
begin
  foreach t in array array['habits', 'habit_targets', 'log_entries', 'daily_items'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "%s: read own" on public.%I for select to authenticated using (user_id = (select auth.uid()))', t, t);
    execute format('create policy "%s: add own" on public.%I for insert to authenticated with check (user_id = (select auth.uid()))', t, t);
    execute format('create policy "%s: change own" on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t, t);
    execute format('create policy "%s: authenticator step passed" on public.%I as restrictive for all to authenticated using ((select public.mfa_satisfied())) with check ((select public.mfa_satisfied()))', t, t);
    -- Nothing is ever deleted by the app, and only the listed columns can change.
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert on public.%I to authenticated', t);
  end loop;
end $$;

grant update (name, time_of_day, sort, retired_on) on public.habits to authenticated;
grant update (target) on public.habit_targets to authenticated;
grant update (undone_at) on public.log_entries to authenticated;
grant update (text, done_at, updated_at) on public.daily_items to authenticated;

-- The calendar day in Mountain Time, as the app counts days.
create function public.app_today()
returns date
language sql
stable
set search_path = ''
as $$ select (now() at time zone 'America/Denver')::date $$;

grant execute on function public.app_today() to authenticated;

-- History guards. A signed-in person, even calling the database directly, can only change
-- today (and set targets from today on). Past days are fixed. Server code with the secret key
-- (later, the Claude tools) and the database owner are not limited by these, so a deliberate
-- repair stays possible.
create function public.guard_history()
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

  elsif tg_table_name = 'habit_targets' then
    if new.effective_from < today or (tg_op = 'UPDATE' and old.effective_from < today) then
      raise exception 'Targets for past days cannot change';
    end if;

  elsif tg_table_name = 'log_entries' then
    if tg_op = 'INSERT' then
      if new.day <> today then
        raise exception 'Only today can be logged';
      end if;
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

  elsif tg_table_name = 'daily_items' then
    if new.day <> today or (tg_op = 'UPDATE' and old.day <> today) then
      raise exception 'Only today''s items can change';
    end if;
  end if;

  return new;
end;
$$;

create trigger habits_guard before insert or update on public.habits
  for each row execute function public.guard_history();
create trigger habit_targets_guard before insert or update on public.habit_targets
  for each row execute function public.guard_history();
create trigger log_entries_guard before insert or update on public.log_entries
  for each row execute function public.guard_history();
create trigger daily_items_guard before insert or update on public.daily_items
  for each row execute function public.guard_history();
