-- Ember 0006: calendar feeds and their events (Sprint 2.1)
-- Apply in Supabase: SQL Editor > New query > paste this file > Run.

-- A calendar feed someone subscribes to in Settings (any standard calendar link). People add,
-- rename, recolour, pause and remove their own feeds; the server records how fetching went.
create table public.calendar_feeds (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name            text not null check (char_length(name) between 1 and 40),
  url             text not null check (char_length(url) between 8 and 2000 and url ~* '^(https?|webcals?)://'),
  color           text not null default 'orange' check (color in ('orange', 'blue', 'green', 'amber', 'violet', 'rose')),
  shows_on        text not null default 'today' check (shows_on in ('today', 'week')),
  kids_days       boolean not null default false,
  paused          boolean not null default false,
  removed_at      timestamptz,
  last_fetched_at timestamptz,
  refreshing_until timestamptz, -- one refresh at a time: a refresh claims the feed until then
  fail_count      integer not null default 0,
  last_error      text,
  created_at      timestamptz not null default now(),
  unique (id, user_id)
);
create index calendar_feeds_user_idx on public.calendar_feeds (user_id) where removed_at is null;

-- Events: a copy of each feed's events for a window around today (a cache, refreshed from the
-- feed), and from Sprint 2.2 the person's own Life events. People can read their own; only the
-- server writes feed events, so nobody can edit them. Days are Mountain Time; end_day is the
-- last day the event touches (inclusive).
create table public.events (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  source     text not null check (source in ('feed', 'life')),
  feed_id    uuid,
  uid        text not null check (char_length(uid) <= 1000),
  title      text not null default '' check (char_length(title) <= 300),
  location   text not null default '' check (char_length(location) <= 300),
  all_day    boolean not null default false,
  starts_at  timestamptz not null,
  ends_at    timestamptz not null,
  start_day  date not null,
  end_day    date not null,
  updated_at timestamptz not null default now(),
  run_id     uuid, -- the refresh that last wrote this copy; rows from older runs are cleared
  foreign key (feed_id, user_id) references public.calendar_feeds (id, user_id) on delete cascade,
  check ((source = 'feed') = (feed_id is not null)),
  check (end_day >= start_day and ends_at >= starts_at),
  unique (user_id, feed_id, uid)
);
create index events_user_days_idx on public.events (user_id, start_day, end_day);
-- Life events (Sprint 2.2) have no feed, so they get their own one-per-UID rule.
create unique index events_life_uid on public.events (user_id, uid) where source = 'life';

alter table public.calendar_feeds enable row level security;
create policy "calendar_feeds: read own" on public.calendar_feeds for select to authenticated using (user_id = (select auth.uid()));
create policy "calendar_feeds: add own" on public.calendar_feeds for insert to authenticated with check (user_id = (select auth.uid()));
create policy "calendar_feeds: change own" on public.calendar_feeds for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "calendar_feeds: authenticator step passed" on public.calendar_feeds as restrictive for all to authenticated
  using ((select public.mfa_satisfied())) with check ((select public.mfa_satisfied()));
revoke all on public.calendar_feeds from anon, authenticated;
grant select on public.calendar_feeds to authenticated;
grant insert (name, url, color, shows_on, kids_days) on public.calendar_feeds to authenticated;
grant update (name, url, color, shows_on, kids_days, paused, removed_at) on public.calendar_feeds to authenticated;

alter table public.events enable row level security;
create policy "events: read own" on public.events for select to authenticated using (user_id = (select auth.uid()));
create policy "events: authenticator step passed" on public.events as restrictive for all to authenticated
  using ((select public.mfa_satisfied())) with check ((select public.mfa_satisfied()));
revoke all on public.events from anon, authenticated;
grant select on public.events to authenticated;

-- A removed feed stays removed (its events are cleared by the server).
create or replace function public.guard_feed()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user = 'authenticated' and old.removed_at is not null and new.removed_at is distinct from old.removed_at then
    raise exception 'A removed calendar stays removed';
  end if;
  return new;
end;
$$;
create trigger calendar_feeds_guard before update on public.calendar_feeds
  for each row execute function public.guard_feed();
