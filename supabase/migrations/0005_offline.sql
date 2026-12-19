-- Ember 0005: safe replays of taps saved on the phone while offline (Sprint 1.5)
-- Apply in Supabase: SQL Editor > New query > paste this file > Run.
--
-- A tap made with a weak connection is kept on the device and sent again later. If the first
-- send actually reached the server, the second must not count twice, so each tap carries an id
-- made on the device, and the database refuses to record the same id twice.

alter table public.log_entries add column client_id uuid;
alter table public.log_entries add column undo_client_id uuid; -- the tap that undid this entry
create unique index log_entries_client_id on public.log_entries (user_id, client_id) where client_id is not null;
create unique index log_entries_undo_client_id on public.log_entries (user_id, undo_client_id) where undo_client_id is not null;
grant update (undo_client_id) on public.log_entries to authenticated;

alter table public.daily_items add column client_id uuid;
create unique index daily_items_client_id on public.daily_items (user_id, client_id) where client_id is not null;

-- Swap only when the first slot still holds what the person moved, so a repeated swap
-- doesn't put the items back.
drop function public.swap_top3(smallint, smallint);
create function public.swap_top3(a smallint, b smallint, expected text default null)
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
  if expected is not null and not exists (
    select 1 from public.daily_items
     where user_id = (select auth.uid()) and day = today and list = 'top3' and position = a and text = expected
  ) then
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

revoke all on function public.swap_top3(smallint, smallint, text) from public, anon;
grant execute on function public.swap_top3(smallint, smallint, text) to authenticated;
