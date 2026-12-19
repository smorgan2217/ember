-- Ember 0002: enforce the authenticator app in the database (Sprint 1.2b)
-- Apply in Supabase: SQL Editor > New query > paste this file > Run.
--
-- Someone who turned on an authenticator app must have passed that step (session level "aal2")
-- before the database returns or changes any of their data. People without one are unaffected.
-- Without this, anyone who could read their email could skip the app's authenticator page
-- and call the database directly.

create function public.mfa_satisfied()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    coalesce((select auth.jwt() ->> 'aal'), 'aal1') = 'aal2'
    or not exists (
      select 1 from auth.mfa_factors f
      where f.user_id = (select auth.uid()) and f.status = 'verified'
    );
$$;

revoke all on function public.mfa_satisfied() from public, anon;
grant execute on function public.mfa_satisfied() to authenticated;

-- Restrictive: applies on top of every other rule, for reads and writes.
-- Every table that holds a person's data gets this policy (see CLAUDE.md).
create policy "profiles: authenticator step passed"
  on public.profiles as restrictive
  for all
  to authenticated
  using ((select public.mfa_satisfied()))
  with check ((select public.mfa_satisfied()));
