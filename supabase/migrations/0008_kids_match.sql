-- Ember 0008: which events on a calendar mean "the kids are with you" (Sprint 2.3 follow-up)
-- Apply in Supabase: SQL Editor > New query > paste this file > Run.

-- A co-parenting calendar holds both parents' time. With kids_match set (for example "with Seth"),
-- only events whose name includes it count as kids' days. Empty means every event counts, as before.
alter table public.calendar_feeds
  add column kids_match text
  check (kids_match is null or char_length(kids_match) between 1 and 60);

-- People may set it on their own feeds (row rules already limit them to their own).
grant insert (kids_match) on public.calendar_feeds to authenticated;
grant update (kids_match) on public.calendar_feeds to authenticated;
