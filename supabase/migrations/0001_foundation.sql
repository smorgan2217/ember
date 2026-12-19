-- Ember 0001: accounts and invites (Sprint 1.1)
-- Apply in Supabase: SQL Editor > New query > paste this file > Run.
-- Safe to run once on a new project.

-- Profiles: one per account. Users can read their own and change only their first name.
create table public.profiles (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  email      text not null unique,
  first_name text check (char_length(first_name) <= 40),
  is_admin   boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profiles: read own"
  on public.profiles for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy "profiles: update own"
  on public.profiles for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Only the first name can be changed by the user; email and admin flag cannot.
revoke update on public.profiles from authenticated, anon;
grant update (first_name) on public.profiles to authenticated;
revoke insert, delete on public.profiles from authenticated, anon;

-- A profile is created automatically for every new account.
-- Invite-only guard: an account can only be created for an address whose invite was just
-- accepted, except the very first account (the admin), created by hand in the dashboard.
-- This backs up the "Allow new users to sign up" setting being off in Supabase.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.profiles)
     and not exists (
       select 1 from public.invites i
       where i.email = lower(new.email)
         and i.accepted_at is not null
         and i.revoked_at is null
     ) then
    raise exception 'Ember is invite only: % has no accepted invite', new.email;
  end if;

  insert into public.profiles (user_id, email, first_name)
  values (new.id, lower(new.email), nullif(trim(new.raw_user_meta_data ->> 'first_name'), ''));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Invites: only the server (with the secret key) reads or writes these.
-- Row-level security is on with no policies, so signed-in users can't see them.
create table public.invites (
  id               uuid primary key default gen_random_uuid(),
  email            text not null,
  token_hash       text not null unique,
  invited_by       uuid references auth.users (id) on delete set null,
  created_at       timestamptz not null default now(),
  expires_at       timestamptz not null,
  accepted_at      timestamptz,
  accepted_user_id uuid references auth.users (id) on delete set null,
  revoked_at       timestamptz
);

create index invites_email_idx on public.invites (email);

alter table public.invites enable row level security;
revoke all on public.invites from authenticated, anon;
