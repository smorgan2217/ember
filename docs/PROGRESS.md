# Progress

Newest first.

## 2026-12-19 — Sprint 1.3 Logging built (0.1.7)

- **Built:** migration `0003_logging.sql` (habits, dated targets, log entries with undo marks, the day's top three; own rows only, the authenticator rule, no deletes, only listed columns changeable). Today's Water, Supplements and Top 3 cards and the edge menu's Water and Habits panels and rings use real data. Taps show at once and save in order; the screen settles on what was saved; reopening the window reloads the day, so the other device's taps appear. Empty cards set up in place (water goal, supplements with time of day, priorities typed in place). Settings > Habits: water goal and name with history, supplements renamed, reordered, timed and removed (removal keeps past days). A short message shows if a save fails.
- **Independent review** (`docs/reviews/2026-12-19-sprint-1.3-logging.md`). Fixed: if today's data can't load (for example before 0003 is applied), the app still opens and the cards say to reload, instead of every page failing; the database now guards history itself (only today can be logged, undone or edited, targets only from today on, a removal can't be backdated or reversed, who and when are set by the database); after a failed save the screen goes back to what the server has; a new calendar day refreshes the header; Escape no longer saves an edit; renaming water no longer adds a goal-history entry; supplement actions check they are given a supplement; the Settings preview never saves and is labelled sample; the Water panel shows a bar for goals over 12; up to 30 supplements. Left as notes: water setup is two writes (a retry repairs it); the focus refresh relies on Next.js running saves one at a time.
- **Still sample:** plan, workout, fuel, check-in, gratitude, connection, this week and streaks (labelled).
- **Checks:** 21 unit tests (including targets in force on a day, retired supplements on earlier days, undone taps not counted) and 33 database checks pass (history kept, no second water habit, no deleting or editing a logged value, no cross-person reads or writes, authenticator rule on the new tables, and the history guards below). First-run setup and logging walked through in the preview at 1440 by 780; Settings habits previewed. Type check, lint and build clean.
- **Not checked here:** saving against the live Supabase project, until Seth applies 0003.
- **Seth's setup:** apply `supabase/migrations/0003_logging.sql` (SQL Editor > New query > paste > Run; expect "Success. No rows returned").
- **Deviations:** top three reordering by drag and "move to tomorrow" are left for Sprint 1.4 with the day rollover (backlog).
- **Next:** Seth's check of 1.3, then Sprint 1.4 Reflection and streaks.

## 2026-12-18 — Sprint 1.2b natural water motion (0.1.6)

- **Changed:** Seth found the 0.1.5 wave "a cartoon ocean". The surface is now drawn each frame from three damped motions of water in a glass (side-to-side slosh, a centre bob, fine travelling ripples) as a smooth curve. Six motions (set down, slid, tapped, wobble, barely touched, small splash), one picked at random per tap with every value varied by about 20 percent; the hop's height, lean and timing vary too. Settles in about a second; reduced-motion users get no movement.
- **Checks:** six taps recorded frame by frame in a real browser and drawn out: each differs, the surface stays smooth, and all are flat by about 1.2 s. Type check, lint and build clean.

## 2026-12-18 — Sprint 1.2b water motion and more inner scrolling (0.1.5)

- **Built:** water glass hop and settling wave on every add or remove (Today card and the menu's Water panel), with no wave once full and none for people who turn on reduced motion in their system settings. Grateful for, Connection and This week scroll inside their cards on short windows.
- **Seth's setup:** Supabase steps for 0.1.3 done (migration 0002 applied, code in the email, code length and expiry, authenticator on).
- **Checks:** the wave's motion checked in a real browser (full wave at the start, flat after 1.7 s); type check, lint and build clean.
- **Next:** Seth's check of 1.2b.

## 2026-12-18 — Sprint 1.2b fixes from Seth's first look (0.1.4)

- **Fixed:** panels whose height was close to the bar's (Settings, Habits) collided with the bar's corners. Panels now either sit 48 px inside the bar at each end (Habits and Settings capped at 400 px and scroll inside) or reach at least 32 px past it (Claude); a short window turns a tall panel into a short one. Bar open is slower (620 ms, softer spring) and close glides with no bounce (480 ms). Today's plan, Supplements and the gratitude lines scroll or shrink inside their cards when the window is short.
- **Checks:** every panel captured beside the bar at 1440 by 780 and 1440 by 600; no card content spills out at 660, 700 or 740 tall; Today is the window height from 640 up. Type check, lint and build clean.
- **Next:** Seth's check of 1.2b (setup steps under 0.1.3 below).

## 2026-12-18 — Sprint 1.2b Navigation and sign-in built (0.1.3)

- **Built:** the edge menu from the approved canvas (resting tab, icon bar, sliding name labels, panels for Water, Move, Habits, Claude and Settings; one dark surface with curved joins, halo and spring motion; Escape or a click elsewhere closes it; keyboard reachable). Today has no header, fills the window, and gains a "This week" card; Claude moved from a column to the menu panel, with Reply on Today's Claude card opening it. Phone keeps the bottom bar and gets a top-right gear.
- **Sign-in:** 6-digit email code (the link still works). Optional authenticator app in Settings > Account, with an authenticator step after sign-in, enforced in the app and in the database (`supabase/migrations/0002_mfa.sql`, not yet applied).
- **Checks:** measured in a real browser: Today is exactly the window height at 1440 by 780, 1440 by 900, 1280 by 800 and 1920 by 1080 (no scrolling); 1440 by 720 is 2 px over and 1100 by 800 scrolls 14 px, both acceptable. Menu stages screenshotted in all three themes; phone at 390 has no sideways overflow. 14 unit tests and 18 database checks pass; type check, lint and build are clean.
- **Independent review:** of the sign-in and authenticator changes (`docs/reviews/2026-12-18-sprint-1.2b-sign-in.md`). Fixed: the must-fix (authenticator check now verified by Supabase's server, not the cookie), the missing CLAUDE.md rule plus a database check, a second authenticator, the sign-in form sticking, the exported unchecked lookup. Accepted for now: no app-side limit on code guessing (DECISIONS; backlog).
- **Seth's setup for 0.1.3:**
  1. Supabase > SQL Editor > New query: paste `supabase/migrations/0002_mfa.sql`, Run. Expect "Success. No rows returned".
  2. Authentication > Emails > Magic Link: add the line `Or type this code: {{ .Token }}` above the link. Keep the existing `{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=email` link. Save.
  3. Authentication > Sign In / Providers > Email: Email OTP length 6, Email OTP expiration 600 seconds. Save.
  4. Authentication > Multi-Factor: TOTP (app authenticator) enabled (on by default).
- **Not checked here:** the code and authenticator flows against the live Supabase project.
- **Deviations:** new sprint 1.2b added between 1.2 and 1.3 at Seth's request (DECISIONS 2026-12-18).
- **Next:** Seth applies migration 0002 and updates the sign-in email template, then checks 1.2b. Sprint 1.3 Logging after his go-ahead.

## 2026-12-18 — Sprint 1.2 Ember shell built (0.1.2)

- **Built:** the full Today screen from the approved design, with sample content labelled "Sample" on every card: day header and ring, Top 3, Today's plan with locked feed events, workout experiment, water, supplements, fuel, check-in, gratitude, connection, streaks and the Claude column. Taps change only the screen until Sprints 1.3 and 1.4 wire real data. Desktop uses the design's four-column grid; tablet widths pair cards of similar height in two columns; the phone shows one column in the spec's order with the bottom tab bar (Today, Week, Claude, 2027). Unbuilt tabs show as coming later.
- **Themes:** Light, Dark and Classic Dark, picked in Settings > Appearance and remembered on the device (cookie read on the server, so no flash on load).
- **Checks:** measured in a real browser: desktop is exactly 900 px tall at 1440 by 900 (no scrolling), nothing clipped or overflowing sideways at 1440, 1280, 1024 or 390 wide. Screenshots checked in all three themes at desktop and phone sizes. 14 unit tests and 13 database checks pass; type check, lint and build are clean.
- **Not checked here:** the signed-in Settings page and the theme picker in a real session, since that needs the live Supabase project. Seth's check covers them.
- **Deviations:** none from the plan. A development-only `/preview/today` page renders Today with sample data for layout checks; it returns "not found" in production.
- **Sprint 1.1 check:** Seth ran the 1.1 checklist and it passed, apart from Safari on his Mac not reaching the site (likely a stale DNS cache; the phone works). Signing in opens on whichever device taps the link; the 6-digit code idea in the backlog would let him sign in on the laptop with a code from the phone.
- **Next:** Seth's check of 1.2, then Sprint 1.3 Logging after his go-ahead.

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
