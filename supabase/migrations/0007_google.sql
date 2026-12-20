-- Ember 0007: the Google connection for the Life calendar (Sprint 2.2)
-- Apply in Supabase: SQL Editor > New query > paste this file > Run.

-- One Google connection per person. The refresh token is encrypted by the app before it is
-- stored (TOKEN_ENCRYPTION_KEY in Vercel), and nobody signed in can read it: people can see
-- only that they're connected, to which account, and how the last sync went. Only the server
-- writes this table.
create table public.google_connections (
  user_id          uuid primary key references auth.users (id) on delete cascade,
  google_email     text not null default '',
  refresh_token    text not null,              -- encrypted (AES-256-GCM), never sent to the browser
  calendar_id      text,                        -- the "Life" calendar Ember created in that account
  connected_at     timestamptz not null default now(),
  last_synced_at   timestamptz,
  refreshing_until timestamptz,                 -- one sync at a time
  fail_count       integer not null default 0,
  last_error       text
);

alter table public.google_connections enable row level security;
create policy "google_connections: read own" on public.google_connections for select to authenticated using (user_id = (select auth.uid()));
create policy "google_connections: authenticator step passed" on public.google_connections as restrictive for all to authenticated
  using ((select public.mfa_satisfied())) with check ((select public.mfa_satisfied()));
revoke all on public.google_connections from anon, authenticated;
grant select (user_id, google_email, calendar_id, connected_at, last_synced_at, fail_count, last_error) on public.google_connections to authenticated;

-- Replaces the stored copy of a person's Life calendar in one step (used by the server after
-- reading Google), so a reader never sees it half-replaced. Only the server can call it.
create or replace function public.replace_life_events(p_user uuid, p_rows jsonb)
returns void
language plpgsql
set search_path = ''
as $$
begin
  -- Holds the connection while replacing; if it's gone (disconnected meanwhile), keep nothing.
  perform 1 from public.google_connections where user_id = p_user for update;
  if not found then
    delete from public.events where user_id = p_user and source = 'life';
    return;
  end if;
  delete from public.events where user_id = p_user and source = 'life';
  insert into public.events (user_id, source, uid, title, location, all_day, starts_at, ends_at, start_day, end_day, updated_at)
  select p_user, 'life', r.uid, left(coalesce(r.title, ''), 300), left(coalesce(r.location, ''), 300), r.all_day, r.starts_at, r.ends_at, r.start_day, r.end_day, now()
  from jsonb_to_recordset(p_rows) as r(uid text, title text, location text, all_day boolean, starts_at timestamptz, ends_at timestamptz, start_day date, end_day date);
end;
$$;
revoke all on function public.replace_life_events(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.replace_life_events(uuid, jsonb) to service_role;
