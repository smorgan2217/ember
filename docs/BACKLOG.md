# Backlog

## Needed from other projects

- **Coparent Sidekick: private calendar feed link** per parent, resettable if it leaks. Built in the Coparent Sidekick repo before Ember's Milestone 2.

## Fixes needed in approved documents

- **Architecture, Calendar sync / Spec, Calendar:** "every 15 minutes" is every 15 minutes while Ember is open, with no background job until Milestone 5 (DECISIONS, Sprint 2.1). The secret key's uses gain a sixth: writing feed events (ARCHITECTURE's Security section also still says the service key is used "only in scheduled jobs"). For Seth's approval at the Milestone 2 gate.


## Ideas

- Shopping list: a particular store's own aisle order (for example the store Seth shops at), after the standard order is in use (Milestone 4 or later).
- A way for the admin to reset someone's lost authenticator from Settings (today it is done in Supabase, Authentication > Users).
- A per-account limit on wrong sign-in and authenticator codes (from the Sprint 1.2b review; Supabase's own limits see Vercel's servers, not the visitor).
- A repair job that re-summarizes a chosen closed day, needed before Apple Health or Claude tools write to past days (from the Sprint 1.4 review). Late taps (0.1.11) already re-score their own day with `rescoreDay`; the repair job can reuse it.
- Open the Home Screen app with no connection at all (a service worker caching the app and today's data).
- A test Supabase project so browser tests can cover sign-in, logging, undo and the offline outbox.
- A streak for each supplement (the spec mentions one; only the "all supplements" streak exists).
- Send waiting taps in one batch (each tap reloads the day today; fine for now, lighter on weak signal).

## Known issues

- None yet.
