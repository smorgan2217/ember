-- Database rule tests. Run with supabase/tests/run.sh. Every check raises on failure.
\set ON_ERROR_STOP on

do $$
declare
  admin_id uuid := gen_random_uuid();
  friend_id uuid := gen_random_uuid();
  n int;
begin
  -- 1. The first account (the admin) can be created without an invite.
  insert into auth.users (id, email, raw_user_meta_data) values (admin_id, 'Admin@Example.com', '{"first_name":"Ada"}');
  select count(*) into n from public.profiles where user_id = admin_id and email = 'admin@example.com' and first_name = 'Ada';
  if n <> 1 then raise exception 'FAIL 1: first account should get a profile'; end if;

  -- 2. Any later account without an accepted invite is refused.
  begin
    insert into auth.users (email) values ('stranger@example.com');
    raise exception 'FAIL 2: stranger got an account';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;

  -- 3. A pending (not yet accepted) invite is not enough.
  insert into public.invites (email, token_hash, expires_at) values ('friend@example.com', 'h1', now() + interval '7 days');
  begin
    insert into auth.users (email) values ('friend@example.com');
    raise exception 'FAIL 3: pending invite allowed an account';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;

  -- 4. Once accepted, the account can be created.
  update public.invites set accepted_at = now() where token_hash = 'h1';
  insert into auth.users (id, email) values (friend_id, 'friend@example.com');
  select count(*) into n from public.profiles where user_id = friend_id;
  if n <> 1 then raise exception 'FAIL 4: invited friend should get a profile'; end if;

  -- 5. A cancelled-after-acceptance invite does not let a second account through.
  update public.invites set revoked_at = now() where token_hash = 'h1';
  begin
    insert into auth.users (email) values ('FRIEND@example.com ');
    raise exception 'FAIL 5: revoked invite allowed an account';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  when unique_violation then null; -- also acceptable: the address already has a profile
  end;

  perform set_config('test.admin_id', admin_id::text, false);
  perform set_config('test.friend_id', friend_id::text, false);
end $$;

-- As the friend (a signed-in, non-admin user):
set role authenticated;
do $$ begin perform set_config('request.jwt.claim.sub', current_setting('test.friend_id'), false); end $$;

do $$
declare n int;
begin
  -- 6. Sees only their own profile.
  select count(*) into n from public.profiles;
  if n <> 1 then raise exception 'FAIL 6: friend sees % profiles', n; end if;

  -- 7. Cannot see invites at all.
  begin
    perform 1 from public.invites;
    raise exception 'FAIL 7: friend can read invites';
  exception when insufficient_privilege then null;
  end;

  -- 8. Can change their own first name.
  update public.profiles set first_name = 'Sam' where user_id = current_setting('test.friend_id')::uuid;
  select count(*) into n from public.profiles where first_name = 'Sam';
  if n <> 1 then raise exception 'FAIL 8: friend could not set first name'; end if;

  -- 9. Cannot make themselves admin.
  begin
    update public.profiles set is_admin = true where user_id = current_setting('test.friend_id')::uuid;
    raise exception 'FAIL 9: friend made themselves admin';
  exception when insufficient_privilege then null;
  end;

  -- 10. Cannot change someone else's name (the row is invisible, so nothing updates).
  update public.profiles set first_name = 'Hacked' where user_id = current_setting('test.admin_id')::uuid;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL 10: friend changed the admin''s name'; end if;

  -- 11. First names are limited to 40 characters.
  begin
    update public.profiles set first_name = repeat('x', 41) where user_id = current_setting('test.friend_id')::uuid;
    raise exception 'FAIL 11: 41-character name accepted';
  exception when check_violation then null;
  end;

  -- 12. Cannot create or delete profiles directly.
  begin
    insert into public.profiles (user_id, email) values (gen_random_uuid(), 'x@example.com');
    raise exception 'FAIL 12: friend inserted a profile';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;

-- As someone signed out:
set role anon;
do $$ begin perform set_config('request.jwt.claim.sub', '', false); end $$;
do $$
declare n int;
begin
  -- 13. Sees no profiles.
  select count(*) into n from public.profiles;
  if n <> 0 then raise exception 'FAIL 13: signed-out visitor sees profiles'; end if;
end $$;
reset role;

-- Authenticator app (migration 0002)
insert into auth.mfa_factors (user_id, status) values (current_setting('test.friend_id')::uuid, 'verified');
set role authenticated;
do $$ begin perform set_config('request.jwt.claim.sub', current_setting('test.friend_id'), false); end $$;

do $$
declare n int;
begin
  -- 14. With an authenticator on, a session that skipped it sees nothing.
  perform set_config('request.jwt.claim.aal', 'aal1', false);
  select count(*) into n from public.profiles;
  if n <> 0 then raise exception 'FAIL 14: aal1 session sees data despite authenticator'; end if;

  -- 15. ...and cannot change anything.
  update public.profiles set first_name = 'Skip' where user_id = current_setting('test.friend_id')::uuid;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL 15: aal1 session changed data despite authenticator'; end if;

  -- 16. After the authenticator step, their own data is back.
  perform set_config('request.jwt.claim.aal', 'aal2', false);
  select count(*) into n from public.profiles;
  if n <> 1 then raise exception 'FAIL 16: aal2 session should see own profile'; end if;
end $$;
reset role;

-- 17. Someone without an authenticator is unaffected at aal1.
set role authenticated;
do $$
declare n int;
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.admin_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal1', false);
  select count(*) into n from public.profiles;
  if n <> 1 then raise exception 'FAIL 17: user without authenticator lost access'; end if;
end $$;
reset role;

-- 18. Every table with row-level security has the authenticator rule (invites is deliberately closed to everyone).
do $$
declare missing text;
begin
  select string_agg(t.tablename, ', ') into missing
  from pg_tables t
  where t.schemaname = 'public' and t.rowsecurity and t.tablename <> 'invites'
    and not exists (
      select 1 from pg_policies p
      where p.schemaname = 'public' and p.tablename = t.tablename
        and p.permissive = 'RESTRICTIVE' and p.cmd = 'ALL' and p.qual like '%mfa_satisfied%'
    );
  if missing is not null then raise exception 'FAIL 18: tables without the authenticator rule: %', missing; end if;
end $$;

