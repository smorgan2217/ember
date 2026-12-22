# Ember build plan

Dec 18, 2026 · @Seth

## Summary

Ember is a private, invite-only web app at ember.idlefalse.com, built in six milestones after a planning milestone. It follows the standard project framework: approved architecture and spec before code, a stop after every sprint, and a full gate at every milestone.

Decisions already made:

- **Purpose:** daily habits and 2027 goals for Seth and a few invited family or friends, each with separate data. Not for sale, not for the App Store.
- **Design:** the Ember direction from the [design canvas](https://claude.ai/artifact/KT3gj8Zxx8LiLEHwgY1aMs), with Light, Dark and Classic Dark themes. Desktop fits one screen. Phone and desktop get equal weight.
- **Areas covered:** workouts run as experiments, supplements, water, eating out and meal prep, mood check-in, gratitude, connection, and a daily top three.
- **Calendar:** Coparent Sidekick events appear read-only next to Seth’s own events, in one hub calendar.
- **Claude:** a chat inside the app, kept focused on the dashboard. Claude Duet handles proactive briefs and nudges.
- **Repo:** new and separate from Ops Console.
- **Nudges:** Claude Duet and iPhone push. No Telegram.

## Architecture and hosting

The recommended setup reuses tools already in place for Coparent Sidekick and Ops Console, so nothing new has to be learned. This is a proposal: it is locked only when the architecture document is approved in Milestone 0.

| Part | Recommendation | Why |
| --- | --- | --- |
| Web address | ember.idlefalse.com | Matches the rule that each app’s subdomain is where you sign in. No product page is needed for a personal tool. |
| Hosting | Vercel, as its own project | Same host as idlefalse.com. A separate project keeps a bad deploy here from touching the company site. |
| App | Next.js, TypeScript, Tailwind | Same stack as the other builds. |
| Data and sign-in | Supabase, as its own project | Keeps personal data apart from business data. Sign-in by emailed link, limited to one approved address. |
| Sign-in email | Existing Resend account | Already set up on idlefalse.com. Volume is tiny, but it shares the quota with Coparent Sidekick and Ops Console. |
| Phone | Installable web app on the iPhone Home Screen | Gives a full-screen app and push notifications without the App Store. |
| Scheduled jobs | Vercel or Supabase scheduled functions | Calendar refresh, day rollover and push reminders. No separate worker to pay for. |
| Claude chat | Anthropic API, called from the server | The key never reaches the browser. |

Hosting on the idlefalse subdomain is sound. Two cautions:

- **Privacy:** the site is hidden from search engines and every page sits behind sign-in. Database rules allow only the signed-in owner to read or write.
- **Vercel’s free tier** is for non-commercial use, which this is. The company site’s later move to Pro does not affect it.

## Calendar sync

A new Google account is the hub, holding two calendars: one fed by Coparent Sidekick that nothing else can edit, and one the dashboard writes to. Seth creates the account before Milestone 2.

1. **Coparent Sidekick publishes a private calendar feed link.** This is a small new feature in that app and a dependency for Milestone 2.
2. **The hub calendar subscribes to that feed.** Subscribed calendars are read-only, so coparent events cannot be changed from the hub or the dashboard.
3. **The dashboard writes Seth’s own events** (workouts, meal prep, walks) to a separate “Life” calendar in the same account.
4. **The dashboard reads both** and shows them together, with coparent events marked by a lock.

Two details to settle in the architecture document:

- **Freshness:** Google can take hours to refresh a subscribed feed. The dashboard reads the Coparent Sidekick feed directly as well, so its own view stays current.
- **Direction:** changes to custody events are made only in Coparent Sidekick. The dashboard never writes back to it.

## Claude in the dashboard

The in-app Claude is kept on task by limiting what it can do, not only by what it is told. Its instructions set the tone; its short list of allowed actions sets the boundary.

**Access.** Claude can use only these actions, each logged where Seth can see it:

| Claude can | Claude cannot |
| --- | --- |
| Read today’s and this week’s dashboard data and calendar | Change or delete Coparent Sidekick events |
| Log water, supplements, workouts, enjoyment ratings, mood and gratitude | Send email, texts or messages to anyone |
| Add, move or remove events on the “Life” calendar | Browse the web or reach other apps and accounts |
| Suggest a new experiment, goal or reach-out for Seth to accept | Change goals, settings or its own instructions |
| Save a short note to its memory list | Delete history or bulk-edit past days |

**Instructions.** The standing instructions live in the repo and are shown in Settings, with a version number and change history. They cover:

- **Scope:** habits, goals, schedule, and reflection on them. An off-topic question gets a short answer and a return to the dashboard, within reason.
- **Tone:** no guilt or shame. A missed habit gets a smaller option, in line with the “want, not should” approach.
- **Honesty:** it says so plainly when the data shows a goal slipping.
- **Limits:** it tracks supplements but gives no medical advice.

**Reducing drift.**

- **Fresh context each conversation.** Claude is given current data from the database every time, so it does not rely on a long chat history that can wander.
- **A visible memory list.** Anything it keeps between conversations is a short list Seth can read, edit and delete in its own tab.
- **A fixed test set.** About 20 sample messages, including off-topic and pushy ones, are run against the instructions at each milestone gate and whenever the instructions change.
- **A monthly spend cap** on the API key.

**Claude Duet.** Duet gets a connector to the same data with the same allowed actions, so its briefs and the in-app chat agree. Whether Duet accepts a custom connector like this is confirmed at the start of Milestone 5; iPhone push works without it.

## Milestones

Each milestone ends with something usable every day, so the dashboard is in real use from Milestone 1. Only Milestone 1 is planned in detail; later ones are detailed when reached, because daily use will change what they should contain.

| Milestone | Version | At the end, Seth can | Status |
| --- | --- | --- | --- |
| 0 · Plan | none | Read and approve the architecture, the spec and this plan. No feature code. | Approved December 18, 2026 |
| 1 · Daily core | 0.1 | Sign in on phone and desktop, invite others, and log water, supplements, top three, mood and gratitude, with streaks, in the Ember design. | Approved by Seth December 19, 2026 |
| 2 · Calendar | 0.2 | See subscribed feeds (locked) and Life events in Today’s plan and a Week view, and add his own events. | Approved by Seth December 19, 2026 |
| 3 · Experiments and goals | 0.3 | Run workout experiments, set goals with a stated want, track eating out, meal prep and reach-outs, and do a weekly review. | Approved by Seth December 21, 2026 |
| 4 · Claude | 0.4 | Talk to Claude in the app and in the Claude app through the connector, with Memory and Activity; Notes and the gratitude archive (added December 20, 2026); and keep a shopping list Claude adds to and sorts by store and grocery aisle, flags similar items, and fills from a recipe with a "check you have" list for staples (added December 19, 2026). | In progress: Sprint 4.1 (designs) done; 4.2 next, after the Anthropic API key |
| 5 · Nudges | 0.5 | Get iPhone push reminders and Claude Duet briefs and check-ins. | Not started |
| 6 · Apple Health | 0.6 | Install a small personal iPhone app that sends Apple Health workouts, steps and sleep to Ember, plus screen-time limit goals, water and mood both ways, sleep, activity and fitness trends, mindful minutes, Siri and widgets (added December 19, 2026). | Not started |

Notes on the order:

- **Milestone 6 starts with a screen-time prototype** (December 19, 2026): Apple only lets apps see usage checkpoints, not exact minutes, so how well the checkpoints work decides how screen-time goals are built. Milestone 6 is now large; it may ship in two pushes (Health data first, then screen time and the extras).

- **The meal-prep page sits in Milestone 4** too (Seth, December 19, 2026): choose meals for the coming week, Claude writes the recipes, step-by-step instructions and shopping list, and the Fuel card shows "Plan ready". Its design options go on the canvas when Milestone 4 starts.
- **The shopping list sits in Milestone 4** (Seth asked for it December 19, 2026) because its sorting by store and aisle, and adding items from the Claude app or Duet, need the Claude tools and connector built there. It would make Milestone 4 the largest; if it runs long, the list ships in a second push within Milestone 4 after chat, Memory and Activity.

- **Calendar comes second** because Today’s plan is the centre of the design and Claude is far more useful once it can see the day.
- **Milestone 2 depends on Coparent Sidekick** publishing its calendar feed. If that is not ready, Milestones 2 and 3 swap.
- **Sample data** shown before a feature is real is always labelled as sample.

## Milestone 1 sprint plan

Milestone 1 is five sprints, each leaving a working build on the hosted site and stopping for a go-ahead.

| Sprint | Goal | Done when | Status |
| --- | --- | --- | --- |
| 1.1 Foundation | Repo, project records, hosting, sign-in | The site loads at the subdomain; only invited emails can sign in, and Seth can send an invite from Settings; Settings shows the version number; a push to main updates the hosted build. | Done (0.1.1), checked by Seth 2026-12-18 |
| 1.2 Ember shell | The Today screen, desktop and phone, in all three themes | Desktop matches the approved canvas and fits a 1440 by 900 window without scrolling; phone layout matches; theme choice is remembered; cards not yet built are labelled as sample. | Done (0.1.2), checked by Seth 2026-12-18 (feedback became 1.2b) |
| 1.2b Navigation and sign-in | Seth's feedback on 0.1.1 and 0.1.2: the edge menu, Today filling the window, the 6-digit code and an optional authenticator app | The edge menu works as on the approved canvas ("Edge menu (C, refined)"); Today fills the window without scrolling at 1440 by 780 and up; Claude opens as a panel; sign-in works with the emailed code; the authenticator can be turned on and off and is enforced in the database. | Done (0.1.3 to 0.1.6), checked by Seth 2026-12-18 |
| 1.3 Logging | Water, supplements and top three with real data | Each can be logged and undone on phone and desktop; data survives a reload and shows on the other device; edits expand in place in the card. | Done (0.1.7), checked by Seth 2026-12-19 |
| 1.4 Reflection and streaks | Mood check-in, gratitude, streaks, day rollover, and removing an account from Invites (plus top three reorder and carry-over, moved from 1.3) | Streak counts are correct across a week of test data, including a missed day; the day rolls over at midnight Mountain Time; changing a goal leaves earlier days’ results unchanged. | Done (0.1.8), checked by Seth 2026-12-19 |
| 1.5 Phone install and gate | Home Screen app, then the milestone gate | The app installs to the iPhone Home Screen and opens full screen; a log made with a weak connection is not lost; tests pass; independent review done; Seth has used it for several days. | Built as 0.1.9 (fix 0.1.10); milestone review done; waiting on Seth's days of use and approval |
| 1.5b Phone menu and late taps | Gate feedback: the edge menu on the phone, a left or right setting, and taps that arrive after midnight | Option A from the canvas works on the phone on both sides, every panel joins the bar the same way, tapping outside closes it without tapping underneath; late taps count toward their own day within 48 hours and that day is re-scored. | Done (0.1.11 to 0.1.13), checked by Seth 2026-12-19 |

From sprint 1.3 the water goal, supplement list and habit names are editable in Settings, and day-to-day items are edited in place on the main page. Settings are stored with the date they take effect, so nothing personal is hard-coded and past days keep the goals they were measured against.

Milestone 1 approved by Seth on December 19, 2026 ("Approve. Proceed."), before the several days of use; feedback from use comes in as fixes during Milestone 2.

## Milestone 2 sprint plan

Planned December 19, 2026, when Milestone 2 began. The feeds are general, so the milestone doesn't wait for Coparent Sidekick: a school or holiday calendar works now, and the Coparent link is added when it exists.

| Sprint | Goal | Done when | Status |
| --- | --- | --- | --- |
| 2.1 Calendar feeds | Subscribe to any calendar feed in Settings; feed events on Today's plan and Next up | A feed added in Settings shows its events within a minute, survives a reload, is read again whenever Ember opens or is pulled down to refresh (approved change December 19), and none of its events can be edited; repeating and all-day events show on the right days in Mountain Time; a feed failing three times in a row shows a warning on its row. | Done (0.2.1 to 0.2.5), checked by Seth 2026-12-19 |
| 2.2 Life calendar | Connect the new Google account; add, move and remove his own events in place on Today; Claude-ready event tools later | An event added in Ember appears in Google Calendar and one added in Google appears in Ember when Ember opens or is pulled to refresh; edits expand in place; a clash with a feed event shows a note. Seth sets up the Google account and its sign-in credentials first (numbered steps). | Done (0.2.6 to 0.2.8), checked by Seth 2026-12-19 |
| 2.3 Week view | Design options on the canvas first, then the Week screen on desktop and phone (including dragging events, as in the inspiration video); also the Home Screen app keeps a local copy of Today so it opens instantly | Seth picks a design; Week shows seven days of Life and feed events with kids' days shaded and each habit's week; the date card names the kids' days. | Built (0.2.9): A time grid (default) with a switch to B day lanes; on the phone a 3-day grid with a week strip, or a list of days. Drag your own events; feed events locked. Local copy via a service worker. Checked by Seth December 19, 2026 (0.2.12) |
| 2.4 Gate | Full tests, independent review, use, approval | As for every milestone gate. | Started December 19, 2026: all checks pass; review `docs/reviews/2026-12-19-milestone-2-gate.md` (ready after fixes, all made in 0.2.13); secret key and sync approved by Seth; approved by Seth ("M2 approved, move forward to M3.") |

Milestone 2 approved by Seth on December 19, 2026 ("M2 approved, move forward to M3."), with the calendar range widened in the same message to three months back and a year ahead (0.2.14).

## Milestone 3 sprint plan

Planned December 19, 2026, when Milestone 3 began. Proposed for Seth's approval before Sprint 3.1 starts. Claude arrives in Milestone 4, so anything Claude drafts or proposes here (the weekly review's first draft, idea-bank suggestions) is written by Seth in Milestone 3 and gains Claude's draft in Milestone 4.

