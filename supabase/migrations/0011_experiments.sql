-- Ember 0011: workout experiments (Sprint 3.4)
-- Apply in Supabase: SQL Editor > New query > paste this file > Run.
--
-- * Experiments: an idea bank (up to 15 ideas, each with a name, the want behind it and a rough
--   plan), one 7-day experiment running at a time, and finished ones (kept, tweaked or dropped)
--   kept as they were, with the lesson learned.
-- * Sessions: one rating of 1 to 10 a day, with an optional note, logged on the day, on the run's
--   7 days (up to the day it finished, if sooner). A session that reaches Ember after midnight is
--   written by the server, as with other late taps.

create table public.experiments (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title         text not null check (char_length(trim(title)) between 1 and 80),
  why           text not null default '' check (char_length(why) <= 200),
  plan          text not null default '' check (char_length(plan) <= 300),
  status        text not null default 'idea' check (status in ('idea', 'running', 'kept', 'tweaked', 'dropped')),
  start_day     date,
  end_day       date,
  lesson        text not null default '' check (char_length(lesson) <= 200),
  -- For a tweaked experiment: the one change for its next run.
  change        text not null default '' check (char_length(change) <= 120),
  -- A tweak's run points back to the experiment it tweaks.
  parent_id     uuid references public.experiments (id) on delete set null,
  -- A kept experiment's new habit.
  kept_habit_id uuid references public.habits (id) on delete set null,
  removed_at    timestamptz,
  created_at    timestamptz not null default now(),
  check ((status = 'idea') = (start_day is null)),
  check ((status in ('kept', 'tweaked', 'dropped')) = (end_day is not null)),
  check (end_day is null or end_day >= start_day)
);

create index experiments_user on public.experiments (user_id, status);
create unique index experiments_one_running on public.experiments (user_id) where status = 'running';
-- A tweaked experiment is followed by one new run.
create unique index experiments_one_follow_up on public.experiments (parent_id) where parent_id is not null;

alter table public.experiments enable row level security;
create policy "experiments: read own" on public.experiments for select to authenticated using (user_id = (select auth.uid()));
create policy "experiments: add own" on public.experiments for insert to authenticated with check (user_id = (select auth.uid()));
create policy "experiments: change own" on public.experiments for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "experiments: authenticator step passed" on public.experiments as restrictive for all to authenticated
  using ((select public.mfa_satisfied())) with check ((select public.mfa_satisfied()));
revoke all on public.experiments from anon, authenticated;
grant select, insert on public.experiments to authenticated;
grant update (title, why, plan, status, lesson, change, kept_habit_id, removed_at) on public.experiments to authenticated;

-- An idea can be started (today), changed or removed. A running experiment can be changed, and
-- finished: kept or tweaked from its 7th day, dropped at any time. A finished one is kept as it was.
create function public.guard_experiments()
returns trigger
language plpgsql
set search_path = ''
as $$
declare today date := public.app_today(); n int;
begin
  if current_user <> 'authenticated' then
    return new;
  end if;
  if new.kept_habit_id is not null and (tg_op = 'INSERT' or new.kept_habit_id is distinct from old.kept_habit_id)
     and not exists (select 1 from public.habits h where h.id = new.kept_habit_id and h.user_id = new.user_id) then
    raise exception 'That habit wasn''t found';
  end if;
  if new.parent_id is not null and tg_op = 'INSERT'
     and not exists (select 1 from public.experiments p where p.id = new.parent_id and p.user_id = new.user_id and p.status = 'tweaked') then
    raise exception 'A new run can only follow a tweaked experiment';
  end if;

  if tg_op = 'INSERT' then
    new.created_at := now();
    new.removed_at := null;
    new.lesson := '';
    new.change := '';
    new.kept_habit_id := null;
    new.end_day := null;
    if new.status = 'idea' then
      new.start_day := null;
      select count(*) into n from public.experiments e where e.user_id = new.user_id and e.status = 'idea' and e.removed_at is null;
      if n >= 15 then
        raise exception 'The idea bank holds 15 ideas';
      end if;
    elsif new.status = 'running' then
      new.start_day := today;
    else
      raise exception 'A new experiment starts as an idea or running';
    end if;
    return new;
  end if;

  -- Updates.
  if old.status in ('kept', 'tweaked', 'dropped') then
    raise exception 'A finished experiment is kept as it was';
  end if;
  if old.removed_at is not null then
    raise exception 'A removed idea stays removed';
  end if;
  if new.removed_at is not null and (old.status <> 'idea' or new.status <> 'idea') then
    raise exception 'Only an idea can be removed';
  end if;
  if new.status is distinct from old.status then
    if old.status = 'idea' and new.status = 'running' then
      new.start_day := today;
    elsif old.status = 'running' and new.status in ('kept', 'tweaked') then
      if today < old.start_day + 6 then
        raise exception 'Keep or tweak comes on day 7';
      end if;
      new.end_day := today;
    elsif old.status = 'running' and new.status = 'dropped' then
      new.end_day := today;
    else
      raise exception 'That change of status isn''t allowed';
    end if;
  end if;
  if new.status <> 'tweaked' then
    new.change := old.change;
  end if;
  if new.status not in ('kept', 'tweaked', 'dropped') then
    new.lesson := old.lesson;
  end if;
  if new.status <> 'kept' then
    new.kept_habit_id := old.kept_habit_id;
  end if;
  return new;