-- Logging tables (migration 0003). Each person is at the authenticator level they need.
-- Past rows are added first as the database owner (the history guards don't limit the owner).
do $$
declare w uuid;
begin
  insert into public.habits (user_id, card, kind, name, active_from)
    values (current_setting('test.admin_id')::uuid, 'water', 'count', 'Water', public.app_today() - 30) returning id into w;
  insert into public.habit_targets (user_id, habit_id, target, effective_from)
    values (current_setting('test.admin_id')::uuid, w, 8, public.app_today() - 30);
  insert into public.log_entries (user_id, habit_id, day)
    values (current_setting('test.admin_id')::uuid, w, public.app_today() - 1);
  insert into public.daily_items (user_id, day, position, text)
    values (current_setting('test.admin_id')::uuid, public.app_today() - 1, 1, 'Yesterday');
  perform set_config('test.admin_water', w::text, false);
end $$;

set role authenticated;
do $$
declare
  w uuid := current_setting('test.admin_water')::uuid; s1 uuid; n int; src text;
begin
  -- As the admin (no authenticator): add a supplement, set a new goal, log, undo.
  perform set_config('request.jwt.claim.sub', current_setting('test.admin_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal1', false);
  insert into public.habits (card, kind, name, time_of_day, active_from) values ('supplements', 'yesno', 'Vitamin D', 'morning', '2020-01-01') returning id into s1;
  insert into public.habit_targets (habit_id, target, effective_from) values (w, 10, public.app_today());
  insert into public.log_entries (habit_id, day, source, logged_at) values (w, public.app_today(), 'forged', '2001-01-01'), (w, public.app_today(), 'app', now()), (s1, public.app_today(), 'app', now());
  update public.log_entries set undone_at = now()
    where id = (select id from public.log_entries where habit_id = w and day = public.app_today() limit 1);
  insert into public.daily_items (day, position, text) values (public.app_today(), 1, 'Plan the week');

  -- 19. History stays: both targets are kept; the undone entry is still there, marked.
  select count(*) into n from public.habit_targets where habit_id = w;
  if n <> 2 then raise exception 'FAIL 19: both water targets should be kept'; end if;
  select count(*) into n from public.log_entries where habit_id = w and day = public.app_today() and undone_at is null;
  if n <> 1 then raise exception 'FAIL 19b: one of today''s water entries should remain active'; end if;

  -- 20. A second water habit for the same person is refused.
  begin
    insert into public.habits (card, kind, name, active_from) values ('water', 'count', 'More water', public.app_today());
    raise exception 'FAIL 20: second water habit allowed';
  exception when unique_violation then null;
  end;

  -- 21. Nothing can be deleted by the app.
  begin
    delete from public.log_entries where habit_id = w;
    raise exception 'FAIL 21: log entries can be deleted';
  exception when insufficient_privilege then null;
  end;

  -- 22. A logged value can't be changed, only undone.
  begin
    update public.log_entries set value = 50 where habit_id = w;
    raise exception 'FAIL 22: log value can be changed';
  exception when insufficient_privilege then null;
  end;

  -- 28. New habits start today, whatever is sent.
  select count(*) into n from public.habits where id = s1 and active_from = public.app_today();
  if n <> 1 then raise exception 'FAIL 28: a new habit should start today'; end if;

  -- 29. Who and when are set by the database, not the caller (since 0014 only the app or one of the Claudes may be named).
  select string_agg(distinct source, ',') into src from public.log_entries where day = public.app_today();
  if src <> 'app' then raise exception 'FAIL 29: source could be chosen by the caller (%)', src; end if;
  select count(*) into n from public.log_entries where day = public.app_today() and logged_at < now() - interval '1 minute';
  if n <> 0 then raise exception 'FAIL 29b: logged_at could be backdated'; end if;

  -- 30. Past targets can't change, and none can be added for a past day.
  begin
    update public.habit_targets set target = 3 where habit_id = w and effective_from < public.app_today();
    raise exception 'FAIL 30: a past target was changed';
  exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if;
  end;
  begin
    insert into public.habit_targets (habit_id, target, effective_from) values (w, 3, public.app_today() - 5);
    raise exception 'FAIL 30b: a target was added for a past day';
  exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if;
  end;

  -- 31. A habit can't be removed from a past day, and a removal stays.
  begin
    update public.habits set retired_on = public.app_today() - 3 where id = w;
    raise exception 'FAIL 31: a habit was removed from a past day';
  exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if;
  end;
  update public.habits set retired_on = public.app_today() where id = s1;
  begin
    update public.habits set retired_on = null where id = s1;
    raise exception 'FAIL 31b: a removal was undone';
  exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if;
  end;

  -- 32. Past days can't be logged, undone or edited.
  begin
    insert into public.log_entries (habit_id, day) values (w, public.app_today() - 2);
    raise exception 'FAIL 32: a past day was logged';
  exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if;
  end;
  begin
    update public.log_entries set undone_at = now() where habit_id = w and day < public.app_today();
    raise exception 'FAIL 32b: a past entry was undone';
  exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if;
  end;
  begin
    update public.daily_items set text = 'Rewritten' where day < public.app_today();
    raise exception 'FAIL 32c: a past item was edited';
  exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if;
  end;

  -- 33. An undo can't be taken back.
  begin
    update public.log_entries set undone_at = null where habit_id = w and undone_at is not null;
    raise exception 'FAIL 33: an undo was taken back';
  exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if;
  end;
end $$;

do $$
declare n int;
begin
  -- As the friend (who has an authenticator on, and passed it).
  perform set_config('request.jwt.claim.sub', current_setting('test.friend_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal2', false);

  -- 23. Sees none of the admin's habits, targets, logs or items.
  select (select count(*) from public.habits) + (select count(*) from public.habit_targets)
       + (select count(*) from public.log_entries) + (select count(*) from public.daily_items) into n;
  if n <> 0 then raise exception 'FAIL 23: friend sees someone else''s logging data'; end if;

  -- 24. Can't log against the admin's habit, even naming it directly.
  begin
    insert into public.log_entries (habit_id, day) values (current_setting('test.admin_water')::uuid, public.app_today());
    raise exception 'FAIL 24: logged against another person''s habit';
  exception when foreign_key_violation or insufficient_privilege then null;
  end;

  -- 25. Can't write a row as the admin.
  begin
    insert into public.daily_items (user_id, day, position, text) values (current_setting('test.admin_id')::uuid, public.app_today(), 2, 'x');
    raise exception 'FAIL 25: wrote a row as someone else';
  exception when insufficient_privilege then null;
  end;

  -- 26. Can't change the admin's rows (the update finds nothing).
  update public.daily_items set text = 'hacked' where true;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL 26: changed someone else''s item'; end if;

  -- 27. Without the authenticator step, the friend's own logging data is hidden too.
  insert into public.daily_items (day, position, text) values (public.app_today(), 1, 'Mine');
  perform set_config('request.jwt.claim.aal', 'aal1', false);
  select count(*) into n from public.daily_items;
  if n <> 0 then raise exception 'FAIL 27: aal1 session sees logging data despite authenticator'; end if;
end $$;
reset role;

-- Reflection tables (migration 0004).
insert into public.day_summaries (user_id, day, key, value, target, met)
  values (current_setting('test.admin_id')::uuid, public.app_today() - 1, 'water', 8, 8, true);
insert into public.checkins (user_id, day, part, mood)
  values (current_setting('test.admin_id')::uuid, public.app_today() - 1, 'evening', 4);

set role authenticated;
do $$
declare n int;
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.admin_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal1', false);

  -- 34. Today's check-in and gratitude can be saved; a fourth top-three item can't.
  insert into public.checkins (day, part, mood, note) values (public.app_today(), 'morning', 3, 'ok');
  update public.checkins set mood = 5 where day = public.app_today() and part = 'morning';
  insert into public.daily_items (day, list, position, text) values (public.app_today(), 'gratitude', 5, 'Sunshine');
  begin
    insert into public.daily_items (day, list, position, text) values (public.app_today(), 'top3', 4, 'Too many');
    raise exception 'FAIL 34: a fourth top-three item was allowed';
  exception when check_violation then null;
  end;

  -- 34b. Swapping two top-three slots moves text and tick together, in one step.
  insert into public.daily_items (day, position, text, done_at) values (public.app_today(), 3, 'Third', now());
  perform public.swap_top3(1::smallint, 3::smallint, 'Plan the week');
  -- Sent again (an offline replay): the first slot no longer holds that item, so nothing changes.
  perform public.swap_top3(1::smallint, 3::smallint, 'Plan the week');
  select count(*) into n from public.daily_items where day = public.app_today() and list = 'top3'
    and ((position = 1 and text = 'Third' and done_at is not null) or (position = 3 and text = 'Plan the week' and done_at is null));
  if n <> 2 then raise exception 'FAIL 34b: swap did not move both items'; end if;

  -- 35. A past check-in can't be changed or added.
  begin
    update public.checkins set mood = 1 where day < public.app_today();
    raise exception 'FAIL 35: a past check-in was changed';
  exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if;
  end;
  begin
    insert into public.checkins (day, part, mood) values (public.app_today() - 3, 'evening', 2);
    raise exception 'FAIL 35b: a past check-in was added';
  exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if;
  end;

  -- 36. Day summaries can be read but never written by a signed-in person.
  select count(*) into n from public.day_summaries;
  if n <> 1 then raise exception 'FAIL 36: own summary should be readable'; end if;
  begin
    insert into public.day_summaries (user_id, day, key, met) values (current_setting('test.admin_id')::uuid, public.app_today() - 2, 'water', true);
    raise exception 'FAIL 36b: a summary was written';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.day_summaries set met = false;
    raise exception 'FAIL 36c: a summary was changed';
  exception when insufficient_privilege then null;
  end;

  -- 37. Settings take effect from today on.
  insert into public.settings (key, value, effective_from) values ('streaks', '["water","checkin","gratitude"]', public.app_today());
  begin
    insert into public.settings (key, value, effective_from) values ('streaks', '["water"]', public.app_today() - 1);
    raise exception 'FAIL 37: a setting was backdated';
  exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if;
  end;
end $$;

do $$
declare n int;
begin
  -- 38. The friend sees none of the admin's check-ins, summaries or settings.
  perform set_config('request.jwt.claim.sub', current_setting('test.friend_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal2', false);
  select (select count(*) from public.checkins) + (select count(*) from public.day_summaries) + (select count(*) from public.settings) into n;
  if n <> 0 then raise exception 'FAIL 38: friend sees someone else''s reflection data'; end if;
end $$;
reset role;

-- 39. Removing an account removes all of its data (the admin removes the friend).
do $$
declare n int; f uuid := current_setting('test.friend_id')::uuid;
begin
  delete from auth.users where id = f;
  select (select count(*) from public.profiles where user_id = f) + (select count(*) from public.habits where user_id = f)
       + (select count(*) from public.daily_items where user_id = f) + (select count(*) from public.checkins where user_id = f)
       + (select count(*) from public.settings where user_id = f) + (select count(*) from public.day_summaries where user_id = f) into n;
  if n <> 0 then raise exception 'FAIL 39: removed account left data behind'; end if;
end $$;

-- 40. The same tap sent twice (an offline replay) is recorded once.
set role authenticated;
do $$
declare n int; w uuid; c uuid := gen_random_uuid();
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.admin_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal1', false);
  select id into w from public.habits where card = 'water';
  insert into public.log_entries (habit_id, day, client_id) values (w, public.app_today(), c);
  begin
    insert into public.log_entries (habit_id, day, client_id) values (w, public.app_today(), c);
    raise exception 'FAIL 40: the same tap was recorded twice';
  exception when unique_violation then null;
  end;
  select count(*) into n from public.log_entries where client_id = c;
  if n <> 1 then raise exception 'FAIL 40b: expected one entry for the tap'; end if;

  -- 41. The same undo sent twice undoes only one entry.
  insert into public.log_entries (habit_id, day) values (w, public.app_today()), (w, public.app_today());
  update public.log_entries set undone_at = now(), undo_client_id = c
    where id = (select id from public.log_entries where habit_id = w and day = public.app_today() and undone_at is null limit 1);
  begin
    update public.log_entries set undone_at = now(), undo_client_id = c
      where id = (select id from public.log_entries where habit_id = w and day = public.app_today() and undone_at is null limit 1);
    raise exception 'FAIL 41: the same undo applied twice';
  exception when unique_violation then null;
  end;

  -- 42. A gratitude entry sent twice is added once.
  insert into public.daily_items (day, list, position, text, client_id) values (public.app_today(), 'gratitude', 9, 'Rain', c);
  begin
    insert into public.daily_items (day, list, position, text, client_id) values (public.app_today(), 'gratitude', 10, 'Rain', c);
    raise exception 'FAIL 42: the same gratitude entry was added twice';
  exception when unique_violation then null;
  end;
end $$;
reset role;

-- 43-48. Calendar feeds and events (0006).
reset role;
do $$
declare f uuid := gen_random_uuid(); third uuid := gen_random_uuid();
begin
  -- A third invited account (the second was removed in check 39).
  insert into public.invites (email, token_hash, expires_at, accepted_at) values ('third@example.com', 'h-third', now() + interval '7 days', now());
  insert into auth.users (id, email) values (third, 'third@example.com');
  perform set_config('test.third_id', third::text, false);
  -- An admin's feed with one cached event, written as the server would.
  insert into public.calendar_feeds (id, user_id, name, url) values (f, current_setting('test.admin_id')::uuid, 'School', 'https://example.com/school.ics');
  insert into public.events (user_id, source, feed_id, uid, title, starts_at, ends_at, start_day, end_day)
    values (current_setting('test.admin_id')::uuid, 'feed', f, 'a1', 'Pickup', now(), now() + interval '1 hour', current_date, current_date);
  perform set_config('test.admin_feed', f::text, false);
end $$;

set role authenticated;
do $$
declare n int; mine uuid;
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.third_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal2', false);

  -- 43. Someone can add their own feed but can't see another person's feeds or events.
  insert into public.calendar_feeds (name, url) values ('Holidays', 'webcal://example.com/h.ics') returning id into mine;
  select count(*) into n from public.calendar_feeds;
  if n <> 1 then raise exception 'FAIL 43: should see only their own feed, saw %', n; end if;
  select count(*) into n from public.events;
  if n <> 0 then raise exception 'FAIL 43b: saw another person''s events'; end if;

  -- 44. Nobody signed in can write events (feed events can't be edited).
  begin
    insert into public.events (user_id, source, feed_id, uid, title, starts_at, ends_at, start_day, end_day)
      values (current_setting('test.third_id')::uuid, 'feed', mine, 'x', 'Fake', now(), now(), current_date, current_date);
    raise exception 'FAIL 44: wrote an event';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.events set title = 'Changed';
    raise exception 'FAIL 44b: changed an event';
  exception when insufficient_privilege then null;
  end;

  -- 45. The fetch record (failures, last fetched) is the server's, not changeable by people.
  begin
    update public.calendar_feeds set fail_count = 0 where id = mine;
    raise exception 'FAIL 45: changed the fetch record';
  exception when insufficient_privilege then null;
  end;

  -- 46. Another person's feed can't be changed.
  update public.calendar_feeds set name = 'Mine now' where id = current_setting('test.admin_feed')::uuid;
  reset role;
  select count(*) into n from public.calendar_feeds where name = 'Mine now';
  if n <> 0 then raise exception 'FAIL 46: changed another person''s feed'; end if;
  set role authenticated;

  -- 47. A removed feed stays removed.
  update public.calendar_feeds set removed_at = now() where id = mine;
  begin
    update public.calendar_feeds set removed_at = null where id = mine;
    raise exception 'FAIL 47: a removed feed came back';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;

  -- 48. Only calendar links are accepted (webcals:// is one).
  insert into public.calendar_feeds (name, url) values ('Secure', 'webcals://example.com/s.ics');
  begin
    insert into public.calendar_feeds (name, url) values ('Bad', 'file:///etc/passwd');
    raise exception 'FAIL 48: accepted a non-web link';
  exception when check_violation then null;
  end;
end $$;
reset role;

-- 49-51. The Google connection (0007).
reset role;
insert into public.google_connections (user_id, google_email, refresh_token) values (current_setting('test.third_id')::uuid, 'me@gmail.test', 'encrypted-token');
insert into public.google_connections (user_id, google_email, refresh_token) values (current_setting('test.admin_id')::uuid, 'admin@gmail.test', 'admin-token');
set role authenticated;
do $$
declare n int; e text;
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.third_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal2', false);
  -- 49. Someone sees only their own connection, and never the token.
  select count(*), max(google_email) into n, e from public.google_connections;
  if n <> 1 or e <> 'me@gmail.test' then raise exception 'FAIL 49: saw % connections', n; end if;
  begin
    perform refresh_token from public.google_connections;
    raise exception 'FAIL 49b: read the Google token';
  exception when insufficient_privilege then null;
  end;
  -- 50. Nobody signed in can change or add a connection.
  begin
    update public.google_connections set calendar_id = 'x';
    raise exception 'FAIL 50: changed the connection';
  exception when insufficient_privilege then null;
  end;
  -- 51. Nobody signed in can replace someone's Life events.
  begin
    perform public.replace_life_events(current_setting('test.admin_id')::uuid, '[]'::jsonb);
    raise exception 'FAIL 51: replaced Life events';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
-- 52. The server's replace swaps the whole Life copy, leaving feed events alone.
do $$
declare n int;
begin
  perform public.replace_life_events(current_setting('test.admin_id')::uuid,
    '[{"uid":"g1","title":"Gym","location":"","all_day":false,"starts_at":"2026-12-21T15:00:00Z","ends_at":"2026-12-21T16:00:00Z","start_day":"2026-12-21","end_day":"2026-12-21"}]');
  perform public.replace_life_events(current_setting('test.admin_id')::uuid,
    '[{"uid":"g2","title":"Dinner","location":"","all_day":false,"starts_at":"2026-12-21T01:00:00Z","ends_at":"2026-12-21T02:00:00Z","start_day":"2026-12-20","end_day":"2026-12-20"}]');
  select count(*) into n from public.events where user_id = current_setting('test.admin_id')::uuid and source = 'life';
  if n <> 1 then raise exception 'FAIL 52: % Life events after replacing', n; end if;
  select count(*) into n from public.events where user_id = current_setting('test.admin_id')::uuid and source = 'feed';
  if n <> 1 then raise exception 'FAIL 52b: feed events changed'; end if;
end $$;

-- 53. A refresh that lands after Google was disconnected keeps nothing.
do $$
declare n int;
begin
  delete from public.google_connections where user_id = current_setting('test.admin_id')::uuid;
  perform public.replace_life_events(current_setting('test.admin_id')::uuid,
    '[{"uid":"late","title":"Late","location":"","all_day":true,"starts_at":"2026-12-21T07:00:00Z","ends_at":"2026-12-22T07:00:00Z","start_day":"2026-12-21","end_day":"2026-12-21"}]');
  select count(*) into n from public.events where user_id = current_setting('test.admin_id')::uuid and source = 'life';
  if n <> 0 then raise exception 'FAIL 53: % Life events kept after disconnecting', n; end if;
end $$;

-- 54. Someone can set which events mean kids' days on their own feed, within 60 characters (0008).
set role authenticated;
do $$
declare n int;
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.third_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal2', false);
  update public.calendar_feeds set kids_match = 'with Dad' where name = 'Secure';
  select count(*) into n from public.calendar_feeds where kids_match = 'with Dad';
  if n <> 1 then raise exception 'FAIL 54: could not set kids_match'; end if;
  begin
    update public.calendar_feeds set kids_match = repeat('x', 61) where name = 'Secure';
    raise exception 'FAIL 54b: accepted a 61-character match';
  exception when check_violation then null;
  end;
end $$;
reset role;

-- 55. Someone can add their own habit with the new details, and log a meal for today (0009).
set role authenticated;
do $$
declare n int; h uuid; c uuid := gen_random_uuid();
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.third_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal2', false);
  insert into public.habits (card, kind, direction, name, unit, area, days, active_from)
    values ('custom', 'count', 'at_most', 'Coffee', 'cups', 'fuel', 31, public.app_today()) returning id into h;
  insert into public.habits (card, kind, name, active_from) values ('meals', 'count', 'Meals', public.app_today());
  insert into public.meal_logs (day, meal, state, client_id) values (public.app_today(), 'lunch', 'out', c);
  select count(*) into n from public.meal_logs where client_id = c;
  if n <> 1 then raise exception 'FAIL 55: could not log a meal'; end if;

  -- 56. The same meal tap sent twice is recorded once; past days can't be logged.
  begin
    insert into public.meal_logs (day, meal, state, client_id) values (public.app_today(), 'lunch', 'out', c);
    raise exception 'FAIL 56: the same meal tap was recorded twice';
  exception when unique_violation then null;
  end;
  begin
    insert into public.meal_logs (day, meal, state) values (public.app_today() - 1, 'dinner', 'home');
    raise exception 'FAIL 56b: logged a meal on a past day';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;

  -- 57. Weekdays and at-least/at-most can't be changed after the fact; a second meals habit is refused.
  begin
    update public.habits set days = 127 where id = h;
    raise exception 'FAIL 57: changed a habit''s weekdays';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.habits set direction = 'at_least' where id = h;
    raise exception 'FAIL 57b: changed a habit''s direction';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.habits (card, kind, name, active_from) values ('meals', 'count', 'Meals again', public.app_today());
    raise exception 'FAIL 57c: two meals habits';
  exception when unique_violation then null;
  end;
end $$;
reset role;

-- 58. Nobody else sees someone's meals; nobody signed in can write a day summary.
set role authenticated;
do $$
declare n int;
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.admin_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal1', false);
  select count(*) into n from public.meal_logs;
  if n <> 0 then raise exception 'FAIL 58: saw another person''s meals'; end if;
  begin
    insert into public.day_summaries (user_id, day, key, value, target, met) values (current_setting('test.admin_id')::uuid, current_date, 'meals', 0, 0, true);
    raise exception 'FAIL 58b: wrote a day summary';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- 59. Day summaries take a row per habit and for meals, and nothing else new.
do $$
begin
  insert into public.day_summaries (user_id, day, key, value, target, met) values
    (current_setting('test.third_id')::uuid, current_date - 3, 'meals', 1, 3, false),
    (current_setting('test.third_id')::uuid, current_date - 3, 'h:' || gen_random_uuid()::text, 2, 2, true);
  begin
    insert into public.day_summaries (user_id, day, key) values (current_setting('test.third_id')::uuid, current_date - 3, 'h:not-a-uuid');
    raise exception 'FAIL 59: took a malformed habit key';
  exception when check_violation then null;
  end;
end $$;

-- 60. Changing the meal-prep day: the old one retires today and a new one starts (one in use at a time).
set role authenticated;
do $$
declare old uuid;
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.third_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal2', false);
  insert into public.habits (card, kind, name, days, active_from) values ('mealprep', 'yesno', 'Meal prep', 64, public.app_today()) returning id into old;
  begin
    insert into public.habits (card, kind, name, days, active_from) values ('mealprep', 'yesno', 'Meal prep', 32, public.app_today());
    raise exception 'FAIL 60: two meal-prep habits in use';
  exception when unique_violation then null;
  end;
  update public.habits set retired_on = public.app_today() where id = old;
  insert into public.habits (card, kind, name, days, active_from) values ('mealprep', 'yesno', 'Meal prep', 32, public.app_today());
end $$;
reset role;

-- 61. Meals: a past day's meal can't be undone, an undo can't be taken back, only undone_at can change, and nothing is deleted.
insert into public.meal_logs (user_id, day, meal, state) values (current_setting('test.third_id')::uuid, current_date - 2, 'dinner', 'home');
set role authenticated;
do $$
declare n int; m uuid;
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.third_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal2', false);
  begin
    update public.meal_logs set undone_at = now() where day = current_date - 2;
    raise exception 'FAIL 61: undid a past day''s meal';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  insert into public.meal_logs (day, meal, state) values (public.app_today(), 'breakfast', 'skip') returning id into m;
  update public.meal_logs set undone_at = now() where id = m;
  begin
    update public.meal_logs set undone_at = null where id = m;
    raise exception 'FAIL 61b: took back an undo';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  begin
    update public.meal_logs set state = 'out' where id = m;
    raise exception 'FAIL 61c: changed a meal''s state in place';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.meal_logs where id = m;
    raise exception 'FAIL 61d: deleted a meal';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- 62. Goals: someone adds their own goal for this week; another person can't see it.
set role authenticated;
do $$
declare n int; g uuid; wk date := date_trunc('week', public.app_today())::date;
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.third_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal2', false);
  insert into public.goals (title, why, period, period_start, period_end, measure, habit_key, direction, target)
    values ('Eat out 3 or fewer', 'save', 'week', wk, wk + 6, 'total', 'meals', 'at_most', 3) returning id into g;
  update public.goals set target = 2, why = 'save for the trip' where id = g;
  perform set_config('test.goal_id', g::text, false);

  -- 63. A goal can't be added to a period that's over, a yes/no goal has no habit, and a malformed habit key is refused.
  begin
    insert into public.goals (title, period, period_start, period_end, measure, habit_key) values ('Old', 'week', wk - 14, wk - 8, 'days', 'water');
    raise exception 'FAIL 63: added a goal to a period that is over';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  begin
    insert into public.goals (title, period, period_start, period_end, measure, habit_key) values ('Mixed', 'week', wk, wk + 6, 'yesno', 'water');
    raise exception 'FAIL 63b: a yes/no goal with a habit';
  exception when check_violation then null;
  end;
  begin
    insert into public.goals (title, period, period_start, period_end, measure, habit_key) values ('Bad', 'week', wk, wk + 6, 'days', 'h:nope');
    raise exception 'FAIL 63c: took a malformed habit key';
  exception when check_violation then null;
  end;
  -- How a goal is measured can't change afterwards.
  begin
    update public.goals set measure = 'days' where id = g;
    raise exception 'FAIL 63d: changed how a goal is measured';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

set role authenticated;
do $$
declare n int;
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.admin_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal1', false);
  select count(*) into n from public.goals;
  if n <> 0 then raise exception 'FAIL 62: saw another person''s goals'; end if;
end $$;
reset role;

-- 64. A goal from a period that is over is kept as it was.
update public.goals set period_start = public.app_today() - 14, period_end = public.app_today() - 8 where id = current_setting('test.goal_id')::uuid;
set role authenticated;
do $$
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.third_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal2', false);
  begin
    update public.goals set title = 'Rewritten' where id = current_setting('test.goal_id')::uuid;
    raise exception 'FAIL 64: changed a goal from a period that is over';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
end $$;
reset role;

-- 65. Past days stay closed to the signed-in client: no entry for a past day, even marked added late,
-- and "added late" can't be set by the client (the server fills in past days with the secret key).
set role authenticated;
do $$
declare n int; h uuid; e uuid;
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.third_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal2', false);
  select id into h from public.habits where card = 'custom' limit 1;
  begin
    insert into public.log_entries (habit_id, day, added_late) values (h, public.app_today() - 3, true);
    raise exception 'FAIL 65: the client logged a past day';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  begin
    insert into public.meal_logs (day, meal, state, added_late) values (public.app_today() - 2, 'lunch', 'home', true);
    raise exception 'FAIL 65b: the client logged a past meal';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  begin
    insert into public.meal_logs (day, meal, state) values (public.app_today() + 1, 'lunch', 'home');
    raise exception 'FAIL 65c: the client logged a future meal';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  insert into public.log_entries (habit_id, day, added_late) values (h, public.app_today(), true) returning id into e;
  select count(*) into n from public.log_entries where id = e and added_late = false;
  if n <> 1 then raise exception 'FAIL 65d: the client marked an entry added late'; end if;
  begin
    update public.log_entries set added_late = true where id = e;
    raise exception 'FAIL 65e: the client changed added_late';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- 66. The server (secret key) can fill in a past day, marked added late.
do $$
declare n int; h uuid;
begin
  select id into h from public.habits where user_id = current_setting('test.third_id')::uuid and card = 'custom' limit 1;
  insert into public.log_entries (user_id, habit_id, day, added_late) values (current_setting('test.third_id')::uuid, h, public.app_today() - 3, true);
  select count(*) into n from public.log_entries where habit_id = h and day = public.app_today() - 3 and added_late;
  if n <> 1 then raise exception 'FAIL 66: the server could not fill in a past day'; end if;
end $$;

-- 67. Goals: someone else can't add to or change another person's goals; dates must be a whole period;
-- "at least" needs 1 or more; days can't exceed the period; a removed goal stays removed; changes are dated.
set role authenticated;
do $$
declare n int; g uuid; wk date := date_trunc('week', public.app_today())::date;
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.admin_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal1', false);
  begin
    insert into public.goals (user_id, title, period, period_start, period_end, measure) values (current_setting('test.third_id')::uuid, 'Theirs', 'week', wk, wk + 6, 'yesno');
    raise exception 'FAIL 67: added a goal for someone else';
  exception when insufficient_privilege then null;
  end;
  update public.goals set title = 'Mine now' where user_id = current_setting('test.third_id')::uuid;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL 67b: changed someone else''s goal'; end if;

  perform set_config('request.jwt.claim.sub', current_setting('test.third_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal2', false);
  begin
    insert into public.goals (title, period, period_start, period_end, measure) values ('Long week', 'week', wk, '2099-12-31', 'yesno');
    raise exception 'FAIL 67c: took a week that isn''t a week';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  begin
    insert into public.goals (title, period, period_start, period_end, measure, habit_key, target) values ('Zero', 'week', wk, wk + 6, 'total', 'water', 0);
    raise exception 'FAIL 67d: took "at least 0"';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  begin
    insert into public.goals (title, period, period_start, period_end, measure, habit_key, target) values ('Too many', 'week', wk, wk + 6, 'days', 'water', 8);
    raise exception 'FAIL 67e: took 8 days in a week';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  insert into public.goals (title, period, period_start, period_end, measure, done_at) values ('Tick', 'week', wk, wk + 6, 'yesno', now()) returning id into g;
  select count(*) into n from public.goals where id = g and done_at is null;
  if n <> 1 then raise exception 'FAIL 67f: a new goal started as done'; end if;
  update public.goals set target = 1, title = 'Tick it' where id = g;
  select count(*) into n from public.goal_changes where goal_id = g and title = 'Tick';
  if n <> 1 then raise exception 'FAIL 67g: a goal change wasn''t dated'; end if;
  update public.goals set removed_at = now() where id = g;
  begin
    update public.goals set removed_at = null where id = g;
    raise exception 'FAIL 67h: a removed goal came back';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  begin
    insert into public.goal_changes (user_id, goal_id, title, target) values (current_setting('test.third_id')::uuid, g, 'Fake', 1);
    raise exception 'FAIL 67i: wrote goal history directly';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- 68. The authenticator rule covers goals: once the third person adds an authenticator, a session that
-- hasn't passed it sees none of their goals or goal history and can't add one.
insert into auth.mfa_factors (user_id, status) values (current_setting('test.third_id')::uuid, 'verified');
set role authenticated;
do $$
declare n int; wk date := date_trunc('week', public.app_today())::date;
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.third_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal2', false);
  select count(*) into n from public.goals;
  if n = 0 then raise exception 'FAIL 68: setup, no goals at aal2'; end if;
  perform set_config('request.jwt.claim.aal', 'aal1', false);
  select count(*) into n from public.goals;
  if n <> 0 then raise exception 'FAIL 68: goals readable before the authenticator step'; end if;
  select count(*) into n from public.goal_changes;
  if n <> 0 then raise exception 'FAIL 68b: goal history readable before the authenticator step'; end if;
  begin
    insert into public.goals (title, period, period_start, period_end, measure) values ('No', 'week', wk, wk + 6, 'yesno');
    raise exception 'FAIL 68c: added a goal before the authenticator step';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- Workout experiments (0011). The third person passed the authenticator step above (aal2 from here).
-- 69. An idea, started today; one running at a time; another person sees none of it.
set role authenticated;
do $$
declare n int; e uuid; i uuid;
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.third_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal2', false);
  insert into public.experiments (title, why, status, start_day) values ('Morning rides', 'feel strong', 'idea', '2020-01-01') returning id into e;
  select count(*) into n from public.experiments where id = e and start_day is null;
  if n <> 1 then raise exception 'FAIL 69: an idea kept a start day'; end if;
  update public.experiments set status = 'running' where id = e;
  select count(*) into n from public.experiments where id = e and start_day = public.app_today();
  if n <> 1 then raise exception 'FAIL 69b: a started idea didn''t start today'; end if;
  insert into public.experiments (title) values ('Swim') returning id into i;
  begin
    update public.experiments set status = 'running' where id = i;
    raise exception 'FAIL 69c: two experiments running';
  exception when unique_violation then null;
  end;
  perform set_config('test.exp_id', e::text, false);
  perform set_config('test.idea_id', i::text, false);
end $$;
reset role;

set role authenticated;
do $$
declare n int;
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.admin_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal1', false);
  select count(*) into n from public.experiments;
  if n <> 0 then raise exception 'FAIL 69d: saw another person''s experiments'; end if;
  update public.experiments set title = 'Mine' where id = current_setting('test.exp_id')::uuid;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL 69e: changed another person''s experiment'; end if;
  begin
    insert into public.experiment_sessions (experiment_id, day, enjoyment) values (current_setting('test.exp_id')::uuid, public.app_today(), 5);
    raise exception 'FAIL 69f: rated another person''s experiment';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
end $$;
reset role;

-- 70. Sessions: today only, 1 to 10, for the running experiment; only today's can be undone.
set role authenticated;
do $$
declare n int; x uuid;
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.third_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal2', false);
  insert into public.experiment_sessions (experiment_id, day, enjoyment, note) values (current_setting('test.exp_id')::uuid, public.app_today(), 8, 'cold but worth it') returning id into x;
  update public.experiment_sessions set undone_at = now() where id = x;
  begin
    insert into public.experiment_sessions (experiment_id, day, enjoyment) values (current_setting('test.exp_id')::uuid, public.app_today() - 1, 7);
    raise exception 'FAIL 70: rated a past day';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  begin
    insert into public.experiment_sessions (experiment_id, day, enjoyment) values (current_setting('test.exp_id')::uuid, public.app_today(), 11);
    raise exception 'FAIL 70b: took a rating of 11';
  exception when check_violation then null;
  end;
  begin
    insert into public.experiment_sessions (experiment_id, day, enjoyment) values (current_setting('test.idea_id')::uuid, public.app_today(), 7);
    raise exception 'FAIL 70c: rated an idea that isn''t running';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  begin
    update public.experiment_sessions set enjoyment = 10 where id = x;
    raise exception 'FAIL 70d: changed a rating';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- 71. Keep or tweak waits for day 7; dropping works any time and keeps the lesson; a finished one stays.
set role authenticated;
do $$
declare n int;
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.third_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal2', false);
  begin
    update public.experiments set status = 'kept' where id = current_setting('test.exp_id')::uuid;
    raise exception 'FAIL 71: kept before day 7';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  update public.experiments set status = 'dropped', lesson = 'too cold' where id = current_setting('test.exp_id')::uuid;
  select count(*) into n from public.experiments where id = current_setting('test.exp_id')::uuid and end_day = public.app_today() and lesson = 'too cold';
  if n <> 1 then raise exception 'FAIL 71b: dropping didn''t keep the day and lesson'; end if;
  begin
    update public.experiments set lesson = 'rewritten' where id = current_setting('test.exp_id')::uuid;
    raise exception 'FAIL 71c: changed a finished experiment';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  begin
    insert into public.experiments (title, status) values ('Done already', 'kept');
    raise exception 'FAIL 71d: added a finished experiment';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
end $$;
reset role;

-- 72. From day 7 (the server moves the start back 6 days to test it): tweak, and the next run follows it;
-- keep links a habit that must be the person's own.
update public.experiments set status = 'running', end_day = null, start_day = public.app_today() - 6, lesson = '' where id = current_setting('test.idea_id')::uuid;
do $$
declare other uuid;
begin
  select id into other from public.habits where user_id <> current_setting('test.third_id')::uuid limit 1;
  if other is null then raise exception 'FAIL 72 setup: no other person''s habit to test with'; end if;
  perform set_config('test.other_habit', other::text, false);
end $$;
set role authenticated;
do $$
declare n int; nxt uuid; h uuid; other uuid;
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.third_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal2', false);
  update public.experiments set status = 'tweaked', change = 'with a friend', lesson = 'easy to skip alone' where id = current_setting('test.idea_id')::uuid;
  insert into public.experiments (title, status, parent_id) values ('Swim', 'running', current_setting('test.idea_id')::uuid) returning id into nxt;
  select count(*) into n from public.experiments where id = nxt and start_day = public.app_today();
  if n <> 1 then raise exception 'FAIL 72: the tweaked run didn''t start today'; end if;
  begin
    insert into public.experiments (title, status, parent_id) values ('Fake', 'idea', current_setting('test.exp_id')::uuid);
    raise exception 'FAIL 72b: followed an experiment that wasn''t tweaked';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  select id into h from public.habits where card = 'custom' limit 1;
  perform set_config('test.next_id', nxt::text, false);
  perform set_config('test.own_habit', h::text, false);
end $$;
reset role;
update public.experiments set start_day = public.app_today() - 6 where id = current_setting('test.next_id')::uuid;
set role authenticated;
do $$
declare n int;
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.third_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal2', false);
  begin
    update public.experiments set status = 'kept', kept_habit_id = current_setting('test.other_habit')::uuid where id = current_setting('test.next_id')::uuid;
    raise exception 'FAIL 72c: kept as someone else''s habit';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  update public.experiments set status = 'kept', kept_habit_id = current_setting('test.own_habit')::uuid where id = current_setting('test.next_id')::uuid;
  select count(*) into n from public.experiments where id = current_setting('test.next_id')::uuid and status = 'kept' and end_day = public.app_today();
  if n <> 1 then raise exception 'FAIL 72d: keeping didn''t finish it'; end if;
end $$;
reset role;

-- 73. The idea bank holds 15; a removed idea stays removed; only ideas can be removed.
set role authenticated;
do $$
declare n int; first uuid;
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.third_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal2', false);
  for k in 1..15 loop
    insert into public.experiments (title) values ('Idea ' || k);
  end loop;
  begin
    insert into public.experiments (title) values ('Sixteen');
    raise exception 'FAIL 73: took a 16th idea';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  select id into first from public.experiments where title = 'Idea 1';
  update public.experiments set removed_at = now() where id = first;
  begin
    update public.experiments set removed_at = null where id = first;
    raise exception 'FAIL 73b: a removed idea came back';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  insert into public.experiments (title) values ('Sixteen, now fifteen');
end $$;
reset role;

-- 74. The authenticator rule covers experiments and sessions (the third person has one from check 68).
set role authenticated;
do $$
declare n int;
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.third_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal1', false);
  select count(*) into n from public.experiments;
  if n <> 0 then raise exception 'FAIL 74: experiments readable before the authenticator step'; end if;
  select count(*) into n from public.experiment_sessions;
  if n <> 0 then raise exception 'FAIL 74b: sessions readable before the authenticator step'; end if;
end $$;
reset role;

-- 75. More experiment rules: start-and-remove in one step, the days a session can be on, day 7 for
-- tweak, fixed columns, no deleting, status changes, and a new run's own values.
-- (The third person's authenticator step: back to aal2.)
set role authenticated;
do $$
declare n int; a uuid; b uuid;
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.third_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal2', false);
  select id into a from public.experiments where status = 'idea' and removed_at is null limit 1;
  begin
    update public.experiments set status = 'running', removed_at = now() where id = a;
    raise exception 'FAIL 75: started and removed an idea at once';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  insert into public.experiments (title, status, start_day, end_day, lesson, kept_habit_id)
    values ('Fresh run', 'running', '2020-01-01', '2020-01-07', 'made up', null) returning id into b;
  select count(*) into n from public.experiments where id = b and start_day = public.app_today() and end_day is null and lesson = '';
  if n <> 1 then raise exception 'FAIL 75b: a new run kept supplied values'; end if;
  begin
    update public.experiments set status = 'tweaked', change = 'x' where id = b;
    raise exception 'FAIL 75c: tweaked before day 7';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  begin
    update public.experiments set status = 'idea' where id = b;
    raise exception 'FAIL 75d: a running experiment went back to an idea';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  update public.experiments set lesson = 'sneaky', change = 'sneaky' where id = b;
  select count(*) into n from public.experiments where id = b and lesson = '' and change = '';
  if n <> 1 then raise exception 'FAIL 75e: lesson or change set without finishing'; end if;
  begin
    update public.experiments set start_day = public.app_today() - 10 where id = b;
    raise exception 'FAIL 75f: moved a start day';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.experiments set user_id = current_setting('test.admin_id')::uuid where id = b;
    raise exception 'FAIL 75g: moved an experiment to someone else';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.experiments where id = b;
    raise exception 'FAIL 75h: deleted an experiment';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.experiment_sessions;
    raise exception 'FAIL 75i: deleted sessions';
  exception when insufficient_privilege then null;
  end;
  perform set_config('test.fresh_id', b::text, false);
end $$;
reset role;

-- 76. A session only on the run's days: not past day 7, and not after the day it finished.
update public.experiments set start_day = public.app_today() - 7 where id = current_setting('test.fresh_id')::uuid;
set role authenticated;
do $$
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.third_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal2', false);
  begin
    insert into public.experiment_sessions (experiment_id, day, enjoyment) values (current_setting('test.fresh_id')::uuid, public.app_today(), 7);
    raise exception 'FAIL 76: rated day 8';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
end $$;
reset role;
update public.experiments set status = 'dropped', start_day = public.app_today() - 3, end_day = public.app_today() - 1, lesson = 'x' where id = current_setting('test.fresh_id')::uuid;
set role authenticated;
do $$
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.third_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal2', false);
  begin
    insert into public.experiment_sessions (experiment_id, day, enjoyment) values (current_setting('test.fresh_id')::uuid, public.app_today(), 7);
    raise exception 'FAIL 76b: rated a day after it finished';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  begin
    update public.experiments set status = 'running' where id = current_setting('test.fresh_id')::uuid;
    raise exception 'FAIL 76c: a dropped experiment ran again';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
end $$;
reset role;

-- 77. Tweak in one step (tweak_experiment): the run finishes and the next starts; only one follow-up.
do $$
declare x uuid;
begin
  insert into public.experiments (user_id, title, plan, status, start_day) values (current_setting('test.third_id')::uuid, 'Rides', 'bike ready', 'running', public.app_today() - 6) returning id into x;
  perform set_config('test.tweak_id', x::text, false);
end $$;
set role authenticated;
do $$
declare n int; nxt uuid;
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.third_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal2', false);
  nxt := public.tweak_experiment(current_setting('test.tweak_id')::uuid, 'mornings work', 'ride with a friend');
  select count(*) into n from public.experiments where id = current_setting('test.tweak_id')::uuid and status = 'tweaked' and change = 'ride with a friend';
  if n <> 1 then raise exception 'FAIL 77: the run wasn''t finished as tweaked'; end if;
  select count(*) into n from public.experiments where id = nxt and status = 'running' and parent_id = current_setting('test.tweak_id')::uuid and plan = 'bike ready Change: ride with a friend';
  if n <> 1 then raise exception 'FAIL 77b: the next run didn''t start'; end if;
  update public.experiments set status = 'dropped', lesson = 'x' where id = nxt;
  begin
    insert into public.experiments (title, status, parent_id) values ('Again', 'running', current_setting('test.tweak_id')::uuid);
    raise exception 'FAIL 77c: a second run followed the same tweak';
  exception when unique_violation then null;
  end;
  begin
    perform public.tweak_experiment(nxt, 'x', 'y');
    raise exception 'FAIL 77d: tweaked a finished experiment';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
end $$;
reset role;

-- 78. Someone else can't tweak your experiment.
do $$
declare x uuid;
begin
  insert into public.experiments (user_id, title, status, start_day) values (current_setting('test.third_id')::uuid, 'Mine', 'running', public.app_today() - 6) returning id into x;
  perform set_config('test.mine_id', x::text, false);
end $$;
set role authenticated;
do $$
declare n int;
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.admin_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal1', false);
  begin
    perform public.tweak_experiment(current_setting('test.mine_id')::uuid, 'x', 'y');
    raise exception 'FAIL 78: tweaked someone else''s experiment';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
end $$;
reset role;

-- Reach-outs and weekly reviews (0012). The third person passes the authenticator step (aal2).
-- 79. People: own rows only; a reach-out today, undone today; not for a removed person or a past day.
set role authenticated;
do $$
declare n int; p uuid; r uuid;
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.third_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal2', false);
  insert into public.people (name, how, every_days, added_on, snoozed_until) values ('Mom', 'call', 7, '2020-01-01', '2020-01-01') returning id into p;
  select count(*) into n from public.people where id = p and added_on = public.app_today() and snoozed_until is null;
  if n <> 1 then raise exception 'FAIL 79: a new person kept supplied dates'; end if;
  insert into public.reach_outs (person_id, day) values (p, public.app_today()) returning id into r;
  update public.reach_outs set undone_at = now() where id = r;
  begin
    update public.reach_outs set undone_at = null where id = r;
    raise exception 'FAIL 79b: took back an undo';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  begin
    insert into public.reach_outs (person_id, day) values (p, public.app_today() - 1);
    raise exception 'FAIL 79c: logged a reach-out on a past day';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  begin
    update public.people set snoozed_until = public.app_today() + 60 where id = p;
    raise exception 'FAIL 79d: snoozed for two months';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  update public.people set snoozed_until = public.app_today() + 7, every_days = 14 where id = p;
  begin
    update public.people set added_on = '2020-01-01' where id = p;
    raise exception 'FAIL 79e: changed the day someone was added';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.reach_outs where id = r;
    raise exception 'FAIL 79f: deleted a reach-out';
  exception when insufficient_privilege then null;
  end;
  perform set_config('test.person_id', p::text, false);
end $$;
reset role;

set role authenticated;
do $$
declare n int;
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.admin_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal1', false);
  select count(*) into n from public.people;
  if n <> 0 then raise exception 'FAIL 80: saw another person''s people'; end if;
  begin
    insert into public.reach_outs (person_id, day) values (current_setting('test.person_id')::uuid, public.app_today());
    raise exception 'FAIL 80b: logged a reach-out for someone else''s person';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  update public.people set name = 'Mine' where id = current_setting('test.person_id')::uuid;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL 80c: changed someone else''s person'; end if;
end $$;
reset role;

set role authenticated;
do $$
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.third_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal2', false);
  update public.people set removed_at = now() where id = current_setting('test.person_id')::uuid;
  begin
    insert into public.reach_outs (person_id, day) values (current_setting('test.person_id')::uuid, public.app_today());
    raise exception 'FAIL 81: logged a reach-out for a removed person';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  begin
    update public.people set removed_at = null where id = current_setting('test.person_id')::uuid;
    raise exception 'FAIL 81b: a removed person came back';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
end $$;
reset role;

-- 82. Weekly reviews: written from the week's Sunday to the Saturday after, ratings 1 to 10, then kept.
set role authenticated;
do $$
declare n int; this_mon date := date_trunc('week', public.app_today())::date; open_mon date;
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.third_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal2', false);
  -- The open week: this week's if today is Sunday, else last week's.
  open_mon := case when extract(isodow from public.app_today()) = 7 then this_mon else this_mon - 7 end;
  insert into public.weekly_reviews (week_start, went_well, ratings) values (open_mon, 'water every day', '{"Body": 7, "Mind": 8}');
  update public.weekly_reviews set hard = 'late nights' where week_start = open_mon;
  begin
    insert into public.weekly_reviews (week_start, went_well) values (open_mon - 14, 'too late');
    raise exception 'FAIL 82: wrote a review for a closed week';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  begin
    insert into public.weekly_reviews (week_start, went_well) values (this_mon + 7, 'too early');
    raise exception 'FAIL 82b: wrote next week''s review';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  begin
    update public.weekly_reviews set ratings = '{"Body": 11}' where week_start = open_mon;
    raise exception 'FAIL 82c: took a rating of 11';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  begin
    update public.weekly_reviews set ratings = '{"Body": "high"}' where week_start = open_mon;
    raise exception 'FAIL 82d: took a rating that isn''t a number';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  begin
    update public.weekly_reviews set week_start = open_mon - 7 where week_start = open_mon;
    raise exception 'FAIL 82e: moved a review to another week';
  exception when insufficient_privilege then null;
  end;
  perform set_config('test.review_week', open_mon::text, false);
end $$;
reset role;
-- Once its window has passed, it's kept as it was (move it back as the owner to test).
update public.weekly_reviews set week_start = week_start - 14 where week_start = current_setting('test.review_week')::date and user_id = current_setting('test.third_id')::uuid;
set role authenticated;
do $$
declare n int;
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.third_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal2', false);
  begin
    update public.weekly_reviews set went_well = 'rewritten' where user_id = current_setting('test.third_id')::uuid;
    raise exception 'FAIL 82f: changed a closed review';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  perform set_config('request.jwt.claim.sub', current_setting('test.admin_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal1', false);
  select count(*) into n from public.weekly_reviews;
  if n <> 0 then raise exception 'FAIL 82g: saw another person''s reviews'; end if;
end $$;
reset role;

-- 83. The authenticator rule covers people, reach-outs and reviews; and the life areas setting is allowed.
set role authenticated;
do $$
declare n int;
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.third_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal2', false);
  insert into public.settings (key, value, effective_from) values ('life_areas', '["Body", "Mind"]', public.app_today());
  perform set_config('request.jwt.claim.aal', 'aal1', false);
  select (select count(*) from public.people) + (select count(*) from public.reach_outs) + (select count(*) from public.weekly_reviews) into n;
  if n <> 0 then raise exception 'FAIL 83: readable before the authenticator step'; end if;
end $$;
reset role;

-- 84. More reach-out and review rules. (The third person has an authenticator from check 68: aal2.)
do $$
declare p uuid;
begin
  insert into public.people (user_id, name, every_days, snoozed_until) values (current_setting('test.third_id')::uuid, 'Grandpa', 14, public.app_today() - 3) returning id into p;
  insert into public.reach_outs (user_id, person_id, day) values (current_setting('test.third_id')::uuid, p, public.app_today() - 2);
  perform set_config('test.gp_id', p::text, false);
end $$;
set role authenticated;
do $$
declare n int; mon date := date_trunc('week', public.app_today())::date; ow date;
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.third_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal2', false);
  -- The open week (this week's on a Sunday, else last week's); its review was saved in check 82 and
  -- moved back, so a fresh row for it can be tried here.
  ow := case when extract(isodow from public.app_today()) = 7 then mon else mon - 7 end;
  -- A person whose snooze has run out can still be changed.
  update public.people set name = 'Grandpa Joe', every_days = 21 where id = current_setting('test.gp_id')::uuid;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL 84: couldn''t change a person whose snooze ran out'; end if;
  begin
    update public.reach_outs set undone_at = now() where person_id = current_setting('test.gp_id')::uuid;
    raise exception 'FAIL 84b: undid a past day''s reach-out';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  begin
    update public.people set user_id = current_setting('test.admin_id')::uuid where id = current_setting('test.gp_id')::uuid;
    raise exception 'FAIL 84c: moved a person to someone else';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.weekly_reviews (week_start) values (ow + 1);
    raise exception 'FAIL 84d: a review week that doesn''t start on Monday';
  exception when check_violation then null;
    when raise_exception then
      if sqlerrm like 'FAIL%' then raise; end if;
  end;
  begin
    insert into public.weekly_reviews (week_start, ratings) values (ow, '{"": 5}');
    raise exception 'FAIL 84e: took a rating with no area name';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' or sqlerrm like '%written from its Sunday%' then raise; end if;
  end;
  begin
    insert into public.weekly_reviews (week_start, ratings) values (ow, '{"Body": 7.5}');
    raise exception 'FAIL 84f: took a rating of 7.5';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' or sqlerrm like '%written from its Sunday%' then raise; end if;
  end;
  begin
    insert into public.weekly_reviews (week_start, ratings) values (ow, '{"a":1,"b":1,"c":1,"d":1,"e":1,"f":1,"g":1,"h":1,"i":1,"j":1,"k":1,"l":1,"m":1}');
    raise exception 'FAIL 84g: took 13 areas';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' or sqlerrm like '%written from its Sunday%' then raise; end if;
  end;
end $$;
reset role;

-- 85. The review window's edges (the owner moves a review's week to test them): the Sunday it opens
-- and the Saturday after are open; the day before and the day after are closed.
do $$
declare mon date := date_trunc('week', public.app_today())::date; d date := public.app_today();
begin
  -- Weeks whose window starts today (its Sunday is today) and ends today (its Saturday after is today).
  perform set_config('test.opens_today', (d - 6)::text, false);
  perform set_config('test.closes_today', (d - 12)::text, false);
  perform set_config('test.closed_yesterday', (d - 13)::text, false);
  perform set_config('test.opens_tomorrow', (d - 5)::text, false);
end $$;
-- The test needs Mondays: run only when today falls so those dates are Mondays (today a Sunday), else check the rule directly.
set role authenticated;
do $$
declare today date := public.app_today(); w date;
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.third_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal2', false);
  if extract(isodow from today) = 7 then
    insert into public.weekly_reviews (week_start, went_well) values (current_setting('test.opens_today')::date, 'opens today');
    begin
      insert into public.weekly_reviews (week_start, went_well) values (current_setting('test.opens_today')::date + 7, 'next');
      raise exception 'FAIL 85: wrote a review before its Sunday';
    exception when raise_exception then
      if sqlerrm like 'FAIL%' then raise; end if;
    end;
  else
    -- On other days: last week's review is open, the week before is closed.
    w := date_trunc('week', today)::date - 7;
    insert into public.weekly_reviews (week_start, went_well) values (w, 'open') on conflict do nothing;
    begin
      insert into public.weekly_reviews (week_start, went_well) values (w - 7, 'closed');
      raise exception 'FAIL 85b: wrote a closed week''s review';
    exception when raise_exception then
      if sqlerrm like 'FAIL%' then raise; end if;
    end;
  end if;
end $$;
reset role;

-- 86. Times are set by the database, not the person; the 40-people limit; writes need the authenticator step.
set role authenticated;
do $$
declare n int; p uuid; x uuid;
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.third_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal2', false);
  insert into public.reach_outs (person_id, day, logged_at, undone_at) values (current_setting('test.gp_id')::uuid, public.app_today(), '2000-01-01', now()) returning id into x;
  select count(*) into n from public.reach_outs where id = x and logged_at > now() - interval '1 minute' and undone_at is null;
  if n <> 1 then raise exception 'FAIL 86: a reach-out kept a forged time'; end if;
  select count(*) into n from public.people where removed_at is null;
  for k in (n + 1)..40 loop
    insert into public.people (name) values ('Person ' || k);
  end loop;
  begin
    insert into public.people (name) values ('Forty-one');
    raise exception 'FAIL 86b: took a 41st person';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  perform set_config('request.jwt.claim.aal', 'aal1', false);
  begin
    insert into public.people (name) values ('Before the step');
    raise exception 'FAIL 86c: added a person before the authenticator step';
  exception when insufficient_privilege then null;
  end;
  update public.people set name = 'x' where id = current_setting('test.gp_id')::uuid;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL 86d: changed a person before the authenticator step'; end if;
end $$;
reset role;

-- 87. Workouts (0013): one workout habit per person, its day result, and goals tied to it.
set role authenticated;
do $$
declare n int; w uuid; wk date := date_trunc('week', public.app_today())::date;
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.third_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal2', false);
  insert into public.habits (card, kind, name, active_from) values ('workout', 'yesno', 'Workout', public.app_today()) returning id into w;
  insert into public.habit_targets (habit_id, target, effective_from) values (w, 3, public.app_today());
  begin
    insert into public.habits (card, kind, name, active_from) values ('workout', 'yesno', 'Workout again', public.app_today());
    raise exception 'FAIL 87: two workout habits';
  exception when unique_violation then null;
  end;
  insert into public.log_entries (habit_id, day) values (w, public.app_today());
  insert into public.goals (title, period, period_start, period_end, measure, habit_key, target) values ('Work out 3 times', 'week', wk, wk + 6, 'days', 'workout', 3);
end $$;
reset role;
-- The server writes the day result under "workout".
insert into public.day_summaries (user_id, day, key, value, target, met) values (current_setting('test.third_id')::uuid, public.app_today() - 1, 'workout', 1, 3, true);
do $$
declare n int;
begin
  select count(*) into n from public.day_summaries where user_id = current_setting('test.third_id')::uuid and key = 'workout';
  if n <> 1 then raise exception 'FAIL 87b: the workout day result wasn''t saved'; end if;
end $$;

-- 88. Claude (0014): each person sees only their own chat, notes, actions, suggestions and usage.
set role authenticated;
do $$
declare n int; a uuid; m uuid; pr uuid;
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.admin_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal2', false);
  insert into public.claude_messages (role, content) values ('user', 'hello');
  insert into public.claude_memory (note, added_by) values ('Lifts on Tuesdays', 'claude_dashboard') returning id into m;
  insert into public.claude_actions (source, tool, input, result, ok, summary, undo)
    values ('claude_dashboard', 'log_habit', '{}', '{}', true, 'Logged water', '[{"kind":"water","delta":-1}]') returning id into a;
  insert into public.claude_proposals (kind, payload, status) values ('goal', '{"title":"Read"}', 'accepted') returning id into pr;
  insert into public.claude_usage (model, input_tokens, output_tokens, cost_cents) values ('m', 10, 5, 0.01);
  perform set_config('test.c_action', a::text, false);
  perform set_config('test.c_note', m::text, false);
  perform set_config('test.c_prop', pr::text, false);
  select count(*) into n from public.claude_proposals where id = pr and status = 'open' and decided_at is null;
  if n <> 1 then raise exception 'FAIL 88: a suggestion was added already decided'; end if;

  perform set_config('request.jwt.claim.sub', current_setting('test.third_id'), false);
  select (select count(*) from public.claude_messages) + (select count(*) from public.claude_memory) + (select count(*) from public.claude_actions)
       + (select count(*) from public.claude_proposals) + (select count(*) from public.claude_usage) into n;
  if n <> 0 then raise exception 'FAIL 88b: saw someone else''s Claude rows'; end if;
  update public.claude_memory set removed_at = now() where id = m;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL 88c: removed someone else''s note'; end if;
  begin
    insert into public.claude_messages (user_id, role, content) values (current_setting('test.admin_id')::uuid, 'assistant', 'forged');
    raise exception 'FAIL 88d: wrote into someone else''s chat';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- 89. Undo, removal and a decision are final; usage and messages can't be changed or deleted.
set role authenticated;
do $$
declare n int; a uuid := current_setting('test.c_action')::uuid; m uuid := current_setting('test.c_note')::uuid; pr uuid := current_setting('test.c_prop')::uuid;
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.admin_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal2', false);
  update public.claude_actions set undone_at = '2000-01-01' where id = a;
  select count(*) into n from public.claude_actions where id = a and undone_at > now() - interval '1 minute';
  if n <> 1 then raise exception 'FAIL 89: the undo time wasn''t set by the database'; end if;
  begin
    update public.claude_actions set undone_at = null where id = a;
    raise exception 'FAIL 89b: took an undo back';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  begin
    update public.claude_actions set summary = 'changed' where id = a;
    raise exception 'FAIL 89c: changed an action''s summary';
  exception when insufficient_privilege then null;
  end;
  update public.claude_memory set removed_at = now() where id = m;
  begin
    update public.claude_memory set removed_at = null where id = m;
    raise exception 'FAIL 89d: a removed note came back';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  update public.claude_proposals set status = 'dismissed' where id = pr;
  begin
    update public.claude_proposals set status = 'accepted' where id = pr;
    raise exception 'FAIL 89e: a suggestion was decided twice';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  begin
    update public.claude_usage set cost_cents = 0;
    raise exception 'FAIL 89f: changed usage';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.claude_usage;
    raise exception 'FAIL 89g: deleted usage';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.claude_usage (model, input_tokens, output_tokens, cost_cents) values ('m', 0, 0, -5);
    raise exception 'FAIL 89h: negative usage lowered the spend';
  exception when check_violation then null;
  end;
  begin
    update public.claude_messages set content = 'x';
    raise exception 'FAIL 89i: changed a message';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- 90. An undo is only for today's actions that have one.
insert into public.claude_actions (user_id, source, tool, input, result, ok, summary, undo, day)
  values (current_setting('test.admin_id')::uuid, 'claude_dashboard', 'log_habit', '{}', '{}', true, 'Yesterday', '[]', public.app_today() - 1),
         (current_setting('test.admin_id')::uuid, 'claude_dashboard', 'log_habit', '{}', '{}', true, 'No undo', null, public.app_today());
set role authenticated;
do $$
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.admin_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal2', false);
  begin
    update public.claude_actions set undone_at = now() where summary = 'Yesterday';
    raise exception 'FAIL 90: undid yesterday''s action';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  begin
    update public.claude_actions set undone_at = now() where summary = 'No undo';
    raise exception 'FAIL 90b: undid an action with no undo';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
end $$;
reset role;

-- 91. The cap is the admin's to set; entries keep who made them; nothing before the authenticator step.
set role authenticated;
do $$
declare n int; w uuid;
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.admin_id'), false);
  perform set_config('request.jwt.claim.aal', 'aal2', false);
  begin
    update public.profiles set claude_cap_cents = 100000 where user_id = current_setting('test.admin_id')::uuid;
    raise exception 'FAIL 91: raised own Claude cap';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub', current_setting('test.third_id'), false);
  select id into w from public.habits where card = 'workout' limit 1;
  insert into public.log_entries (habit_id, day, source) values (w, public.app_today(), 'claude_dashboard');
  insert into public.log_entries (habit_id, day, source) values (w, public.app_today(), 'made_up');
  select count(*) into n from public.log_entries where habit_id = w and day = public.app_today() and source = 'claude_dashboard';
  if n <> 1 then raise exception 'FAIL 91b: Claude''s entry lost its source'; end if;
  select count(*) into n from public.log_entries where habit_id = w and day = public.app_today() and source = 'made_up';
  if n <> 0 then raise exception 'FAIL 91c: kept a made-up source'; end if;
  perform set_config('request.jwt.claim.aal', 'aal1', false);
  begin
    insert into public.claude_messages (role, content) values ('user', 'before the step');
    raise exception 'FAIL 91d: wrote to the chat before the authenticator step';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

select 'All 91 database checks passed' as result;