| Sprint | Goal | Done when | Status |
| --- | --- | --- | --- |
| 3.1 Designs | Options on the canvas first, as Seth prefers: the Workout experiment card (running, day 7 review), the Fuel card (eat out, meal prep), the Connection card (reach-outs), editing goals in place, and the 2027 screen (year goals, idea bank, experiment history, streak records, a year heat map per habit), desktop and phone, three themes | Seth picks a direction for each | Done: Workout B, Fuel A2, Connection A, Goals A with an optional C setting, 2027 screen A |
| 3.2 More habits | "Add habit" in Settings (name, kind, target, area, shows on Today; retire keeps history), the starting habits not yet built (meals home/out/skipped, meal prep, phone down, reading), the Fuel card with meals (option A2) and a meal-prep line (prep day, done) | Each kind can be logged and undone; changing a target leaves earlier days alone | Built (0.3.2): your own habits in Today's plan (phone: a Habits card), Fuel with meals and meal prep, Settings to add and change habits, meals-out limit, prep day; database update 0009. Filling in a past day moved to 3.3 |
| 3.3 Goals | Week, month and 2027 goals, each with its want and a measure (tied to a habit, or yes/no), edited in place on Today and Week; 2027 goals on the 2027 screen; Week's goals card becomes real; and filling in a past day from Week's habit grid, marked as added late (moved from 3.2) | Progress bars match the habit data; a goal's history isn't rewritten when it changes; a late entry from the grid updates that day only, and streaks and This week follow | Built (0.3.4): goals on Week (card), Today (strips in habit cards, a setting) and the 2027 screen; filling in the last 14 days from Week's grid; database update 0010 |
| 3.4 Workout experiments | Idea bank (up to 15), one 7-day experiment at a time, sessions with 1–10 enjoyment, the day 7 review in the card, keep / tweak / drop, history on the 2027 screen | A full cycle runs on test data; each outcome lands in the right place (keep becomes a habit or week goal, tweak starts a new run, drop archives with its lesson) | Built (0.3.5): Workout card option B with logging and the day 7 review in place, the idea bank and history on the 2027 screen, the edge menu's Move panel; database update 0011 |
| 3.5 Reach-outs and weekly review | The Connection card (people and how often, nudged by what's due); the weekly review card from Sunday 6 pm on Week and Today (went well, hard, one thing to try, 1–10 per life area), saved reviews on 2027; the 2027 screen complete | A saved review can't be lost by a reload; a reach-out resets its person's clock | Built (0.3.6): the Connection card (option A), the weekly review on Week and Today, life areas in Settings, the 2027 screen's habit year, records, saved reviews and Now; database update 0012 |
| 3.7 Workouts count | Added at the gate (Seth, December 20): a workout is a habit with a weekly target; a rated session (or a logged workout with no experiment running) counts for its day; workouts show in This week, the Week grid, streaks and the 2027 map; the target is set in Settings | A session counts toward its day and the week; the target's history isn't rewritten | Built (0.3.8): workouts a week in Settings; a rated session or Log a workout counts for its day; shown on the Workout card, This week and the Week grid (rest days blank), weeks in a row, goals and the 2027 map; database update 0013 |
| 3.6 Gate | Full tests, independent review, use, approval | As for every milestone gate | Done: full tests pass; independent review (`docs/reviews/2026-12-20-milestone-3-gate.md`) fixed or approved; Seth approved Milestone 3 on December 21, 2026 without the days of use ("Approve, start Milestone 4.") |

## Milestone 4 sprint plan

Planned December 21, 2026, when Milestone 4 began. Approved by Seth December 21, 2026 ("Approve. Start."). It follows ARCHITECTURE ("Claude", the shopping list changes) and SPEC ("Claude", the shopping list, meal prep, Notes). Every Claude action goes through the one set of tools, is logged to `claude_actions`, and appears in Activity with Undo where possible.

| Sprint | Builds | Done when | Status |
| --- | --- | --- | --- |
| 4.1 Designs | Options on the canvas first: the Claude column on Today and its full view (Chat with receipts and suggestion cards, Memory, Activity), the phone's Claude screen and the edge menu's Claude panel; Notes and the gratitude archive; the shopping list (basket panel, stores and aisles, "Similar to", a recipe's "Check you have"); the meal-prep page. Desktop and phone, three themes | Seth picks a direction for each | Done December 22, 2026: Claude as built (card on Today, chat, Memory and Activity in the edge menu's panel), shopping A, meal prep A3, Notes B |
| 4.2 Claude's tools and chat | The shared tool layer (`get_today`, `get_week`, `get_history`, `log_habit`, `undo_log`, `set_top_three`, `add_event`, `move_event`, `remove_event`, `propose_change`, `remember`, `forget`); tables for chat messages, memory and actions; the dashboard chat on the Anthropic API with `docs/AGENT.md`, fresh data each message and the last 20 messages; receipts with Undo; suggestion cards (Accept, Dismiss); quick replies by time of day; the per-user monthly spend cap and spend in Settings | A message that logs water logs it once, shows a receipt and can be undone; a suggestion changes nothing until accepted; nothing outside the tools can be reached | Proposed |
| 4.3 Memory, Activity and the Claude test set | Memory tab (Seth adds, edits, deletes; Claude reads it each conversation); Activity tab (every Claude action from any source, Undo where possible); the 20-message test set from SPEC, run automatically; Claude's drafts where Milestone 3 left room (the weekly review's first two answers, idea-bank suggestions) | All 20 test messages pass; every action shows in Activity | Proposed |
| 4.4 The connector | Remote MCP server at `/mcp` with the same tools, OAuth with Ember's own sign-in (each user reaches only their own data), the short "how to use Ember" guide, and revoking the connection in Settings | Seth adds the connector in the Claude app, asks it to log water, and sees it in Activity marked "Claude app" | Proposed |
| 4.5 Notes and the gratitude archive | The Notes page (free-form notes, edited in place) and the gratitude archive (past entries by day, searchable); Claude can read and add notes through a tool (an approved change before it's built) | A note survives a reload; past gratitude shows by day | Proposed |
| 4.6 Shopping list | The basket panel and list; stores and grocery aisles; typed items sorted by a small fast model; Seth's own moves remembered; ticked items cleared the next day; "Similar to" with Keep both and Merge; the shopping tools for every Claude; recipe to list with web search, scaled, with "Check you have" and the pantry | "Add milk and wood screws" from the Claude app lands in the right stores; a recipe adds its items once and removing it removes its unticked items | Proposed |
| 4.7 Meal-prep page | Pick meals for the coming week, Claude writes recipes, step-by-step instructions and the shopping list; the Fuel card shows "Plan ready" | A plan saved for next week shows on Fuel and its items are on the list | Proposed |
| 4.8 Gate | Full tests, the Claude test set, independent review, days of use, Seth's approval | As for every milestone gate | Proposed |

If Milestone 4 runs long, the shopping list and meal-prep page (4.6 and 4.7) ship in a second push within Milestone 4, as noted above.

## How the project runs

The project follows the standard kickoff framework without changes, with Claude Code doing the development.

**Pace**

- Work stops at the end of every sprint and waits for “continue”.
- Every milestone ends with a gate: full testing, an independent review, a period of real use, and Seth’s approval.
- Questions are asked only when they block work or change the plan. Other choices are made and written down.

**Records in the repo**

| File | Holds |
| --- | --- |
| `CLAUDE.md` | Standing rules, the stack, how to build, test and deploy |
| `docs/ARCHITECTURE.md`, `docs/SPEC.md` | The approved architecture and spec, changed only through the change process |
| `docs/PLAN.md` | Milestones, sprints, acceptance criteria and status |
| `docs/PROGRESS.md` | Sprint log, newest first |
| `docs/DECISIONS.md` | Dated decisions and approved changes, in Seth’s words where he made the call |
| `docs/BACKLOG.md` | Ideas, feedback and known issues not yet scheduled |
| `docs/TESTING.md`, `docs/reviews/` | How to test; one review report per milestone |
| `docs/AGENT.md` | The in-app Claude’s instructions, allowed actions and test set |
| `CHANGELOG.md` | What changed in each version, in plain words |

Every session starts by reading the rules, plan and latest progress, then reports in three lines where things stand. Records are updated in the same commit as the work.

**Changes.** Feedback from daily use is sorted into fix now, next milestone or backlog before anything is acted on. A change to the approved architecture, spec or milestone order needs approval and an entry in the decisions log.

**Versioning.** Versions read 0.milestone.push, so 0.2.3 is the third push after Milestone 2 was approved. The number shows in Settings and goes up with every push to the hosted build.

**Testing and review**

- Automated tests for streak and date logic, calendar merging and the Claude action limits.
- A use checklist on iPhone and desktop each sprint.
- An independent review at each milestone by a fresh session that has not seen the build work. Risky pieces (sign-in, database rules, calendar writes, Claude actions) get a lighter review inside the sprint.

**Always stop and ask before** starting a sprint or milestone, changing the approved documents, deleting data, creating accounts, spending money, or removing an approved feature.

## What Seth sets up

Only the first four items are needed to start Milestone 1; the rest come with the milestone that uses them. Exact click-by-click steps are given when each is due.

- [ ] Create a new private GitHub repo for the project (Milestone 1)
- [ ] Create a Vercel project linked to that repo (Milestone 1)
- [ ] Add the subdomain record at GoDaddy pointing to Vercel (Milestone 1)
- [ ] Create a new Supabase project and share its keys with the build through Vercel settings (Milestone 1)
- [ ] Add the dashboard to the iPhone Home Screen (Milestone 1, sprint 1.5)
- [ ] Create the hub calendar account and approve the dashboard’s access to it (Milestone 2)
- [ ] Add the calendar feed link to Coparent Sidekick, built in that repo (before Milestone 2)
- [ ] Create an Anthropic API key with a monthly spend limit (Milestone 4)
- [ ] Allow notifications on the iPhone and connect Claude Duet (Milestone 5)

* [ ] Install the Ember Health iPhone app from Xcode and allow Health access (Milestone 6)

## Milestone 0 decisions

Seth confirmed these six points on December 18, 2026. They carry into the architecture document and spec.

1. **Name and address:** Ember, at ember.idlefalse.com, repo named `ember`.
2. **Calendar hub:** a new Google account, which Seth sets up.
3. **Day rollover:** midnight Mountain Time.
4. **Where things are edited:** anything that changes by the day, week or month is edited in place on the main page: top three, the current experiment, this week’s goals, people to reach out to, the meal-prep plan. Slow-changing targets such as the water goal, supplement list and weekly workout goal live in Settings.
5. **History is kept:** changing a setting applies from that day forward and never rewrites earlier days. Each day is judged against the goal that was in force on that day.
6. **Milestone order:** as listed, with Apple Health added as Milestone 6 through a small personal iPhone app.
7. **Claude’s memory:** on, shown as a list each user can read, edit and delete in its own tab.
8. **Accounts:** invite only, for Seth and a few family or friends, each with separate data.
