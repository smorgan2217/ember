-- Ember 0004: check-ins, gratitude, day summaries and streak choices (Sprint 1.4)
-- Apply in Supabase: SQL Editor > New query > paste this file > Run.

-- Gratitude is a habit too, so its "entries a day" target is dated like the water goal.
alter table public.habits drop constraint habits_card_check;
alter table public.habits add constraint habits_card_check check (card in ('water', 'supplements', 'gratitude'));
create unique index habits_one_gratitude on public.habits (user_id) where card = 'gratitude';

-- Gratitude entries live with the top three as items of the day (up to 10 a day).
alter table public.daily_items drop constraint daily_items_list_check;
alter table public.daily_items add constraint daily_items_list_check check (list in ('top3', 'gratitude'));
alter table public.daily_items drop constraint daily_items_position_check;
alter table public.daily_items add constraint daily_items_position_check
  check (position between 1 and 10 and (list <> 'top3' or position <= 3));

-- Check-ins: one per part of the day, mood 1 (Rough) to 5 (Great), with an optional note.
create table public.checkins (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day        date not null,
  part       text not null check (part in ('morning', 'afternoon', 'evening')),
  mood       smallint not null check (mood between 1 and 5),
  note       text not null default '' check (char_length(note) <= 280),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, day, part)
);

-- Day summaries: one row per habit group per closed day, written once by the server
-- (with the secret key) from the raw logs and the targets in force that day. People can read
-- their own; nobody signed in can write them. `key` is the group: water, supplements,
-- gratitude, checkin, top3; the row with key 'day' marks the day as summarized.
create table public.day_summaries (
  user_id    uuid not null references auth.users (id) on delete cascade,
  day        date not null,
  key        text not null check (key in ('day', 'water', 'supplements', 'gratitude', 'checkin', 'top3')),
  value      numeric not null default 0,
  target     numeric not null default 0,
  met        boolean not null default false,
  written_at timestamptz not null default now(),
  primary key (user_id, day, key)
);

-- Settings that aren't targets, dated from when they take effect. First one: which three
-- streaks show (value is a JSON list of keys).
create table public.settings (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  key            text not null check (key in ('streaks')),
  value          jsonb not null,
  effective_from date not null,
  created_at     timestamptz not null default now(),
  unique (user_id, key, effective_from)
);

-- Row rules and the authenticator rule.
alter table public.checkins enable row level security;
create policy "checkins: read own" on public.checkins for select to authenticated using (user_id = (select auth.uid()));
create policy "checkins: add own" on public.checkins for insert to authenticated with check (user_id = (select auth.uid()));
create policy "checkins: change own" on public.checkins for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "checkins: authenticator step passed" on public.checkins as restrictive for all to authenticated
  using ((select public.mfa_satisfied())) with check ((select public.mfa_satisfied()));
revoke all on public.checkins from anon, authenticated;
grant select, insert on public.checkins to authenticated;
grant update (mood, note, updated_at) on public.checkins to authenticated;

alter table public.day_summaries enable row level security;
create policy "day_summaries: read own" on public.day_summaries for select to authenticated using (user_id = (select auth.uid()));
create policy "day_summaries: authenticator step passed" on public.day_summaries as restrictive for all to authenticated
  using ((select public.mfa_satisfied())) with check ((select public.mfa_satisfied()));
revoke all on public.day_summaries from anon, authenticated;
grant select on public.day_summaries to authenticated;

alter table public.settings enable row level security;
create policy "settings: read own" on public.settings for select to authenticated using (user_id = (select auth.uid()));
create policy "settings: add own" on public.settings for insert to authenticated with check (user_id = (select auth.uid()));
create policy "settings: change own" on public.settings for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "settings: authenticator step passed" on public.settings as restrictive for all to authenticated
  using ((select public.mfa_satisfied())) with check ((select public.mfa_satisfied()));
revoke all on public.settings from anon, authenticated;
grant select, insert on public.settings to authenticated;
grant update (value) on public.settings to authenticated;

-- History guards for the new tables: only today's check-ins change, and settings take effect
-- from today on (same rules as 0003).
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

create trigger checkins_guard before insert or update on public.checkins
  for each row execute function public.guard_history();
create trigger settings_guard before insert or update on public.settings
  for each row execute function public.guard_history();

-- Swaps two of today's top-three slots in one step, so a failure can't leave one item twice.
-- Runs as the caller: row rules and the history guard still apply.
create function public.swap_top3(a smallint, b smallint)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare today date := public.app_today();
begin
  if a = b or a not between 1 and 3 or b not between 1 and 3 then
    return;
  end if;
  insert into public.daily_items (day, list, position, text)
    select today, 'top3', p, '' from unnest(array[a, b]) as p
    on conflict (user_id, day, list, position) do nothing;
  update public.daily_items d
     set text = o.text, done_at = o.done_at, updated_at = now()
    from public.daily_items o
   where d.user_id = (select auth.uid()) and o.user_id = d.user_id
     and d.day = today and o.day = today and d.list = 'top3' and o.list = 'top3'
     and ((d.position = a and o.position = b) or (d.position = b and o.position = a));
end;
$$;

revoke all on function public.swap_top3(smallint, smallint) from public, anon;
grant execute on function public.swap_top3(smallint, smallint) to authenticated;
