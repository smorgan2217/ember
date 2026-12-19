# Progress

Newest first.

## 2026-12-18 — Sprint 1.1 Foundation built (0.1.1)

- **Built:** Next.js 16 app with the Ember theme (Classic Dark for now, all three themes as colour tokens) and the ember glow; invite-only emailed-link sign-in; invite acceptance page (first name, one-time link, 7 days); Settings with Account (email, first name edited in place, sign out), admin-only Invites (send, resend, cancel, status) and About (version); a Today placeholder labelled as sample; route protection in `src/proxy.ts`; search engines blocked.
- **Database:** `supabase/migrations/0001_foundation.sql` (profiles, invites, row rules, invite-only guard). Not yet applied; Seth applies it.
- **Tests:** 11 unit tests pass (invites, Mountain Time days including daylight saving, redirect safety). 13 database rule tests pass against local Postgres (`supabase/tests/run.sh`). Type check, lint and production build are clean. Signed-in screens could not be viewed here without a Supabase project; sign-in and invite pages were checked at desktop and phone sizes.
- **Independent review:** a fresh agent reviewed sign-in, invites and database rules. Fixed: invite-only now also enforced in the database; open redirect via tab characters; account check through rate-limit messages; sign-out now ends only this device's session; a failed resend no longer kills the earlier link; refreshed session kept on redirects; first-name length limit; sign-in email error on invite acceptance. Setup steps now cover the Supabase settings the review flagged.
- **Deviations:** invites use Ember's own table rather than Supabase's invite email, because Supabase links can't last 7 days. Removing an account (in the spec) is moved to Sprint 1.4.
- **Next:** Seth's setup (Supabase, Vercel, domain, email), then his check of 1.1. Sprint 1.2 Ember shell after his go-ahead.

## 2026-12-18 — Milestone 0 closed (no version)

- **Done:** design direction chosen (Ember), architecture, spec and build plan written and approved in Claude chat, then copied into this repo.
- **Tests:** none yet.
- **Deviations:** none.
- **Next:** Sprint 1.1 Foundation. Needs Seth's setup first: GitHub repo, Vercel project, GoDaddy `ember` record, Supabase project (see `docs/PLAN.md`, What Seth sets up).
