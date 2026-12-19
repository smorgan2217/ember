# Backlog

## Needed from other projects

- **Coparent Sidekick: private calendar feed link** per parent, resettable if it leaks. Built in the Coparent Sidekick repo before Ember's Milestone 2.

## Fixes needed in approved documents

- **Architecture, Testing:** browser tests were to be Playwright covering sign-in, logging, undo and theme on every push; today they are a Puppeteer layout check, with signed-in flows waiting for a test Supabase project (DECISIONS 2026-12-19). Needs Seth's approval.
- **Architecture, Notifications (weak signal):** "a tap is never lost"; a tap that reaches Ember after its day has ended is not added. Waiting on Seth's call.

- **Architecture, Data model:** says day summaries are "written once at midnight"; they are written on the first visit after midnight (same result, DECISIONS 2026-12-19). Needs Seth's approval to update.
- **Architecture, Security and privacy:** says the secret key is used only in scheduled jobs; it is also used for invites, account removal and writing day summaries (see DECISIONS, 2026-12-18 and 2026-12-19). Needs Seth's approval to update.

## Ideas

- A way for the admin to reset someone's lost authenticator from Settings (today it is done in Supabase, Authentication > Users).
- A per-account limit on wrong sign-in and authenticator codes (from the Sprint 1.2b review; Supabase's own limits see Vercel's servers, not the visitor).
- A repair job that re-summarizes a chosen closed day, needed before Apple Health or Claude tools write to past days (from the Sprint 1.4 review).
- Open the Home Screen app with no connection at all (a service worker caching the app and today's data).
- A test Supabase project so browser tests can cover sign-in, logging, undo and the offline outbox.
- A streak for each supplement (the spec mentions one; only the "all supplements" streak exists).
- Send waiting taps in one batch (each tap reloads the day today; fine for now, lighter on weak signal).
- Phone: an edge menu like the desktop one (Seth asked 2026-12-19); design options on the canvas first.

## Known issues

- None yet.
