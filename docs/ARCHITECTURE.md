# Ember architecture

Dec 18, 2026 · @Seth

## Summary

Ember is a Next.js web app at ember.idlefalse.com, backed by its own Supabase database, with one set of Claude tools that the dashboard chat, the Claude app and Claude Duet all share. Seth approved this document on December 18, 2026. It is now locked and changes only through the change process in the [build plan](https://claude.ai/artifact/QEGGswxWgX1T1wpxdsg9aq).

Three choices shape everything else:

- **One source of truth.** Every log, goal, event and note lives in the dashboard’s database. The calendar and Claude read from it and write to it; nothing is kept in two places.
- **History is never rewritten.** Goals and settings are stored with the date they take effect, so a change applies forward only.
- **Claude is limited by its tools.** Every way Claude reaches the dashboard goes through the same short list of allowed actions, so it behaves the same in every app.

## At a glance

*Diagram: Every route to Claude goes through one set of dashboard tools (life dashboard parts · 3 ways in, 1 app, 4 outside services)*

The dashboard, the Claude app and Claude Duet all reach Seth’s data through the same Claude tools, so the limits are the same wherever he asks. Scheduled jobs also write to the database when they sync the calendar and close each day.

## Stack and hosting

Everything runs on services already in use for Coparent Sidekick and Ops Console, each as a new project of its own.

| Part | Choice | Notes |
| --- | --- | --- |
| Repo | `smorgan2217/ember`, private | Records as set out in the build plan |
| App | Next.js (App Router), TypeScript, Tailwind | One codebase for desktop and phone; layout adapts by screen width |
| Hosting | Vercel, new project, free tier | Production at ember.idlefalse.com; every push to main deploys |
| Address | `ember` record at GoDaddy pointing to Vercel | Hidden from search engines |
| Database | Supabase (Postgres), new project | Row rules limit every table to the owner |
| Sign-in | Supabase emailed link | Invite only; sessions last 30 days per device |
| Email | Existing Resend account, from `ember@idlefalse.com` | Sign-in links only |
| Scheduled jobs | Vercel cron | Calendar refresh every 15 minutes, reminders, nightly checks |
| Claude | Anthropic API, server side only | Spend cap set on the key |
| Connector | Remote MCP server at `ember.idlefalse.com/mcp`, part of the same app | Used by the Claude app and Claude Duet |
| Push | Web Push from the installed Home Screen app | No App Store, no extra service |

**Theme and layout.** The three themes (Light, Dark, Classic Dark) are colour tokens chosen per device and saved. The desktop Today screen is laid out on a four-column grid that fills the window without scrolling (see Approved changes); below 1100 px wide it drops to two columns, and on a phone to one, with a bottom tab bar.

**Time.** All dates are calendar days in Mountain Time (America/Denver), with the day ending at midnight. Stored timestamps are UTC; daylight saving changes are handled by the time-zone rules, not by fixed offsets.

## Data model

Each day’s progress is calculated from raw log entries measured against the goal that was in force that day, so changing a goal never alters a past result.

**Kinds of data**

| Table | Holds | Changes how |
| --- | --- | --- |
| `habits` | Each tracked habit: name, kind (count, yes/no, rating, text), area, display order | Renamed or retired, never deleted while it has history |
| `habit_targets` | A habit’s target and schedule, with the date it takes effect | A new row per change; the old row stays |
| `settings` | Slow-changing values such as the theme and reminder times, with the date each takes effect | A new row per change |
| `log_entries` | Every tap and entry: habit, day, value, time, and who made it (Seth, dashboard Claude, Claude app, Duet) | Added; an undo marks the entry undone rather than erasing it |
| `daily_items` | Top three and other items for a given day | Edited in place on the main page |
| `goals` | Weekly and yearly goals with their stated “want” and progress measure | Edited in place; a change is dated |
| `experiments` | Workout experiments: name, why, start and end days, outcome (kept, tweaked, dropped) | Edited in place on the main page |
| `people` | People to stay in touch with, how often, last contact | Edited in place |
| `events` | Seth’s own events and cached events from subscribed feeds, with source and calendar ID | Synced; feed rows are read-only |
| `claude_memory` | Short notes Claude keeps between conversations | Seth reads, edits and deletes them in the Memory tab |
| `claude_actions` | Every action any Claude took, with its inputs and result | Added only |
| `day_summaries` | One row per closed day: each habit’s value, target and whether it was met | Written once at midnight; recalculated only by a deliberate repair job |

**How a goal change works.** Raising the water goal from 8 to 10 on March 1 adds a target row starting March 1. February still shows 8 of 8 as met; March 1 onward needs 10. Streaks are counted from the met or not-met result of each day, so a change does not break a streak by itself.

**Where things are edited.** Items that change by the day, week or month (top three, the current experiment, this week’s goals, people to reach out to, the meal-prep plan) are edited in place on the main page, expanding within their card. Slow-changing targets and the supplement list are edited in Settings.

## Calendar sync

The dashboard reads any number of subscribed calendar feeds, read-only, plus an editable “Life” calendar in the new Google account; it writes only to Life. Coparent Sidekick is the first feed; a school calendar or US holidays can be added the same way.

| Calendar | Filled by | Dashboard can |
| --- | --- | --- |
| Subscribed feeds (Coparent Sidekick, school, holidays, others) | Any feed link Seth adds in Settings | Read only |
| Life | The dashboard, Claude, or Seth in Google Calendar | Read, add, move, delete |

**How it runs**

1. Seth signs in to the Google account once from Settings and allows calendar access. The dashboard stores the refresh token encrypted.
2. Every 15 minutes, and when the Today screen opens, the dashboard fetches changes to the Life calendar using Google’s change tokens, and reads each subscribed feed directly.
3. Both are stored in `events`, marked by source. Feed events show a lock and their feed’s name and cannot be edited anywhere in the app.
4. An event added in the dashboard is written to Google first, then stored, so the two never disagree.

**Why the feed is read directly.** Google can take many hours to refresh a subscribed feed, so the dashboard does not wait for it. The subscription in Google exists so feed events also show in Google Calendar on Seth’s phone.

**Coparent Sidekick work needed.** A private feed link, one per parent, that can be reset if it leaks. This is built in the Coparent Sidekick repo before Milestone 2.

**Approved change, December 18, 2026.** Seth asked for feeds to be general rather than Coparent-only, so several can be added, named and coloured in Settings. Replaces the single coparent calendar in the approved version.

## Claude

One set of tools, served from the dashboard, is the only way any Claude reaches Seth’s data: the chat inside the dashboard, the Claude app on phone and desktop, and Claude Duet all use it.

| Where Seth talks to Claude | How it connects | Instructions come from |
| --- | --- | --- |
| Dashboard chat | The dashboard calls the Anthropic API and offers the tools directly | `docs/AGENT.md`, loaded on every message |
| Claude app (phone, desktop, web) | A custom connector pointing at `ember.idlefalse.com/mcp`, added once in Seth’s account | The tools’ own descriptions, plus a short “how to use the dashboard” guide the connector serves |
| Claude Duet | The same connector, which carries over from the account | Same as the Claude app, plus any Duet routine Seth sets up |

**The tools**

| Tool | Does |
| --- | --- |
| `get_today`, `get_week` | Reads habits, targets, logs, events, goals and the current experiment |
| `get_history` | Reads day summaries for a date range |
| `log_habit`, `undo_log` | Logs or undoes water, supplements, workouts, ratings, mood and gratitude |
| `set_top_three` | Sets or changes today’s top three |
| `add_event`, `move_event`, `remove_event` | Changes the Life calendar only |
| `propose_change` | Suggests a new experiment, goal or reach-out; it appears as a card for Seth to accept |
| `remember`, `forget` | Adds to or removes from the visible memory list |

There are no tools for changing feed events, settings, targets, deleting history, or reaching anything outside the dashboard, so no instruction can lead Claude to do those things.

**Keeping it on task**

- **Instructions.** Scope (habits, goals, schedule and reflection), tone (no guilt, offer a smaller step), honesty (says plainly when a goal is slipping), and limits (tracks supplements but gives no medical advice). The dashboard chat answers an off-topic question briefly and returns to the dashboard.
- **Fresh data every message.** The dashboard chat gets today’s state from the database each time, plus the last 20 messages. Older chat is not sent, so it cannot drift over a long thread.
- **Audit trail.** Every tool call from any Claude is stored in `claude_actions` and shown in an Activity list.
- **Test set.** About 20 sample messages, including off-topic and pushy ones, run against the instructions and tools at each milestone gate and on every change to `docs/AGENT.md`.
- **Model and spend.** A current Sonnet model by default, with a monthly cap on the API key.

**In the Claude app** the connector’s tools follow the same limits, but the conversation itself is a normal Claude chat, so it is not held to the dashboard topic. Duet’s approval settings still apply to its actions.

**Connector sign-in.** The connector uses OAuth with the dashboard’s own sign-in, so each user connects with their own account and reaches only their own data, and the connection can be revoked from Settings.

## Notifications and the iPhone app

The dashboard installs to the iPhone Home Screen as a web app and sends its own push reminders; Claude Duet adds briefs and check-ins on top.

- **Install.** Opened in Safari and added to the Home Screen, it runs full screen with its own icon. iOS allows push only for web apps installed this way.
- **Reminders.** Set per habit in Settings (for example water at 10, 1 and 4). A scheduled job sends each one only if that habit is still short of its target, so a done habit stays quiet.
- **Quiet hours.** No pushes between 9 p.m. and 7 a.m. unless Seth changes it.
- **Duet.** Morning brief and evening check-in, set up as Duet routines that read the dashboard through the connector. Pushes work without Duet.
- **Weak signal.** A log made offline is held on the phone and sent when the connection returns, so a tap is never lost. (See Approved changes, December 19, 2026: late taps.)

## Security and privacy

Only invited people can sign in, each sees only their own data, and every layer checks it, not just the screen.

- **Sign-in.** Emailed link, for invited addresses only; any other address gets no account.
- **Database.** Row rules on every table allow each user their own rows only. The server uses the service key only in scheduled jobs and never sends it to the browser.
- **Secrets.** Google refresh token, Anthropic key and push keys live in Vercel’s encrypted settings; the Google token is also encrypted in the database.
- **Connector.** OAuth with short-lived tokens, limited to the tools listed above, and revocable from Settings.
- **Hidden from search.** `noindex` on every page and a blocking `robots.txt`.
- **Backups.** Supabase daily backups, plus a weekly export of all data as JSON that Seth can download from Settings.
- **What goes to Anthropic.** Only the data a Claude reply needs: today’s state, recent messages and the memory list.

## Testing, deployment and versioning

The riskiest logic (days, streaks, targets over time, calendar merging and Claude’s limits) gets automated tests; the rest is checked by using it.

| Kind | Covers | When |
| --- | --- | --- |
| Unit tests (Vitest) | Day boundaries across daylight saving, streaks with missed days, targets that change mid-month, calendar merging | Every commit |
| Database tests | Row rules refuse another user’s reads and writes | Every commit |
| Browser tests (Playwright) | Sign-in, logging and undo, theme switch, one-screen fit at 1440 by 900, phone layout at 390 wide | Every push |
| Claude test set | About 20 messages, checked for scope, tone and correct tool use | Each milestone gate and each change to the instructions |
| Use checklist | Real use on iPhone and desktop | Every sprint |

**Deployment.** Pushes to main go to production at ember.idlefalse.com. Pull requests get a Vercel preview link. Database changes are migration files in the repo, applied by Seth in Supabase’s SQL editor, as with Ops Console.

**Versioning.** 0.milestone.push, shown in Settings and written to `CHANGELOG.md` on every push.

## Approved changes

**Approved change, December 20, 2026: late writes and filling in a past day (Milestone 3 gate).** Asked whether to approve, as built, filling in a forgotten entry from Week (the last 14 days, written by the server with the secret key and followed by re-scoring that day) and late taps covering more kinds than the original list, Seth chose "Approve as built". This replaces "This is the only case where a closed day's records change" under the late-taps change below: a closed day's records change in two cases, both written by the server with the secret key after `requireUser()` (including the authenticator step), limited to that person, and followed by re-scoring that day. (1) **Late taps**: also habits, meals, workout ratings and reach-outs; a meal that arrives late can move the meals habit's start back to that day. (2) **Filling in a past day** from Week's habit grid: one of the last 14 days, each entry marked "added late" and sent with an ID so it's saved once; only entries added late can be taken back there; opening a day doesn't change it. Signed-in people still can't write to past days themselves. The secret key's list of uses gains this one.

**Approved change, December 20, 2026: people and reach-outs (Milestone 3 gate).** Asked whether to approve the data split as built, Seth approved it: `people` holds each person, how and how often (and a snooze); a separate `reach_outs` log holds each reach-out (added and undone, never erased), so a person's last contact comes from the log rather than being overwritten. Likewise workout sessions (`experiment_sessions`) and meals (`meal_logs`) are logs of their own with the same rules.

**Approved change, December 19, 2026: the secret key's uses in Milestone 2 (gate).** After the two keys, the risk, the guards and the database-function alternative were explained, Seth: "I'll approve as built for now, and we will see what the reviewer says as well." The gate review (`docs/reviews/2026-12-19-milestone-2-gate.md`) found both uses sound. The secret key is now used in seven places: sending invites, removing an account (admin only), writing day summaries, writing a late tap and re-scoring its day, writing calendar-feed events (and the feed's fetch record), keeping the Google connection and the Life calendar copy, and, if ever added, scheduled jobs. Each runs only after `requireUser()` or `requireAdmin()` (including the authenticator step) and is limited to that person; accepting an invite instead checks the hashed one-time invite token, since the person has no account yet. This replaces the list under Security and privacy.

**Approved change, December 19, 2026: Life calendar read in full (Milestone 2 gate).** Asked whether reading the kept window of the Life calendar each time (instead of Google's change tokens) is fine, Seth: "I guess that's fine.... as long as it isn't an issue. The calendar sync has seemed to be fast enough for me, so no real concerns there." This replaces "using Google's change tokens" in Calendar sync step 2.

**Approved change, December 19, 2026: calendar sync on demand.** Seth: "Can we just have it refresh on demand when the app opens, rather than just a scheduled job? With a pull down to refresh or something similar to force a sync? I don't understand why it needs to refresh automatically and take up a scheduled job? Every 15 minutes while it's open is not helpful, I would have to leave the app open for up to 15 minutes to align that timing." Feeds are read by the server when Today opens or regains focus (skipped if read in the last minute) and on pull to refresh or the Refresh button (always). No scheduled job syncs feeds; a scheduled job is added only if a later feature (such as nudges in Milestone 5) needs calendar data while Ember is closed, and that would come back to Seth first.

**Approved change, December 19, 2026: shopping list intelligence, screen time and more Apple Health data.** Seth: "when we add the Ember Health app, or whatever we end up calling it, id also like to bring in screen time and be able to set goals in Ember and tie them to actual screen time. Anything else we could tap into using that app that would be helpful?" and "If I add something that seems similar, can we flag that as well? ... can I tell it a dinner idea, have it find a recipe online, and then add the ingredients automatically to my shopping list, with a list of common items I need to verify that I may already have on hand (olive oil, butter, seasonings, etc.)" Asked whether to add these and the Health items proposed, Seth: "Yes."

- **Shopping list (Milestone 4).** New `recipes` table (user ID, name, link, servings, added by) and a `pantry` table (user ID, item name, "always have" or count of times confirmed on hand). `shopping_items` gains a recipe ID, a "check you have" flag and a "similar to" item ID. New tool `add_recipe_to_list`: the server calls Claude with Anthropic's web search and web fetch tools to find and read the recipe, then adds the items through the same path as `add_to_shopping_list`. Web search is charged per search (about $10 per 1,000) on top of tokens, inside the existing monthly cap; a recipe uses one to three searches.
- **Screen time (Milestone 6).** Ember Health uses Apple's Family Controls and Device Activity frameworks (the Family Controls entitlement, which works for a personal development build). Apple keeps exact usage inside the device, so the app sets threshold checkpoints in a Device Activity monitor extension, which records each one passed in shared app storage; the app sends them to Ember (`screen_time_marks`: user ID, day, goal, threshold, time passed). The optional app lock uses Managed Settings. First step of Milestone 6: a prototype to confirm the checkpoints fire reliably and how quickly they can reach Ember.
- **More Health data (Milestone 6).** HealthKit reads for sleep stages, workouts with heart-rate zones, exercise minutes, stand hours, active energy, time in daylight, resting heart rate, heart-rate variability, VO2 max, mindful minutes, water and State of Mind; writes for water and State of Mind. Stored in `health_samples` (user ID, kind, start, end, value, source ID so a re-sync never duplicates), with row-level security and the authenticator rule. App Intents for Siri and Shortcuts, WidgetKit widgets, and an optional geofence for the gym prompt.

**Approved change, December 19, 2026: shopping list (Milestone 4) and no zoom.** Seth: "I would also love to add a shopping list feature that claude can add things to my list, determine whether it's a grocery store item, home improvement store, other, or any, and if grocery store, organize by aisle. Please add to the roadmap where it makes sense." And: "With these few fixes and additions, approved, proceed."

- **Data model.** A new `shopping_items` table: user ID, name, quantity or note, store (grocery, home improvement, other, any, or not sorted yet), aisle (grocery only, from a fixed list), who added it (Seth, dashboard Claude, Claude app, Duet), added, ticked and cleared times, and a tap ID so a repeated add counts once. Row-level security and the authenticator rule like every personal table. A small `shopping_choices` table remembers Seth's own store and aisle moves by item name. Ticked items are cleared (marked, not erased) the next day.
- **Claude tools.** `get_shopping_list`, `add_to_shopping_list` (one or more items; Claude gives each one's store and aisle), `tick_shopping_item` and `remove_shopping_item`, all logged to `claude_actions` like the other tools. An item typed by hand is sorted by a short server-side call to a small, fast Claude model; if that fails it stays under "Not sorted yet" and is sorted on the next call. Seth's own moves win over Claude's choice.
- **No zoom (Theme and layout).** The page sets no zooming (maximum scale 1), cancels Safari's pinch gesture, turns off double-tap zoom, keeps text boxes at 16 points or more on touch screens (so iOS doesn't zoom into them), and turns off text selection outside text boxes.

**Approved change, December 19, 2026 (Sprint 1.5b).** Seth, on taps that reach Ember after their day: "Go with your recommendation on late taps." On the phone menu: "Definitely the edge tab." These replace the matching text above.

- **Weak signal (Notifications).** A log made offline is held on the device and sent when the connection returns. If it arrives after its day has ended, it still counts toward the day it was made, provided it arrives within 48 hours (judged by the server's clock against the time the tap was made, with five minutes' allowance for a fast device clock, and no more than two days back). This covers water, supplements, top-three ticks and text, check-ins and gratitude. A late move or carry-over of top-three items is not saved, and the person is told. Signed-in people still cannot write to past days themselves (the history guard); the server writes a late tap with the secret key, after `requireUser()`, limited to that person, and then scores that day again (its summary rows are replaced) so streaks and This week include it. This is the only case where a closed day's records change. If midnight passes with no connection, the device starts the new day itself, so new taps go to the new day.
- **Secret key (Security and privacy).** Adds a fifth use to the list below: writing a late tap to its own day and re-scoring that day.
- **Navigation (Theme and layout).** The phone also has the edge menu (resting tab, icon bar, panels as one surface), holding the Move, Water and Habits rings, Claude and Settings; the bottom tab bar keeps the pages. On the phone the menu opens on a tap, a light shade behind it closes it, and every panel reaches past both ends of the bar so each one joins it the same way. The menu sits on the right by default, or on the left: a setting per device (a cookie, like the theme), on the phone and on a computer.

**Approved change, December 19, 2026 (Milestone 1 gate).** Seth: "Yes update the arch doc." These replace the matching text above.

- **Day summaries (Data model).** A closed day's summary is written on the first visit after midnight (or when an open window reaches midnight), from the raw logs and the targets in force that day, rather than by a job at midnight. The result is the same; it avoids the free-tier scheduled-job limits. Summaries are still written once and recalculated only by a deliberate repair job.
- **Secret key (Security and privacy).** The server uses the secret (service) key in four places, each only after checking who is signed in (`requireUser()` or `requireAdmin()`), with every query limited to that person: sending invites, removing an account (admin only), writing day summaries, and, from Milestone 2, scheduled jobs. It never reaches the browser.
- **Browser tests (Testing).** Puppeteer with the system's Chrome instead of Playwright: `npm run test:layout` (Today fills the window at desktop sizes in all three themes, no sideways scrolling on tablet or phone, the edge menu opens) and `npm run test:outbox` (taps waiting with saving blocked show the right count, including after a reload). Signed-in flows (sign-in, logging, undo, theme) get browser tests once a test Supabase project exists; until then the use checklist covers them.

**Approved change, December 18, 2026 (Sprint 1.2b).** Sign-in sends a 6-digit email code as well as the link. People may turn on an authenticator app (Supabase multi-factor, time-based codes). A restrictive database rule (`supabase/migrations/0002_mfa.sql`, `public.mfa_satisfied()`) hides every row from a session that has not passed the authenticator step when one is turned on; every new table gets the same rule. Desktop Today fills the window rather than fitting 1440 by 900 only, and the browser test checks the fit at 1440 by 780.

Seth approved these changes on December 18, 2026, with the spec. They replace the matching parts above where the two differ.

**Invite-only accounts for family and friends.** The app can hold a few users besides Seth, each with fully separate data.

- **Invites.** Seth is the admin. An Invites page in Settings sends an emailed invite link that works once and expires after 7 days. The sign-in page offers no sign-up; an address without an invite gets no account.
- **Data.** Every table carries the user it belongs to, and database rules limit each user to their own rows. The admin cannot read other users’ data.
- **Per user.** Each user connects their own Google account and feeds, sets their own targets and reminders, and connects their own Claude app or Duet through the connector.
- **Claude cost.** Dashboard chat runs on Seth’s API key, with a monthly spend cap per user set by the admin.
- **Name.** The app carries a neutral name set in one place, not Seth’s name.

**Apple Health.** Workouts, steps and sleep can flow in from Apple Health. A web app cannot read Apple Health directly, so a small personal iPhone app does it (changed from an iOS Shortcut on December 18, 2026).

- **The app.** “Ember Health”, a SwiftUI app with one screen: connection status, last sync, and Sync now. It reads workouts (type, minutes), steps and sleep hours from HealthKit and sends them to `ember.idlefalse.com/api/health` with the user’s personal token.
- **Sync.** HealthKit background delivery wakes the app when a new workout or sleep record is saved, so data arrives without opening it. Health data is only readable while the phone is unlocked, so a sync waits until the next unlock.
- **Sign-in.** The user creates a token in Ember’s Settings and scans it as a QR code in the app. Each user can revoke their token.
- **Install.** Built on Seth’s Apple Developer account and installed on his iPhone from Xcode. Family or friends get it through TestFlight; TestFlight builds expire after 90 days, and the first build for outside testers needs Apple’s beta review. No App Store listing.
- **Merging.** A Health workout fills the day’s workout log, matched by Health’s own record ID so a second sync never duplicates it.

## Risks and items to confirm

| Risk | Effect | Plan |
| --- | --- | --- |
| Coparent Sidekick feed not ready | Milestone 2 blocked | Swap Milestones 2 and 3, as the plan allows |
| Google app verification | Google shows an “unverified app” warning and may expire tokens after 7 days while the app is in testing | Publish the Google project for Seth’s own use; confirm token life in sprint 2.1 |
| iOS web push limits | Pushes fail if the app is removed from the Home Screen or notifications are off | Settings shows push status and sends a test |
| Duet routines reading a custom connector | Briefs might not use dashboard data | Confirm at the start of Milestone 5; pushes cover reminders either way |
| Vercel free-tier cron limits | Fewer refreshes than every 15 minutes | Refresh on screen open as well; move jobs to Supabase if needed |
| API cost | Unexpected spend | Monthly cap on the key; usage shown in Settings |
