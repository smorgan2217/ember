# Progress

Newest first.

## 2026-12-22 — Sprint 4.2 built: Claude's tools and chat (0.4.1)

- **Seth:** "key added. Continue."
- **Built:**
  - Database update `0014_claude.sql`: chat messages, Claude's notes, every Claude action, suggestion cards and usage, each private to its person. Undo, removing a note and deciding a suggestion are final. Each person has a monthly cap (default $10). Log entries keep who made them (the app or a Claude).
  - The tool layer (`src/lib/claude/`): the twelve tools from ARCHITECTURE. Logs and the top three go through the same path as the app's taps. Feed events can't be changed. Every call is recorded in `claude_actions`.
  - The chat (`claude-actions.ts`), with AGENT.md's instructions (a test ties the two), fresh data each message, the last 20 messages and up to six tool rounds. Usage is saved and the cap checked each round.
  - The edge menu's Claude panel, on the phone and the computer: the chat, receipts with Undo, suggestion cards with Accept and Dismiss, quick replies by time of day, a typing state and this month's spend.
  - Today's Claude card shows the latest message, with one button that fits it and opens the panel.
  - Settings shows Claude's spend this month against the cap.
- **Checks:** 142 unit tests, 91 database checks, type check, lint, build, layout, outbox; screenshots of the panel at 1440 by 780 and on the phone.
- **Independent review** (`docs/reviews/2026-12-22-sprint-4.2-claude-chat.md`): ready after the listed fixes. All three must-fixes are fixed; see its Outcome.
- **Deviations:**
  - The admin's per-person cap control is held back until Seth approves the secret-key use it needs.
  - The check-in card's earlier-today line hides on short computer windows, so Today still fits at 1280 by 720 in the evening.
- **Database update 0014** applied by Seth on December 22, 2026 ("Migration done.").
- **Waiting on Seth:** trying the chat, and whether to approve the secret-key use for the admin's cap control. Next: Sprint 4.3 on his "continue".

## 2026-12-21 — Sprint 4.1: Milestone 4 designs on the canvas

- **Seth:** "Approve. Start." (the Milestone 4 sprint plan)
- On the Ember design canvas, page "Milestone 4 options" (sample data, three themes as a board setting, tappable states): Claude on the computer (A column on Today, B card plus edge panel, C a Claude page), Claude on the phone (A tab, B sheet), Notes and the gratitude archive (A side by side, B journal by day), the shopping list (A grouped by store, B one store at a time), the meal-prep page (A pick then plan, B week board) with Fuel's "Plan ready".
- **Seth's picks** (December 22): Claude as built today, in the edge menu's panel on phone and computer; shopping A; meal prep A3 (drawn as a second round, phone first); Notes B.
- **Sprint 4.1 done.** Next: Sprint 4.2 on Seth's "continue", after he adds the Anthropic API key in Vercel.

## 2026-12-21 — Milestone 3 approved; Milestone 4 planned

- **Seth:** "Approve, start Milestone 4."
- Milestone 3 closed (0.3.8). Milestone 4 sprint plan proposed in PLAN; waiting on Seth's approval and the Anthropic API key before Sprint 4.2.

## 2026-12-21 — Sprint 3.7 built: workouts count (0.3.8)

- **Seth:** "continue." (after choosing "Fix before the gate" for workouts)
- **Built:**
  - Database update `0013_workouts.sql`: a workout habit (one each; its target is workouts a week), "workout" as a day result, and goals tied to workouts.
  - A day with a rated session or a logged workout counts; day closing, re-scoring and late taps include sessions.
  - The Workout card shows this week's count against the target (beside the title while an experiment runs) and weeks in a row; with nothing running it has Log a workout. Settings > Habits > Workouts sets the target.
  - This week and the Week grid have a Workout row (rest days blank); the 2027 map has Workouts; goals can use it.
- **Checks:** 117 unit tests, 87 database checks, type check, lint, build, layout, outbox; screenshots at 1440 by 780 and 1280 by 720.
- **Database update 0013** applied by Seth on December 21, 2026 ("migration done.").
- **Next:** days of real use, then Seth's approval of Milestone 3.

## 2026-12-20 — Sprint 3.6, Milestone 3 gate: tests, review, fixes (0.3.7)

- **Seth:** "Migration done. Continue."
- **Full tests:** 112 unit tests (in Mountain Time, UTC, UTC+14 and UTC−11), 86 database checks, type check, lint, build, layout, outbox: all pass.
- **Independent gate review** (`docs/reviews/2026-12-20-milestone-3-gate.md`): ready after the listed fixes. Data safety holds across all 20 tables.
- **Fixed in code:** opening a past day on Week no longer re-scores it unless an entry was added after it was last scored (re-scores now stamp their time); filling in an entry sends an ID so trying again after a lost reply doesn't add it twice; the edge menu's Move ring shows the running experiment's sessions (it showed a made-up 3/4); Supplements and Gratitude keep room on a 1280 by 720 screen; Notes in the edge menu says "Later".
- **Waiting on Seth:** approvals for the document differences (BACKLOG, "Fixes needed in approved documents"), where Notes and the gratitude archive go, when workouts count in the week and streaks; then days of use and his approval.

