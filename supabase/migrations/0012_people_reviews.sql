-- Ember 0012: reach-outs and the weekly review (Sprint 3.5)
-- Apply in Supabase: SQL Editor > New query > paste this file > Run.
--
-- * People to stay in touch with: a name, how (call, text, visit...) and how often. Each reach-out
--   is logged (and can be undone the same day), and resets that person's clock. A person can be
--   snoozed for a week, changed, or removed; their reach-outs stay.
-- * Weekly reviews: one per week (Monday to Sunday), written from that Sunday until the next
--   Saturday: what went well, what was hard, one thing to try, and a 1–10 rating per life area.
--   After that it's kept as it was.
-- * Settings: the life areas used in the review (names and order).

create table public.people (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name          text not null check (char_length(trim(name)) between 1 and 40),
  how           text not null default '' check (char_length(how) <= 20),
  every_days    smallint not null default 14 check (every_days between 1 and 365),
  snoozed_until date,
  sort          integer not null default 0,
  added_on      date not null default current_date,
  removed_at    timestamptz,
  created_at    timestamptz not null default now()
);

create index people_user on public.people (user_id);

alter table public.people enable row level security;
create policy "people: read own" on public.people for select to authenticated using (user_id = (select auth.uid()));
create policy "people: add own" on public.people for insert to authenticated with check (user_id = (select auth.uid()));
create policy "people: change own" on public.people for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "people: authenticator step passed" on public.people as restrictive for all to authenticated
  using ((select public.mfa_satisfied())) with check ((select public.mfa_satisfied()));
revoke all on public.people from anon, authenticated;
grant select, insert on public.people to authenticated;
grant update (name, how, every_days, snoozed_until, sort, removed_at) on public.people to authenticated;

create function public.guard_people()
returns trigger
language plpgsql
set search_path = ''
as $$
declare today date := public.app_today(); n int;
begin
  if current_user <> 'authenticated' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.added_on := today;
    new.removed_at := null;
    new.snoozed_until := null;
    new.created_at := now();
    select count(*) into n from public.people p where p.user_id = new.user_id and p.removed_at is null;
    if n >= 40 then
      raise exception 'Ember keeps up to 40 people';
    end if;
  else
    if old.removed_at is not null then
      raise exception 'A removed person stays removed';
    end if;
  end if;
  if new.snoozed_until is not null and (tg_op = 'INSERT' or new.snoozed_until is distinct from old.snoozed_until)
     and (new.snoozed_until < today or new.snoozed_until > today + 31) then
    raise exception 'A snooze is up to a month from today';
  end if;
  return new;
end;
$$;

create trigger people_guard before insert or update on public.people
  for each row execute function public.guard_people();

-- Reach-outs: one row each time; the newest not undone is the person's last contact.
create table public.reach_outs (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  person_id  uuid not null references public.people (id) on delete cascade,
  day        date not null,
  logged_at  timestamptz not null default now(),
  undone_at  timestamptz,
  client_id  uuid
);

create index reach_outs_person on public.reach_outs (person_id, day);
create index reach_outs_user_day on public.reach_outs (user_id, day);
create unique index reach_outs_client_id on public.reach_outs (user_id, client_id) where client_id is not null;

alter table public.reach_outs enable row level security;
create policy "reach_outs: read own" on public.reach_outs for select to authenticated using (user_id = (select auth.uid()));
create policy "reach_outs: add own" on public.reach_outs for insert to authenticated with check (user_id = (select auth.uid()));
create policy "reach_outs: change own" on public.reach_outs for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "reach_outs: authenticator step passed" on public.reach_outs as restrictive for all to authenticated
  using ((select public.mfa_satisfied())) with check ((select public.mfa_satisfied()));
revoke all on public.reach_outs from anon, authenticated;
grant select, insert on public.reach_outs to authenticated;
grant update (undone_at) on public.reach_outs to authenticated;

-- As for other logs: a signed-in person logs and undoes today only, for their own person; an undo
-- can't be taken back. A reach-out that reaches Ember after midnight is written by the server.
create function public.guard_reach_outs()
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
    if not exists (select 1 from public.people p where p.id = new.person_id and p.user_id = new.user_id and p.removed_at is null) then
      raise exception 'That person wasn''t found';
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

create trigger reach_outs_guard before insert or update on public.reach_outs
  for each row execute function public.guard_reach_outs();

-- Weekly reviews.
create table public.weekly_reviews (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  week_start  date not null check (extract(isodow from week_start) = 1),
  went_well   text not null default '' check (char_length(went_well) <= 1000),
  hard        text not null default '' check (char_length(hard) <= 1000),
  try_next    text not null default '' check (char_length(try_next) <= 280),
  -- Life area name to a rating of 1 to 10 (checked below).
  ratings     jsonb not null default '{}'::jsonb check (jsonb_typeof(ratings) = 'object'),
  saved_at    timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, week_start)
);

alter table public.weekly_reviews enable row level security;
create policy "weekly_reviews: read own" on public.weekly_reviews for select to authenticated using (user_id = (select auth.uid()));
create policy "weekly_reviews: add own" on public.weekly_reviews for insert to authenticated with check (user_id = (select auth.uid()));
create policy "weekly_reviews: change own" on public.weekly_reviews for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "weekly_reviews: authenticator step passed" on public.weekly_reviews as restrictive for all to authenticated
  using ((select public.mfa_satisfied())) with check ((select public.mfa_satisfied()));
revoke all on public.weekly_reviews from anon, authenticated;
grant select, insert on public.weekly_reviews to authenticated;
grant update (went_well, hard, try_next, ratings, updated_at) on public.weekly_reviews to authenticated;

-- A week's review can be written from its Sunday until the Saturday after; then it's kept as it was.
create function public.guard_reviews()
returns trigger
language plpgsql
set search_path = ''
as $$
declare today date := public.app_today(); k text; v jsonb;
begin
  if current_user <> 'authenticated' then
    return new;
  end if;
  if today < new.week_start + 6 or today > new.week_start + 12
     or (tg_op = 'UPDATE' and (today < old.week_start + 6 or today > old.week_start + 12)) then
    raise exception 'A week''s review is written from its Sunday to the Saturday after';
  end if;
  if (select count(*) from jsonb_object_keys(new.ratings)) > 12 then
    raise exception 'Too many life areas';
  end if;
  for k, v in select * from jsonb_each(new.ratings) loop
    if char_length(trim(k)) not between 1 and 30 or jsonb_typeof(v) <> 'number' or (v::text)::numeric not in (1, 2, 3, 4, 5, 6, 7, 8, 9, 10) then
      raise exception 'Each life area is rated 1 to 10';
    end if;
  end loop;
  if tg_op = 'INSERT' then
    new.saved_at := now();
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger weekly_reviews_guard before insert or update on public.weekly_reviews
  for each row execute function public.guard_reviews();

-- Settings: the life areas used in the review.
alter table public.settings drop constraint settings_key_check;
alter table public.settings add constraint settings_key_check check (key in ('streaks', 'habit_goals_on_today', 'life_areas'));
