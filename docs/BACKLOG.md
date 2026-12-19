# Backlog

## Needed from other projects

- **Coparent Sidekick: private calendar feed link** per parent, resettable if it leaks. Built in the Coparent Sidekick repo before Ember's Milestone 2.

## Fixes needed in approved documents

- **Architecture, Data model:** says day summaries are "written once at midnight"; they are written on the first visit after midnight (same result, DECISIONS 2026-12-19). Needs Seth's approval to update.
- **Architecture, Security and privacy:** says the secret key is used only in scheduled jobs; it is also used for invites (see DECISIONS, 2026-12-18). Needs Seth's approval to update.

## Ideas

- A way for the admin to reset someone's lost authenticator from Settings (today it is done in Supabase, Authentication > Users).
- A per-account limit on wrong sign-in and authenticator codes (from the Sprint 1.2b review; Supabase's own limits see Vercel's servers, not the visitor).
- A repair job that re-summarizes a chosen closed day, needed before Apple Health or Claude tools write to past days (from the Sprint 1.4 review).
- Phone: open Claude and the rings from the bottom bar the way the edge menu does on desktop.

## Known issues

- None yet.