end;
$$;

create trigger experiments_guard before insert or update on public.experiments
  for each row execute function public.guard_experiments();

-- Sessions: one rating a day counts (the newest not undone).
create table public.experiment_sessions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  experiment_id uuid not null references public.experiments (id) on delete cascade,
  day           date not null,
  enjoyment     smallint not null check (enjoyment between 1 and 10),
  note          text not null default '' check (char_length(note) <= 200),
  logged_at     timestamptz not null default now(),
  undone_at     timestamptz,
  client_id     uuid
);

create index experiment_sessions_exp on public.experiment_sessions (experiment_id, day);
create unique index experiment_sessions_client_id on public.experiment_sessions (user_id, client_id) where client_id is not null;

alter table public.experiment_sessions enable row level security;
create policy "experiment_sessions: read own" on public.experiment_sessions for select to authenticated using (user_id = (select auth.uid()));
create policy "experiment_sessions: add own" on public.experiment_sessions for insert to authenticated with check (user_id = (select auth.uid()));
create policy "experiment_sessions: change own" on public.experiment_sessions for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "experiment_sessions: authenticator step passed" on public.experiment_sessions as restrictive for all to authenticated
  using ((select public.mfa_satisfied())) with check ((select public.mfa_satisfied()));
revoke all on public.experiment_sessions from anon, authenticated;
grant select, insert on public.experiment_sessions to authenticated;
grant update (undone_at) on public.experiment_sessions to authenticated;

-- The days a session can be on: the run's 7 days, up to the day it finished if that was sooner.
-- A signed-in person logs and undoes today only, within those days; past days stay as they were.
create function public.guard_sessions()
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
    if not exists (select 1 from public.experiments e where e.id = new.experiment_id and e.user_id = new.user_id
                   and e.status <> 'idea' and today between e.start_day and least(e.start_day + 6, coalesce(e.end_day, e.start_day + 6))) then
      raise exception 'Sessions are logged on the experiment''s days';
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

create trigger experiment_sessions_guard before insert or update on public.experiment_sessions
  for each row execute function public.guard_sessions();

-- Tweak in one step: the run finishes as tweaked with its change, and the next 7 days start today
-- with the change added to the plan. Either both happen or neither does. Runs as the signed-in
-- person, so the row rules and guards above apply.
create function public.tweak_experiment(run_id uuid, lesson_text text, change_text text)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare r public.experiments; next_id uuid;
begin
  update public.experiments set status = 'tweaked', lesson = lesson_text, change = change_text
    where id = run_id and user_id = (select auth.uid()) and status = 'running'
    returning * into r;
  if r.id is null then
    raise exception 'That experiment isn''t running';
  end if;
  insert into public.experiments (title, why, plan, status, parent_id)
    values (r.title, r.why, left(trim(case when r.plan = '' then '' else r.plan || ' ' end || 'Change: ' || change_text), 300), 'running', r.id)
    returning id into next_id;
  return next_id;
end;
$$;
revoke all on function public.tweak_experiment(uuid, text, text) from public;
grant execute on function public.tweak_experiment(uuid, text, text) to authenticated;
