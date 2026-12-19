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

select 'All 18 database checks passed' as result;
