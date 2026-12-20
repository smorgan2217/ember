# Backlog

## Needed from other projects

- **Coparent Sidekick: private calendar feed link** per parent, resettable if it leaks. Built in the Coparent Sidekick repo before Ember's Milestone 2.

## Fixes needed in approved documents

- **Architecture, Security:** the secret key's uses gain a sixth: writing feed events (the Security section also still says the service key is used "only in scheduled jobs"). Sprint 2.2 adds a seventh: reading and writing the Life calendar copy and the Google connection. And Calendar sync step 2 says "change tokens"; the build reads the kept window instead (DECISIONS, Sprint 2.2). For Seth's approval at the Milestone 2 gate. (The refresh timing was settled by Seth on December 19: on demand.)


## Scheduled later

- **Week: fill in a habit for an earlier day** from the week grid (in the spec). Not in Sprint 2.3; planned for Milestone 3 with habit goals.

- **Colour tokens:** Week and a few other screens write the orange and kids' tint as fixed values; move them into tokens so all three themes can tune them (review 2.3 note).

## Ideas

- Privacy page: update before Milestone 4, when the in-app Claude can read calendar events and logs (say what's sent to Anthropic and why).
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