## 2026-12-20 — Sprint 3.5 built: reach-outs, weekly review, the 2027 screen (0.3.6)

- **Seth:** "Migration done. Continue."
- **Built:**
  - Database update `0012_people_reviews.sql`: people (how, how often, snooze), a log of reach-outs (today only for the signed-in client), weekly reviews (written from the week's Sunday to the Saturday after, then kept), and the life areas setting.
  - Today: the Connection card, option A (due first, Done through the outbox, edits in place); the weekly review in the top-right card from Sunday 6 pm through Monday while unsaved (phone: under the date).
  - Week: the weekly review in the side column (on other weeks, that week's saved review); on tablet and phone too.
  - Settings: Life areas.
  - The 2027 screen: each habit's year of days (pick a habit), best runs, saved reviews, and the running experiment under Now. Sample parts are gone.
- **Independent review** (`docs/reviews/2026-12-20-sprint-3.5-reach-outs-review.md`): nothing that crosses people's data. Two must-fixes, both fixed: a person whose snooze had run out couldn't be changed; an untouched draft on another device could blank out a saved review (drafts are now written only by typing, kept per person, dropped when the review was saved since, and cleared at sign-out). Should-fixes fixed: undo keeps a newer Done from another device; the first save can't collide; checks 84 to 86. Notes in BACKLOG.
- **Checks:** 112 unit tests (also under UTC), 86 database checks, type check, lint, build, layout, outbox; screenshots of Today (default, a person open, the review at 1440 by 780 and 1280 by 720), Week, 2027 and the phone.
- **Database update 0012** applied by Seth on December 20, 2026 ("Migration done. Continue.").
- **Next:** Sprint 3.6, the Milestone 3 gate.

## 2026-12-20 — Sprint 3.4 built: workout experiments (0.3.5)

- **Seth:** "Continue." (after applying update 0010)
- **Built:**
  - Database update `0011_experiments.sql`: experiments (ideas up to 15, one running at a time, finished ones kept as they were) and sessions (one 1–10 rating a day, today only for the signed-in client).
  - Today: the Workout card, option B (a bar per day, average line, Log session and Change plan in place; from day 7, the review with keep, tweak or drop in place). With nothing running, it offers the next ideas to start. On the desktop it scrolls inside itself when opened, so Today still fits.
  - Ratings go through the device's outbox and count toward their own day when they arrive late, like other taps.
  - The 2027 screen: the idea bank (add, change, remove, start) and finished experiments with their ratings, the change for a tweak, and the lesson.
  - The edge menu's Move panel rates today's session.
- **Independent review** (`docs/reviews/2026-12-20-sprint-3.4-workout-experiments.md`): nothing that crosses people's data and no must-fix; six should-fixes, all fixed (start-and-remove at once refused, one rule for a rating's days, tweak in one database step, row checks on keep and drop, the Move panel's Sample tag, database checks 72c and 75 to 78); notes fixed or parked in BACKLOG.
- **Checks:** 102 unit tests (also under UTC and UTC+14), 78 database checks, type check, lint, build, layout, outbox; screenshots of each state at 1440 by 780 and 1280 by 720, and the phone.
- **Database update 0011** applied by Seth on December 20, 2026 ("Migration done. Continue.").
- **Next:** Sprint 3.5 (reach-outs and the weekly review).

## 2026-12-20 — Sprint 3.3 built: goals, filling in a past day (0.3.4)

- **Built:**
  - Database update `0010_goals.sql`: a goals table (week, month or year; yes/no, days met or a total; at least or at most) kept as it was once its period ends, with each change dated; an "added late" mark on entries; the "goals in habit cards" setting.
  - Week: the Week goals card is real (add, change in place, tick, remove; this month's goals below); other weeks show their goals read only. Tablet and phone show it too.
  - Today: a goal strip in each habit's card (water, supplements, gratitude, check-in, top three, your habits, meals), with a switch in Settings > Habits.
  - The 2027 screen (2027 tab now on): year goals, with the heat map, idea bank and experiments as labelled samples.
  - Week's habit grid: tap a dot from the last 14 days to fill in that day in place. The server saves it and re-scores the day, as with late taps.
- **Checks:** 94 unit tests, 68 database checks, type check, lint, build, layout, outbox.
- **Independent review** (`docs/reviews/2026-12-20-sprint-3.3-goals-late-entries.md`): one must-fix (the first build opened the database's past-day guard, against the locked architecture), rebuilt to go through the server instead; five should-fixes fixed (dated goal changes, goal dates and numbers checked, honest message if the re-score fails, full input checks); notes fixed or parked in BACKLOG.
- **Database update 0010** applied by Seth on December 20, 2026 ("Migration done.").
- **Next:** Seth tests with the checklist in TESTING; then Sprint 3.4 on his "continue".

## 2026-12-20 — Fuel's week matches the design (0.3.3)

- **Seth:** "The fuel card does not look like it did in canvas. The day summary with the 3 colored lines is not showing up. Only one colored line for the day once all 3 meals are selected. Fix that, and then continue."
- **Fixed:** each day of the week is a stack of three bars (breakfast, lunch, dinner: green home, orange out, grey skipped, dashed not logged) in a frame coloured by the day (green, amber, orange). Today loads the whole week's meals for it, and meals out this week are counted from them. Unit test added (87).

## 2026-12-20 — Sprint 3.2 built: your own habits, meals, meal prep (0.3.2)

- **Built:**
  - Database update `0009_more_habits.sql`: habits gain weekdays, at least / at most, unit and area; a meals table (home, out, skipped); one meal-prep habit in use at a time; day summaries for each habit and for meals.
  - Today: your habits in Today's plan (phone: a Habits card), − and + or a tick; Fuel card option A2 (today's three meals as buttons, the week's days as green / amber / orange, "x of y out", meal prep with Mark done on its day).
  - Settings > Habits: Your habits (add with ideas, change in place, remove from today on), Meals out per week, Meal prep day.
  - Week's habit grid and This week show your habits and meals by name.
  - Taps for habits and meals go through the device's outbox and count toward their own day when they arrive late, like the others.
- **Checks:** 86 unit tests (also under UTC), 61 database checks, type check, lint, build, layout (Fuel fits at 1280 by 720 after tightening), outbox.
- **Independent review** (`docs/reviews/2026-12-20-sprint-3.2-habits-meals.md`): one must-fix (before update 0009 a meal tap held up the device's other taps) and five should-fixes, all fixed; notes fixed or parked in BACKLOG.
- **Moved:** filling in a past day from Week's grid goes to 3.3 (sprint ran large).
- **Also:** a real school name in the preview's sample calendar replaced with a made-up one.
- **Database update 0009** applied by Seth on December 20, 2026 ("Migration done.").
- **Next:** Seth tests with the checklist in TESTING; then Sprint 3.3 on his "continue".

## 2026-12-19 — Sprint 3.1 done: Milestone 3 designs picked (0.3.1)

- **Picks:** Workout B (enjoyment chart), Fuel A2 (today's three meals as buttons, week strip below; round 2 board), Connection A, Goals A with a setting to also show habit goals in their habit's card, 2027 screen A (one dashboard).
- **Changed scope:** meals (home, out, skipped) with days and weeks ranked by meals out; a meal-prep page with Claude in Milestone 4 (SPEC and PLAN updated).
- **No app changes** in this push; records only.
- **Next:** Sprint 3.2 (more habits, Fuel with meals), waiting on Seth's "continue".

## 2026-12-19 — Sprint 3.1 started: Milestone 3 design options

- **Seth:** "Yes, go ahead." (Milestone 3 plan approved as drafted.)
- **On the canvas** (new page "Milestone 3 options", all three themes, tap to try): Workout experiment card (A the approved orange card made real with logging and the day 7 review in place, B enjoyment chart, C compact ring; a switch shows day 5 or day 7); Fuel (A approved day blocks, tap today to cycle; B counter; C today-only buttons); Connection (A approved list with Done; B due groups; C one at a time); Goals (A Week's goals card with edit in place; B rings in Today's greeting; C inside each habit's card); the 2027 screen (A one dashboard, B tabs), computer and phone. Sample data, generic names.
- **Next:** Seth picks a direction for each; then Sprint 3.2.

## 2026-12-19 — Milestone 2 approved; range widened (0.2.14); Milestone 3 plan

- **Seth:** "M2 approved, move forward to M3." And: "Can we expand that to 3 months before and 12 months ahead?"
- **Built:** the kept range is now 92 days back and 366 ahead, for feeds, the Life calendar, adding and dragging, and Week's note. The wider range fills in on the next open or pull to refresh.
- **Milestone 3:** sprint plan drafted in PLAN for Seth's approval.

## 2026-12-19 — Milestone 2 gate: review and fixes (0.2.13)

- **Seth:** "Continue." On calendar sync: "I guess that's fine.... as long as it isn't an issue." On the secret key, after the explanation: "I'll approve as built for now, and we will see what the reviewer says as well." Both recorded as approved changes in ARCHITECTURE.
- **Checks:** 71 unit tests (also under UTC), 54 database checks, type check, lint, build, layout, outbox.
- **Independent gate review** (`docs/reviews/2026-12-19-milestone-2-gate.md`): ready after fixes; both new secret-key uses checked line by line and sound. Fixed: adding and dragging limited to the kept window (a week back to 90 days ahead), with a note on weeks outside it; Today's kids note counts kids' calendars set to Week only; PLAN status, TESTING checklists for 2.1 and 2.2, DECISIONS order, the approved-change note's place, a name in a migration comment, and the invite exception in the secret-key wording. Parked in BACKLOG: the overlap note on Week's event panel, a short floor on repeated refreshes.
- **Next:** a few days of real use on phone and laptop, then Seth's approval to close Milestone 2.

## 2026-12-19 — Sprint 2.3 checked

- **Seth:** "That looks great!" after 0.2.12 (day-long bars placed by time, full dates on long events). Sprint 2.3 is checked.
- **Next:** the Milestone 2 gate, waiting on Seth's go-ahead.

## 2026-12-19 — Day-long bars placed by time; full dates on long events (0.2.12)

- **Seth:** migration 0008 applied; "The Kids day looks much better now!" He found that a stretch ending at 4 pm and the next starting at 4 pm were stacked on two lines, and that tapping the long one said "3:30 pm to 4:00 pm" when it runs Dec 18 to Dec 24: "lacking detail and is misleading."
- **Built (fix now):** bars along the top of Week start and end at their time within the day (morning toward the left of the day, evening toward the right), and bars that touch share a line. An event's card shows its full range when it runs over more than one day (Week, and your own events on Today). The grid's columns and bars are sized as fractions of the width, so they're right on first draw. Unit test added.

## 2026-12-19 — Kids' days from a shared calendar (0.2.11)

- **Seth:** "every single day says 'Kids' at the top?" The Coparent calendar has both parents' time and is marked "counts as kids' days", so every day was shaded. Seth chose the word match over turning the label off.
- **Built:** migration `0008_kids_match.sql` (one column on calendar_feeds, up to 60 characters, people can set it on their own feeds; database check 54). Settings > Calendars shows "Only events whose name includes" under the kids' days switch; a day is a kids' day when an event from that calendar whose name includes those words touches it. Nothing personal is in the code. Ember works as before until the migration is applied (it asks again without the new column).
- **Checks:** 70 unit tests, 54 database checks, type check, lint, build, layout and outbox.
- **Waiting on Seth:** apply 0008, then set the words on the Coparent calendar.

## 2026-12-19 — Day-long events along the top (0.2.10)

- **Seth:** "For events that are 5pm to 5pm the next day should be shown as all day events." Coparent's parenting-time events are timed (5 pm to 5 pm, or Wed 5 pm to Fri 3:30 pm), so Week drew them as tall blocks and squeezed other events beside them; Google shows them along the top.
- **Built (fix now):** a timed event lasting 24 hours or more goes in the all-day row (Week grid, lanes, phone grid and list, and Today's plan), labelled "from 5pm" on its first day and "until 3:30pm" on its last. It isn't counted as an overlap, isn't "now" or "next up" while it runs, and can't be dragged. Unit test added.
- **Asked of Seth:** every day shows "Kids" because the Coparent calendar is marked "counts as kids' days" and it holds both parents' time. Waiting on how he wants Ember to tell them apart.

## 2026-12-19 — Sprint 2.3 Week view built (0.2.9)

- **Seth:** "I like A. But it would be nice to be able to switch between A and B. As I really like both of them. A would be default/primary for sure."
- **Built:** a Week screen (the Week tab and the edge menu's Week button now open it). A time grid by default, with a switch to day lanes, remembered on each device. On the phone: three days at a time with a week strip on top (kids' days dotted), or a list of the seven days. Kids' days shaded and named in the header ("Kids Fri–Sun"); Today's greeting card names them too. Each habit's week as dots under the days (lanes: at the right of each day). Previous and next week, and "This week". Tap one of your events to change or remove it in place at the top of the week; tap an empty time to add an event there. Drag your own events to another time or day (on a phone, press and hold, then drag); it saves to Google and goes back if saving fails. Calendar-feed events stay locked (tap to see them). Week goals and the weekly review are shown as samples on wide screens.
- **Local copy:** a service worker keeps Ember's app files on the device, and the last copy of Today, Week and Settings. Pages are always asked from the server first; the saved copy shows only if the server hasn't answered in 4 seconds or the phone is offline. Signing out deletes the copies.
- **Independent review** (`docs/reviews/2026-12-19-sprint-2.3-week-view.md`): server paths, row rules and locked feed events held up. One must-fix: saved page copies weren't tied to a person, so after an expired session or a sign-out from the authenticator page the next person could see the last one's Today when offline. Now the copies belong to the signed-in person and are deleted when someone else signs in, when the server sends a page to sign-in, when the sign-in pages open, and on Sign out. Should-fixes, all fixed: each version installs a new service worker that removes the old copies (so a page from before a deploy can't break saving); a drag to a day out of range or to an impossible date says so instead of saving the old day; a failed drag puts back only that event, and refreshes wait until moves finish; adding or changing an event on Today keeps the kids' note looking a week ahead; Week's editor scrolls into view, and in the phone list opens inside the day you tapped. Also: week links limited to five years either side; your own all-day events open rather than drag.
- **Checks:** unit tests (drop target, lanes, all-day rows, kids' days, in UTC and Denver), type check, lint, build, layout (Week fits 1440 by 780 and 1920 by 1080 in both layouts, nothing sideways on the phone, dragging an event moves it a day and an hour), outbox. Press-and-hold drag checked on a phone-sized touch screen.
- **Next:** Seth tests Week on the laptop and the Home Screen app. Then the Milestone 2 gate.

## 2026-12-19 — Sprint 2.3 started: Week view design options

- **Seth:** "Go ahead with designs for 2.3." Vercel's function region is Washington, D.C. (matches Supabase).
- **On the canvas** (page "Week options", computer and phone for each, all three themes, tap an event to see it): A time grid (hours down the side, events as blocks, habit dots under each day); B day lanes (each day a row from morning to night, habit dots at the right); C day cards (each day a card like Today's). All show kids' days shaded, locked calendar events, a Claude suggestion, and week goals and the Sunday review as samples for later milestones.
- **Next:** Seth picks a direction (or a mix); then the build.

## 2026-12-19 — Sprint 2.2 checked; server region pinned (0.2.8)

- **Seth:** "Google set up." He connected Google; an event added in Ember shows in Google Calendar under Life (Sprint 2.2 checked). Google didn't show the unverified-app warning to him (it may skip it for the account that owns the project). Supabase is in us-east-1 (North Virginia).
- **Built:** `vercel.json` pins Ember's server functions to `iad1` (Washington, D.C.), next to Supabase; Vercel's default is the same, so this keeps it from drifting. The privacy page now names where data is kept.
- **Next:** Sprint 2.3 (Week view: design options on the canvas first; dragging events; a local copy of Today for instant opening), waiting on Seth's go-ahead.

## 2026-12-19 — Privacy page for Google (0.2.7)

- **Seth found:** Google won't publish the app ("In production") without a home page and privacy policy address on its Branding page.
- **Built:** a public `/privacy` page in plain words: what Ember keeps, exactly what Google access it has (email and calendars Ember creates; one Life calendar), that Google data isn't sold, shared, used for ads or to train AI models, Google's Limited Use statement, disconnecting, cookies, and removing your account. Added to the pages open without signing in (with a test). It doesn't name a data region until Seth confirms where Supabase is. To update when Claude (Milestone 4) starts reading the calendar.
- **Checks:** unit tests, type check, lint, build, layout and outbox checks pass.

## 2026-12-19 — Sprint 2.2 Life calendar built (0.2.6)

- **Seth gave the go-ahead** ("Continue.") and has set up the new Google account (with the Coparent calendar syncing into it). He was sent the Google Cloud and Vercel setup steps.
- **Built:** migration `0007_google.sql` (the Google connection: token locked, unreadable by anyone signed in; only the server writes; a server-only step that replaces the Life copy at once). Connect Google from Settings (sign-in with PKCE and a one-time state tied to the signed-in person, narrowest calendar access, refused if calendar access wasn't granted); Ember makes a Life calendar; Disconnect revokes and clears. The Life calendar is read with the feeds on open and pull to refresh. Today's plan: "+" adds an event in place, tapping your own event opens it in place to change or remove, a note for overlaps; Next up includes your events.
- **Independent review** (`docs/reviews/2026-12-19-sprint-2.2-life-calendar.md`): sign-in, token and secret-key use held up. One must-fix: editing an event took its day from the screen, so renaming a several-day trip would have shrunk it to one day in Google and an overnight event couldn't be renamed; now an event keeps its own day, a rename sends only the name, and a several-day event can be renamed but not re-timed here. Should-fixes, all fixed: switching all-day/timed clears the other kind of time (Google merges changes); a 403 from Google (often "slow down") no longer counts as "Life calendar deleted" (which would have made a second one); a refresh landing after Disconnect keeps nothing (the replace step locks the connection and stops if it's gone; Disconnect removes the connection first); reconnecting revokes the earlier Google sign-in; revoking sends the token in the body and checks the answer; connecting works without NEXT_PUBLIC_SITE_URL; the Google settings are in `.env.example`; overlaps with calendar-feed events now show on your event in the list, not only right after saving.
- **Checks:** 62 unit tests, 53 database checks, type check, lint. Add and edit forms and the Settings row previewed on desktop and phone.
- **Not checked here:** the real Google sign-in and calendar (this workspace can't reach Google); that's Seth's first test after setup.

## 2026-12-19 — Sprint 2.1 checked; faster page changes (0.2.5)

- **Seth:** calendar items appear (Sprint 2.1 checked). He found moving between pages slow and asked whether the Home Screen app can keep local copies of pages. "Continue."
- **Built (fix now):** the sign-in check (session and authenticator step) runs once per request and its two parts together, instead of twice in a row for the frame and the page; Settings reads its four parts at once; Today and Settings have loading outlines, which Next.js fetches ahead of time with the links, so a tap answers immediately.
- **Asked of Seth:** which region his Supabase project is in, so Vercel's functions can run in the same place (each database round trip across the country adds time, many times per page).
- **Backlog, scheduled:** keeping local copies of pages in the Home Screen app (a service worker showing the last Today instantly, then updating) moves from backlog into Sprint 2.3, alongside the Week view.
- **Checks:** unit tests, type check, lint, build, layout and outbox checks pass.
- **Next:** Sprint 2.2 (Life calendar), starting with Seth's Google Cloud setup.

## 2026-12-19 — Settings back button, calendar note (0.2.4)

- **Seth found:** the Calendars note in Settings still said "refreshed every 15 minutes while Ember is open" (missed in 0.2.2), and on the computer there was no way out of Settings.
- **Fixed:** the note now reads "Read-only. Refreshed when you open Ember, or pull down on Today." (and sits under the heading, so it doesn't squeeze it on the phone); Settings has an iOS-style "‹ Today" back button at the top on every screen size. Settings is the only page besides Today.
- **Checks:** unit tests, type check, lint, build, layout and outbox checks pass. The signed-in Settings page itself can't be opened here (no live sign-in); checked by build and code only.

## 2026-12-19 — Claude icon, and a fix (0.2.3)

- **Seth asked** for a Claude button icon of three scattered four-point stars, all black, visually centred (he shared an example). Drawn as our own shape (one large, one medium above right, one small below right, with the example's spacing), centred by its visual weight, slightly larger in the button (22) and Claude's panel header (18).
- **Fix:** 0.2.2 went out with one outbox browser check failing: the pull-to-refresh marker was always marked as a status message, so the check (and screen readers) found it before the "taps saved on this device" note. It's now a status only while refreshing. Lesson recorded: the push step now runs only after every check passes.
- **Checks:** unit tests, type check, lint, build, layout and outbox checks pass.

## 2026-12-19 — Calendars refresh on demand (0.2.2)

- **Seth asked** for refreshing on demand when the app opens, with pull to refresh, instead of every 15 minutes while open or a scheduled job.
- **Built:** calendars are read on opening Today and on coming back to it (skipped if read in the last minute); pull down at the top of Today on a touch screen shows a round marker and, past the trigger point, reads the calendars and the day again; Today's plan has a Refresh button with "Updated" time. The 15-minute timer is gone. Approved-change notes added to SPEC and ARCHITECTURE.
- **Checks:** in a phone-sized browser, opening reads once, a full pull reads the calendars and the day, a short pull does nothing, and coming back within a minute doesn't read the calendars again. Unit tests, database checks, type check, lint, build, layout and outbox checks pass.
- **Next:** Seth applies migration 0006 (if not yet) and adds the Coparent link in Settings > Calendars; then Sprint 2.2.

## 2026-12-19 — Milestone 1 approved; Sprint 2.1 Calendar feeds built (0.2.1)

- **Seth:** "Approve. Proceed." Milestone 1 approved; Milestone 2 planned (2.1 feeds, 2.2 Life calendar, 2.3 Week view with design options first, 2.4 gate) and started. It doesn't wait for Coparent Sidekick, since feeds take any calendar link.
- **Built:** migration `0006_calendar.sql` (calendar feeds: people add and change their own; events: people read their own, only the server writes; a removed feed stays removed). Settings > Calendars: add a calendar by name and link (checked before saving), colour (six), Today and Week or Week only, counts as kids' days; change in place, pause, remove with a confirm in place, and a warning with Try again after three failed reads. Feeds are read with a guarded fetch (no private addresses, redirects checked, 5 MB, 10 seconds), parsed with `node-ical` (repeats, skipped and moved dates, cancelled events, all-day and multi-day, Mountain Time), and kept 7 days back and 90 ahead. Today's plan and Next up show today's feed events with the calendar's colour, a lock, "Now" for what's on, and past events dimmed; empty states point to Settings.
- **Independent review** (`docs/reviews/2026-12-19-sprint-2.1-calendar-feeds.md`): one must-fix, five should-fix. Fixed: (M1) IPv6 ways of writing a private IPv4 address (mapped hex, compatible, NAT64, 6to4, Teredo) slipped past the address guard; addresses are now fully parsed and checked; (S1) a name could pass the check and then point somewhere private when the connection looked it up again; the check now runs inside the connection's own lookup (tested: a name pointing at this server, and the IPv6 and number forms of 127.0.0.1, are refused); (S2) two refreshes at once could clear a feed's events; a refresh now claims the feed for a minute and clears only rows from other runs (a run ID, not clocks); (S3) times with no time zone were read as UTC on the server; they're read as Mountain Time (tested under three server zones); (S4) one 12-second limit for the whole fetch, and adding or relinking a feed reads it once. Also from the notes: `webcals://` links save; a huge feed keeps the events nearest today; a feed removed mid-refresh is cleared; "Your calendars are paused" instead of "No calendars yet". Left for Seth (S5): refreshing only while Ember is open needs his approval (in BACKLOG, fixes needed in approved documents). Left as notes: the 20-calendar limit is checked when adding only; a refresh stopped by the platform part-way doesn't count as a failure.
- **Checks:** 56 unit tests (feed reading in UTC, Mountain and Auckland server time; the fetch guard, including every IPv6 form), 48 database checks (feeds own-only, no writing events, no changing the fetch record, removed stays removed, only web links). Calendar cards and Settings previewed on desktop and phone.
- **Seth's setup:** apply `supabase/migrations/0006_calendar.sql`. The app works before it's applied (calendars say they didn't load).
- **Not checked here:** reading a real feed end to end against the live database (this workspace can't reach outside sites).
- **Next:** Seth adds a calendar and checks; then Sprint 2.2 (Life calendar), which starts with his Google account setup.

## 2026-12-19 — App feel on the phone, shopping list planned (0.1.13)

- **Seth asked:** no zooming on iOS (including the zoom-in when tapping a text box), no text selection, and a shopping list Claude can add to and sort by store and grocery aisle, placed on the roadmap. "With these few fixes and additions, approved, proceed."
- **Built:** the viewport sets maximum scale 1 with no user zoom; Safari's pinch gesture and two-finger moves are cancelled; double-tap zoom is off (`touch-action: manipulation`); text boxes are 16 points or more on touch screens (in the base style layer, so it beats forced smaller sizes), unchanged on computers; text selection and the long-press menu are off except in text boxes (and the authenticator key, which stays copyable).
- **Planned:** the shopping list joins Milestone 4 with Claude (approved-change notes in SPEC, ARCHITECTURE and PLAN; a store's own aisle order is backlog). Milestone 1's status in PLAN updated to "in its gate".
- **Checks:** in a phone-sized browser the viewport has no zoom, the page isn't selectable, text boxes can still be selected and every text box is 16 points; on desktop boxes keep 13. 49 unit tests, layout and outbox checks, type check, lint and build pass.
- **Not checked here:** pinch and focus zoom on a real iPhone (the browser here can't pinch).
- **Next:** Seth's check of 0.1.13; Milestone 1 gate continues.

## 2026-12-19 — Fix: pointed joins on the edge menu (0.1.12)

- **Seth found** (iPhone screenshots, both sides): Water, Move and Settings panels had a small point where the panel met the bar. Late taps: "Good on late taps."
- **Cause:** a panel reached only 32 points past the end of the bar, but the panel's rounded corner (26) and the curved join (22) need 48 between them, so the two curves overlapped. **Fix:** a tall panel now reaches at least 48 past each end of the bar (the same 48 a short panel already kept inside it), and as a safeguard each meeting point's corner and join shrink together to fit whatever room there is, so a point can't form, on the phone or the computer, either side. On the phone the smallest panel is now 392 points tall.
- **Also:** the Move panel's sample note said "Sprint 1.3"; it now says Milestone 3.
- **Checks:** joins inspected close up at iPhone size on both sides; `test:layout` now requires 48 past each end; 49 unit tests, `test:outbox`, type check, lint and build pass.
- **Next:** Seth's check of 0.1.12; Milestone 1 gate continues.

## 2026-12-19 — Sprint 1.5b Phone menu and late taps (0.1.11)

- **Seth picked** option A on the canvas page "Phone menu options" (the edge tab), with a left or right setting, and said to go with the recommendation on late taps.
- **Built, phone menu:** the edge menu now shows on the phone too: a thin tab on the edge, a tap opens the bar with the Move, Water and Habits rings, Claude and Settings, and each opens its panel joined to the bar. Every phone panel reaches past both ends of the bar, so all five join it the same way. A light shade behind the open menu closes it on a tap without pressing anything underneath. **Menu side:** Left or Right (Right by default) in Settings > Appearance and the menu's Settings panel, remembered per device in a cookie, on the phone and the computer; the whole menu, its joins and name labels mirror, and the page's room for the tab moves with it. Mouse hover no longer fires on touch.
- **Built, late taps:** a tap that reaches Ember after its day has ended counts toward that day within 48 hours (water, supplements, top-three ticks and text, check-ins, gratitude), written by the server with the secret key after `requireUser()`, limited to that person (`src/lib/day-data/late.ts`), and that day is scored again so streaks and This week catch up. A late move or carry of top-three items isn't saved, with a note. If midnight passes and the server can't be reached, the device starts the new day itself (`rollDay`), and the date at the top follows the day on screen.
- **Checks:** 49 unit tests (late-tap rules, the device's new day), 42 database checks, `test:layout` now also checks the phone menu on both sides (all five panels join the bar and stay on screen; tapping outside closes without pressing underneath), `test:outbox` passes. Type check, lint and build clean.
- **Independent review** (`docs/reviews/2026-12-19-late-taps.md`): no must-fix items. Fixed all three should-fix items: (1) a late tap could miss its day's score if another page was closing that day at the same moment: the day is now closed before it is re-scored; (2) the server now checks the tap's time falls on its day (with five minutes' slack), so a closed day only takes taps really made on it; (3) a phone with a fast clock could start the next day early while online and lose those taps: the device now starts a day only when the server can't be reached, always takes the server's day when it answers, and "not that day yet" no longer counts against a tap's tries. Also fixed: two messages that wrongly said "more than two days ago". Left as notes: a re-score that keeps failing drops the tap after 8 tries though its log is saved (the next re-score or repair job picks it up); late log times come from the device clock; re-scored rows keep their first written time.
- **Not checked here:** late taps against the live database, and the phone menu on a real iPhone.
- **No migration** this time.
- **Next:** Seth's check of 0.1.11, then the rest of the Milestone 1 gate (days of use, approval).

## 2026-12-19 — Fix: water count jumping (0.1.10)

- **Seth found** (screen recording, phone and desktop): after 0.1.9, tapping + or − on water showed numbers like 84, 241 and 205 for a moment before settling, and the glass animation misfired. **Cause:** the outbox helper was a new object on every render, so the step that restores waiting taps after a reload ran again on every render and added the waiting taps to the count again each time, until the server answered. **Fix:** the helper is now one stable object, and the restore step runs once per page load.
- **New check:** `npm run test:outbox` taps with saving blocked and checks the count shows the right number and stays there, undo, the waiting note, and the count after a reload. Passes; the layout check passes.
- **Also:** the phone header sits 14 points lower, below the iPhone's blurred status-bar edge.
- **Seth's 0005:** applied before 0.1.9 went live (pushed the migration alone first).

## 2026-12-19 — Sprint 1.5 Phone install built (0.1.9); Milestone 1 gate under way

- **Built:** web app manifest and icons (Home Screen, full screen, dark splash), safe-area padding for the notch, and an outbox: every tap on Today goes into a list kept in the browser's storage (per person) and is sent in order; with no connection the taps wait and are sent on reconnecting, on returning to the window, every 20 seconds, or on the next open. Each tap carries its own ID, so one sent twice is counted once (`0005_offline.sql`: tap IDs on log entries and items; the top-three swap checks the slot still holds the item). A tap that reaches the server after its day has ended isn't added. Settings-type changes (water goal, adding a supplement) still need a connection.
- **Checks:** 31 unit tests, 40 database checks (including a repeated tap recorded once and a repeated swap doing nothing), and a new repeatable layout check (`npm run test:layout`): Today fills the window at 1440 by 780, 1440 by 900, 1280 by 720 and 1920 by 1080 in all three themes with no scrolling, no sideways scrolling at tablet and phone sizes, and the edge menu opens. Manifest and icons served. Type check, lint and build clean.
- **Not checked here:** installing on an iPhone, and the offline outbox against the live Supabase project (Seth's checklist).
- **Seth's setup:** apply `supabase/migrations/0005_offline.sql` **before** 0.1.9 goes live (it is safe with 0.1.8).
- **Gate review** (`docs/reviews/2026-12-19-milestone-1-gate.md`): ready for days of use after two must-fix items. (1) 0005 has to be applied before this code goes live: held the push until Seth confirms it (0005 is safe with 0.1.8). (2) Taps from a day that has ended are not added, which the architecture's "a tap is never lost" doesn't allow for: put to Seth. Meanwhile, if the device passes midnight without reaching Ember, new taps are refused with a note instead of being queued for a day that has ended. Fixed from the should-fix list: the outbox is one list in the browser's storage shared by every tab, with one tab sending at a time; lost connections no longer count against a tap; unknown or damaged taps are let go, and taps older than 48 hours; waiting taps show on screen after a reload; a tap that is let go no longer stays on screen; sign-out clears waiting taps (asking first if any are unsent); top-three text is cleaned the same way on the device and the server; "move from yesterday" retries passing errors; tap IDs are always valid; iPad safe areas; the layout check now also catches a gap at the bottom. New tests: 10 unit tests for the tap logic (41 in all) and database checks for a repeated undo and a repeated gratitude entry (42 in all).
- **Gate:** several days of Seth's real use, then his approval, including the four approved-document wording changes listed in the gate report.

## 2026-12-19 — Sprint 1.4 Reflection and streaks built (0.1.8)

- **Built:** migration `0004_reflection.sql` (check-ins, gratitude as items of the day with a dated target, day summaries readable but never writable by people, a dated settings table for the streak choice; history guards extended). Today's Check-in, Grateful for, Streaks and This week cards are real. Day rollover: the first load (or window refresh) after midnight writes a summary for every closed day since the last one, judged against the targets in force that day, and a timer moves an open window to the new day at midnight Mountain Time. Top 3 reorders by drag or Option-arrow, and offers yesterday's unfinished items. Settings > Habits: gratitude entries a day and the three streaks. Settings > Invites: remove an account, confirmed by typing the email; the database removes everything of theirs with it.
- **Checks:** 31 unit tests, including streaks across a week with a missed day, a raised goal leaving earlier days met, every summary rule, the week card, and the next Mountain Time midnight in winter and summer. 39 database checks (plus the swap), including no writing summaries, no past check-ins, settings only from today on, and a removed account leaving no data behind. Today measured at 1440 by 780, 1280 by 720 and 1920 by 1080 (no scrolling) and on the phone; Settings previewed. Type check, lint and build clean.
- **Independent review** (`docs/reviews/2026-12-19-sprint-1.4-reflection.md`). Fixed: summaries are read page by page past Supabase's 1,000-row limit (streaks would have gone wrong after about six months); past days are closed two weeks at a time, paged, with each day's marker saved last; the top-three swap is one database step (`swap_top3`); reordering has visible up and down buttons (also on the phone), keeps focus on the moved item and announces it, and dragging is off while editing; the midnight switch retries every 30 seconds until the server is on the new day; rollover errors are logged; Check-in, Streaks and This week show the "didn't load" note when needed; mood buttons are plain toggle buttons; gratitude's empty line follows its goal; the streak picker says when one more is needed; a removed account reads "Account removed". Left as notes: the repair job for later writers to closed days (before Milestone 6), and carry-over offering only yesterday's items.
- **Not checked here:** against the live Supabase project, until Seth applies 0004.
- **Seth's setup:** apply `supabase/migrations/0004_reflection.sql`.
- **Deviations:** no nightly scheduled job. Days close on the first visit after midnight instead, with the same result, so streaks can't drift and no Vercel cron setup is needed (DECISIONS).
- **Next:** Seth's check of 1.4, then Sprint 1.5 Phone install and the Milestone 1 gate.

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
