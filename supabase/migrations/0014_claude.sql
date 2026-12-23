-- Ember 0014: Claude (Sprint 4.2)
-- Apply in Supabase: SQL Editor > New query > paste this file > Run.
--
-- * claude_messages: the dashboard chat (the last 20 go to Claude with each message).
-- * claude_memory: short notes Claude keeps between conversations (the Memory tab).
-- * claude_actions: every tool call any Claude made, with its inputs and result. Added only; an
--   undo is marked, never erased.
-- * claude_proposals: Claude's suggestions (an experiment, goal or reach-out). Nothing changes
--   until the person accepts one.
-- * claude_usage: what each chat message cost, for the monthly spend cap.
-- * profiles.claude_cap_cents: each person's monthly cap, set by the admin (default $10).
-- * log_entries.source now records who made an entry (the app, the dashboard Claude, the Claude
--   app or Duet), as ARCHITECTURE describes.

create table public.claude_messages (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  role       text not null check (role in ('user', 'assistant')),
  content    text not null check (char_length(content) <= 8000),
  -- What Claude did while answering: [{ "action_id", "text", "undoable" }].
  receipts   jsonb not null default '[]'::jsonb check (jsonb_typeof(receipts) = 'array'),
  -- Suggestion cards shown under the message: [proposal id, ...].
  proposals  jsonb not null default '[]'::jsonb check (jsonb_typeof(proposals) = 'array'),
  created_at timestamptz not null default now()
);
create index claude_messages_user on public.claude_messages (user_id, created_at desc);

create table public.claude_memory (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  note       text not null check (char_length(trim(note)) between 1 and 200),
  added_by   text not null default 'user' check (added_by in ('user', 'claude_dashboard', 'claude_app', 'duet')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  removed_at timestamptz
);
create index claude_memory_user on public.claude_memory (user_id, created_at desc);

create table public.claude_actions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  source     text not null check (source in ('claude_dashboard', 'claude_app', 'duet')),
  tool       text not null check (char_length(tool) <= 40),
  input      jsonb not null default '{}'::jsonb,
  result     jsonb not null default '{}'::jsonb,
  ok         boolean not null,
  summary    text not null default '' check (char_length(summary) <= 200),
  -- The taps that take this action back, if it can be undone (same day only).
  undo       jsonb,
  day        date not null default public.app_today(),
  undone_at  timestamptz,
  created_at timestamptz not null default now()
);
create index claude_actions_user on public.claude_actions (user_id, created_at desc);

create table public.claude_proposals (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind       text not null check (kind in ('experiment', 'goal', 'reach_out')),
  payload    jsonb not null check (jsonb_typeof(payload) = 'object'),
  status     text not null default 'open' check (status in ('open', 'accepted', 'dismissed')),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index claude_proposals_user on public.claude_proposals (user_id, created_at desc);

create table public.claude_usage (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  model         text not null check (char_length(model) <= 60),
  input_tokens  integer not null check (input_tokens >= 0),
  output_tokens integer not null check (output_tokens >= 0),
  cost_cents    numeric(10, 4) not null check (cost_cents >= 0),
  created_at    timestamptz not null default now()
);
create index claude_usage_user on public.claude_usage (user_id, created_at desc);

-- Row rules and the authenticator rule on all five.
do $$
declare t text;
begin
  foreach t in array array['claude_messages', 'claude_memory', 'claude_actions', 'claude_proposals', 'claude_usage'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "%s: read own" on public.%I for select to authenticated using (user_id = (select auth.uid()))', t, t);
    execute format('create policy "%s: add own" on public.%I for insert to authenticated with check (user_id = (select auth.uid()))', t, t);
    execute format('create policy "%s: change own" on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t, t);
    execute format('create policy "%s: authenticator step passed" on public.%I as restrictive for all to authenticated using ((select public.mfa_satisfied())) with check ((select public.mfa_satisfied()))', t, t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert on public.%I to authenticated', t);
  end loop;
end $$;
grant update (note, updated_at, removed_at) on public.claude_memory to authenticated;
grant update (undone_at) on public.claude_actions to authenticated;
grant update (status, decided_at) on public.claude_proposals to authenticated;

-- Times are set by the database; an undo, a removal or a decision is final.
create function public.guard_claude()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user <> 'authenticated' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.created_at := now();
    if tg_table_name = 'claude_actions' then
      new.day := public.app_today();
      new.undone_at := null;
    elsif tg_table_name = 'claude_memory' then
      new.updated_at := now();
      new.removed_at := null;
    elsif tg_table_name = 'claude_proposals' then
      new.status := 'open';
      new.decided_at := null;
    end if;
    return new;
  end if;
  if tg_table_name = 'claude_actions' then
    if old.undone_at is not null then
      raise exception 'An undo cannot be taken back';
    end if;
    if old.undo is null then
      raise exception 'That action can''t be undone';
    end if;
    if old.day <> public.app_today() then
      raise exception 'Only today''s actions can be undone';
    end if;
    new.undone_at := now();
  elsif tg_table_name = 'claude_memory' then
    if old.removed_at is not null then
      raise exception 'A removed note stays removed';
    end if;
    new.updated_at := now();
  elsif tg_table_name = 'claude_proposals' then
    if old.status <> 'open' then
      raise exception 'That suggestion was already decided';
    end if;
    if new.status = 'open' then
      raise exception 'Accept or dismiss it';
    end if;
    new.decided_at := now();
  end if;
  return new;
end;
$$;

create trigger claude_actions_guard before insert or update on public.claude_actions for each row execute function public.guard_claude();
create trigger claude_memory_guard before insert or update on public.claude_memory for each row execute function public.guard_claude();
create trigger claude_proposals_guard before insert or update on public.claude_proposals for each row execute function public.guard_claude();
create trigger claude_messages_guard before insert on public.claude_messages for each row execute function public.guard_claude();
create trigger claude_usage_guard before insert on public.claude_usage for each row execute function public.guard_claude();

-- Each person's monthly cap, in cents (set by the admin with the secret key; default $10).
alter table public.profiles add column claude_cap_cents integer not null default 1000 check (claude_cap_cents between 0 and 100000);

-- log_entries: keep who made an entry (the app unless one of the Claudes says so).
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
      if new.source is null or new.source not in ('app', 'claude_dashboard', 'claude_app', 'duet') then
        new.source := 'app';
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

  elsif tg_table_name in ('daily_items', 'checkins') then
    if new.day <> today or (tg_op = 'UPDATE' and old.day <> today) then
      raise exception 'Only today can change';
    end if;
  end if;

  return new;
end;
$$;
