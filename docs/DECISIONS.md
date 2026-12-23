# Decisions

Newest first. Seth's calls are recorded close to how he said them.

## 2026-12-22 — Sprint 4.2 choices (Claude's tools and chat)

- **The model** is a current Sonnet (`claude-sonnet-5-5`), changeable with `EMBER_CLAUDE_MODEL` in Vercel. Spend is counted at Sonnet prices ($3 in, $15 out per million tokens).
- **The cap** counts each calendar month in Mountain Time. Usage is saved after every round with Claude, and the cap is checked before the next round. Each person's default cap is $10.
- **Today's Claude card** shows Claude's latest message and one button: See suggestion, Reply, Review (when there's something to undo), or Open chat. It only opens the panel, and sends nothing.
- **Claude's taps** carry IDs worked out from the action, so a retry or a second Undo press changes nothing twice. A log that fails partway is taken back.
- **Who made an entry** is saved as Claude only by server code (a symbol the browser can't send). Log entries may now name "claude_dashboard", "claude_app" or "duet" (database check 29 updated).
- **Gratitude added by Claude has no Undo** from the receipt (it can be removed on the card), and a check-in has Undo only when it replaced an earlier one.
- **Held back:** the admin setting each person's cap (SPEC, Invites) needs the secret key, which ARCHITECTURE doesn't list for it. That waits for Seth's approval.
- **Short windows:** on a computer window under 760 px tall, the check-in card's "earlier today" line is hidden, so Today fits without scrolling.

## 2026-12-22 — Sprint 4.1 picks (Milestone 4 designs)

- **Claude, phone and computer:** as built today. Seth: "a small card that has an action button, depending on what's displayed (last message), that pops out the interface for chat from the side bar menu. And the full chat experience lives in the side bar menu, in both mobile and desktop." So Chat, Memory and Activity live in the edge menu's Claude panel; Today keeps the small Claude card.
- **Shopping list:** A, "by store and aisle."
- **Meal-prep page:** A, with days added from B, but uncluttered and phone first ("this will be a mobile first system"). Two phone options drawn on the canvas for him to pick: A2, days on each picked meal; A3, days as a step Ember fills in.
- **Meal prep, round 2:** A3, "days as a step": three short steps in place (meals, days, plan); in the days step Ember fills a compact Monday-to-Friday list of lunch and dinner slots, and Seth changes any slot or marks a night out.
- **Notes and the gratitude archive:** B, one journal by day: each day's gratitude, check-in mood and notes together, with search and a month jump.

## 2026-12-21 — Milestone 3 approved; Milestone 4 begins

- **Milestone 3 approved** by Seth: "Approve, start Milestone 4." He approved without the gate's days of real use; anything he finds in use is sorted into fix now, next milestone or backlog as usual.
- **Milestone 4 sprint plan** written and proposed (PLAN, "Milestone 4 sprint plan"): designs first, then Claude's tools and chat, Memory and Activity with the test set, the connector, Notes, the shopping list, the meal-prep page, and the gate.

## 2026-12-21 — Sprint 3.7 choices (workouts count)

- **What counts:** a day with a rated experiment session, or with "Log a workout" ticked (shown on the Workout card when no experiment is running). One a day at most.
- **The weekly target** is the workout habit's target (Settings > Habits > Workouts, 1 to 7 a week), stored with the date it starts, so each week is judged by the target in force then.
- **Rest days aren't misses:** on the Week grid and the 2027 map a day without a workout is blank, not red.
- **The streak is weeks in a row** that met the target (shown on the Workout card), since workouts aren't daily; the 2027 records leave workouts out for the same reason.
- **Goals** can be tied to workouts (days worked out); words like workout, gym, lift, run or ride suggest it.

## 2026-12-20 — Milestone 3 gate: Seth's approvals

Asked four questions after the gate review (`docs/reviews/2026-12-20-milestone-3-gate.md`):
- **Late writes and filling in a past day:** "Approve as built" (ARCHITECTURE and CLAUDE.md updated with Approved change notes).
- **Differences from SPEC:** approved all four as built: the review card's placement, the Connection card listing everyone, people plus a reach-out log, up to 12 goals per period (SPEC and ARCHITECTURE notes).
- **Workouts in the week and streaks:** "Fix before the gate": Sprint 3.7, a short sprint before Milestone 3 closes.
- **Notes and the gratitude archive:** "Milestone 4, with Claude".

## 2026-12-20 — Sprint 3.5 choices (reach-outs, weekly review, the 2027 screen)

- **Connection card, option A** (Seth: "Connection card: A."): everyone on the list, due first. A person is due once the days since the last reach-out reach their "how often"; someone never reached is due from the day they're added. Done marks today (tap again to take it back) and goes through the device's outbox like other taps, counting toward its own day when it arrives late. Tap a name to change the name, how (call, text, visit, coffee) and how often, snooze a week, or remove them (their reach-outs stay). Up to 40 people. The architecture's `people` table is split in two: people, and a log of reach-outs (added and undone, never erased), so "last contact" comes from the log rather than being overwritten.
- **Weekly review:** a week's review opens on its Sunday at 6 pm and can be written until the Saturday after; then it's kept as it was. The database checks the days; the app (on the server's clock) checks the 6 pm. On Today it shows in the top-right card (in place of the sample Claude note) from Sunday 6 pm through Monday while it isn't saved; on Week it's always in the side column. What's typed is kept on the device until saved, so a reload doesn't lose it. Claude's draft of the first two answers comes in Milestone 4.
- **Where things sit, differing from SPEC's wording:** the review card is in Week's side column rather than above the calendar (the calendar keeps its height); on Today it takes the place of Claude's (sample) note from Sunday 6 pm through Monday; and the Connection card lists everyone, due first, rather than only those due (Seth's pick A shows the whole list).
- **Device drafts** of a review are kept per person and week, written only when typing, dropped if the review was saved again elsewhere since, and cleared at sign-out.
- **Life areas** (Settings): names and order, up to 8, from today on; defaults Body, Fuel, Mind, People, Gratitude, Kids (SPEC). Each review keeps the names it was rated with.
- **The 2027 screen:** each habit's days as a map (pick a habit), brighter when met, from closed days; before 2027 starts it shows the last 12 months. Records are each habit's longest run of met days in that range. Saved reviews are listed under the year's goals; the running experiment shows as "Now".

## 2026-12-20 — Sprint 3.4 choices (workout experiments)

- **The card is option B** (Seth: "Workout card: B"): a normal card with a bar per day of the run, as high as that day's 1–10 rating, the average as a dashed line, Log session and Change plan opening in place. From day 7 the same card is the review: sessions, average, best, notes, then keep, tweak or drop.
- **One rating a day.** Logging again changes the day's rating; it can be cleared the same day. Sessions are logged on the run's 7 days only. A rating made offline counts toward its own day when it arrives late (within 48 hours, as approved for late taps).
- **Keep** makes a standing yes/no habit (area Body) on the days chosen, suggested from the days that had a session. Weekly goals don't repeat yet, so keep makes a habit rather than a week goal; a goal can be added for it on Week.
- **Tweak** names the one change, finishes the run, and starts the next 7 days today with the change added to its plan; the new run points back to the one it tweaks.
- **Drop** needs one line on what was learned. Dropping is also how an experiment stops early (Change plan > Stop early); keep and tweak wait for day 7.
- **The days a rating can be on:** the run's 7 days, up to the day it finished if that was sooner. So a rating made on day 7 still counts if Keep was pressed first, and nothing is added after an experiment ends. The same rule holds in the database, the late path and the history.
- **What I learned** is asked for whatever the outcome, as SPEC says ("adds one line on what he learned").
- **Tweak is one database step** (`tweak_experiment`), so a dropped connection can't finish a run without starting the next one. One run follows each tweak.
- **Sessions are their own table** (`experiment_sessions`), with the same rules as other logs (added and undone, never erased), as meals were in 3.2. They don't feed day summaries, streaks or the Week grid yet (BACKLOG).
- **Which rating wins:** on the day, the one that reaches Ember last, as for the other taps.
- **Ideas:** up to 15 in the bank, added on Today's card (when nothing runs) or the 2027 screen, edited in place there, started from either. Finished experiments are kept as they were and listed on the 2027 screen with their ratings and lesson.

## 2026-12-20 — Sprint 3.3 choices (goals, filling in a past day)

- **Goals** are for a week (Monday to Sunday), a month or the year. Year goals are always for 2027 or later, so goals set in December 2026 count for 2027. Each has a title, a why, and a measure: yes/no (tick when done), days a habit was met, or a total of a habit's numbers, at least or at most a target. A goal is tied to a habit by picking it; Ember suggests one from the goal's words (Seth: "I'll go with your recommendation for goals"), and the person can change or clear it.
- **History:** a goal can only be added or changed while its period runs; after that it is kept as it was. How a goal is measured can't change; to change it, remove the goal and add a new one. At most 12 goals per period.
- **Goals on Today** (Seth's option C, as a setting, on by default): a habit's week and month goals show as a small strip in that habit's card.
- **Filling in a past day:** from Week's habit grid, the dots of the last 14 days can be tapped to open that day in place and add a forgotten entry, marked "added late". Past days stay closed to the signed-in client, as the architecture says; the server writes the entry with the secret key after `requireUser()` and its own checks (the habit was tracked that day, a meal logged on the day stays, only added-late entries can be taken back), then re-scores the day. This is the same path approved for late taps on December 19, so no approved document changes. (First built by opening the database guard for added-late entries; the independent review flagged that as a change to the locked architecture, so it was rebuilt this way before the push.)
- **Goal changes are dated:** each change to a goal's name, why, number, done or removed keeps the earlier values with the time (`goal_changes`), as the architecture's goals row asks.
- **Goal numbers:** an "at least" goal needs 1 or more; a "days met" goal can't ask for more days than its period has; a goal's dates must be a whole week, month or year.
- **The 2027 screen** starts with real year goals; the habits-through-the-year map, idea bank and experiments are labelled samples until Sprints 3.4 and 3.5.







## 2026-12-20 — Sprint 3.2 choices (more habits, meals)

- **Where your own habits show:** in Today's plan, as in the approved design ("Phone down, read · Habit"), under a "Habits" heading; on the phone, where the plan isn't shown, a Habits card after Supplements. A count habit has − and +; a yes/no habit is a tick.
- **Fixed after creation:** a habit's weekdays and whether it's "at least" or "at most" can't be changed (the database refuses), so past days are always judged by the rules they had. To change them: remove the habit and add a new one. Name, unit, area, time of day and the daily number (from today on) can change.
- **"At most" habits** (say, coffee) don't count toward the day's progress ring, because a limit isn't a task to tick off; they show amber when over.
- **Meals:** each meal is home, out or skipped, kept in its own table; the newest entry that isn't undone is the meal's state. A day is green with no meals out and all three logged (skipped counts as logged), amber with one out, orange with two or more (in the week grid: met, part, missed). The weekly limit on meals out is optional (Settings > Habits > Meals out, 1 to 21).
- **Meal prep:** a yes/no on the prep weekdays; changing the day retires the old one and starts a new one from today.
- **Ideas offered in Add habit** (Read, Phone down by 9, Walk, Stretch, Coffee) are generic starting points, not anyone's plan.
- **Streak choices** stay the five fixed groups for now; picking a streak for your own habit is in BACKLOG.
- **Moved:** filling in a past day from Week's habit grid goes to Sprint 3.3, because this sprint ran large.
- **Works before the database update:** until Seth applies 0009, Today and Week load as before and Settings says the update is needed for your own habits, meals and meal prep.

## 2026-12-19 — Fuel A2, a meal-prep page, goals as recommended (Sprint 3.1, round 2)

- **Fuel:** Seth: "I think I prefer A2." Today's three meals as labelled buttons (home, out, skipped), the week as a strip below.
- **Meal prep gets its own page.** Seth: "that might be too much to fit into a drop down, or fly out menu. I'm thinking that may even deserve it's own page. it will be selecting from a list of options, then maybe checking the meals wanted for the following week, which will then package up the list, send to claude to prepare the recipe details, step by step cooking instructions, and set up the shopping list. Then, possibly on the fuel card, once that's all done there can be a flag saying the plan is ready." The page depends on Claude and the shopping list, so it moves to Milestone 4, with its own design options on the canvas when that milestone starts. In Milestone 3 the Fuel card keeps a meal-prep line (prep day, marked done) where the "Plan ready" flag will appear.
- **Goals:** Seth: "I'll go with your recommendation for goals." Goals always show on Week's goals card and the 2027 screen; a setting, on by default, also shows a habit-tied goal inside that habit's card on Today. A new goal is measured by a habit (picked from the list, with Ember suggesting one from the goal's words) or yes/no.
- Sprint 3.1 designs are settled: Workout B, Fuel A2, Connection A, Goals A plus the setting for C, 2027 screen A.

## 2026-12-19 — Milestone 3 design picks (Sprint 3.1, round 1)

- Seth: "Workout card: B", "Connection card: A.", "2027 screen: Definitely A."
- **Fuel:** "A. But I need to be able to log breakfast, lunch, and dinner. And it needs to be ranked based on number of times eaten out per day, as well as per week. Green is only for days I ate in all 3 meals. (I also only eat 2 meals most days, so no meal for breakfast doesn't count for or against, and should be accounted for somehow)." Round 2 on the canvas: each meal is home, out or didn't eat; a day is green with no meals out (a skipped meal doesn't count), amber with one, orange with two or more; the week counts meals out against a limit and green days against a goal.
- **Meal prep help:** "I'd also like help with meal prep planning and execution. Help in finding recipes that are easy to prep in bulk, etc. Some sort of a widget or integration w/ claude to assist would be great." Planned: Milestone 3 builds the meal-prep plan in the Fuel card (prep day, recipes, what they cover, a prep-day checklist); Milestone 4 adds Claude finding bulk-prep recipes and putting their ingredients on the shopping list (with "Check you have"). Approved change noted in SPEC.
- **Goals:** Seth leans to A (Week's goals card) and sees value in C (inside each habit's card), maybe as a setting. Recommendation sent; waiting on his answer.

## 2026-12-19 — Milestone 3 plan approved

- Seth: "Yes, go ahead." The six-sprint plan in PLAN stands: designs, more habits, goals, workout experiments, reach-outs and the weekly review, gate.

## 2026-12-19 — Milestone 2 approved; calendar range widened; Milestone 3 begins

- Seth: "M2 approved, move forward to M3."
- **Calendar range.** Seth: "Why does ember only keep a short range on the calendar? Can we expand that to 3 months before and 12 months ahead?" Now 92 days back and 366 ahead (0.2.14). Each refresh reads and stores that whole range, so a refresh does a little more work; at a few calendars it stays quick.
- **Milestone 3 plan** drafted (PLAN) for Seth's approval: designs first, then more habits, goals, workout experiments, reach-outs and the weekly review, then the gate.

## 2026-12-19 — Milestone 2 gate started

- **Calendar sync** reads the kept window rather than Google's change tokens. Seth: "I guess that's fine.... as long as it isn't an issue. The calendar sync has seemed to be fast enough for me, so no real concerns there." Approved change noted in ARCHITECTURE.
- **Secret key's two new uses** (writing feed events; the Google connection and Life copy): Seth asked for more detail before approving ("I can't really approve with the amount of information you've given me here"). Explained (the two keys, why each use needs the secret key, the risk, the guards, the database-function alternative); recommended approving as built. Seth: "Thank you for the detail. I'll approve as built for now, and we will see what the reviewer says as well." Approved change noted in ARCHITECTURE; the gate review found both uses sound.
- Seth: "Continue." The gate's independent review starts.

## 2026-12-19 — Week view (Sprint 2.3)

- **Layout:** A (time grid) is the default, with a switch to B (day lanes). Seth: "I like A. But it would be nice to be able to switch between A and B. As I really like both of them. A would be default/primary for sure." The choice is kept per device (a cookie), like the edge-menu side.
- **Phone:** A becomes three days at a time with a week strip; B becomes a list of the seven days.
- **Dragging:** only your own Life events, and only ones inside one day; snaps to 15 minutes. Several-day and overnight events open instead (change them in Google Calendar). On touch screens a drag starts after holding for about a third of a second, so ordinary scrolling still works.
- **Local copy:** a service worker. App files kept on the device; pages always asked from the server first, with the saved copy only as a 4-second or offline fallback; copies tied to the signed-in person and deleted when someone else signs in, when a page is sent to sign-in, on the sign-in pages and on Sign out; each version installs fresh and removes old copies. Only Today, Week and Settings are kept; nothing from sign-in, saving or the server's data calls.
- **Day-long events** (Seth, December 19): "For events that are 5pm to 5pm the next day should be shown as all day events." Rule, as Google uses: a timed event of 24 hours or more is shown along the top.
- **Kids' days on a shared calendar** (Seth, December 19): chose "Match a word" over turning the label off. A calendar marked as kids' days can name words an event must include; empty counts every event. Kept per calendar in the database, never in code.
- **Not built yet:** filling in a habit for an earlier day from the week grid (in the spec). Moved to the backlog, for Milestone 3 when habits get their own goals.

## 2026-12-19: Server next to the database

Supabase is in us-east-1 (North Virginia), so Ember's Vercel functions are pinned to `iad1` (Washington, D.C.) in `vercel.json`. Moving Supabase would mean a new project and copying data, with little gain from Wyoming, so it stays.

## 2026-12-19: Sprint 2.2 choices (Life calendar)

- **Narrowest Google access:** Ember asks only for "calendars this app created" (plus the account's email, to show which account is connected). It makes one calendar called Life in the account and can't see any other calendar there, including Coparent's. If the Life calendar is deleted in Google, Ember makes a new one.
- **The Google project is published ("In production"), not "Testing",** so Google doesn't sign Ember out every 7 days; with a handful of users the "unverified app" warning shows once at connect time. (This settles the risk in ARCHITECTURE's risk table.)
- **The sign-in token** is locked with AES-256-GCM before it's stored (key in Vercel), can't be read by anyone signed in (column grants), and is only ever used by the server. Disconnecting tells Google to forget Ember's access and clears Ember's copy; the Life calendar stays in Google.
- **Reading the Life calendar:** each refresh reads the window Ember keeps (7 days back, 90 ahead) with repeating events expanded, and replaces Ember's copy in one database step. This replaces the architecture's "change tokens": with refreshes now on demand and a small calendar, reading the window is simpler and can't drift. Writes go to Google first, then to Ember's copy (as the architecture says).
- **On Today:** "+" in Today's plan adds an event for the day shown (a name, all day or a start and end time); tapping one of your own events opens it in place to change or remove it (removing asks first, in place). An event keeps its own day; one spanning several days can be renamed here and has its dates changed in Google Calendar (dragging and moving days comes with the Week view). Feed events stay locked. Your event shows "Overlaps …" when it overlaps a calendar-feed event; it doesn't stop it.
- **Without Google connected,** "+" explains how to connect it, in place.

## 2026-12-19: Claude's icon

Seth: "can we use an icon more like this for the chat button? visually centered. All black is perfect, but 3 stars scattered like this would look much better." Three four-point stars, drawn for Ember, in the button's dark ink on the orange button.

## 2026-12-19: Calendars refresh on demand, with pull to refresh (0.2.2)

Seth: "Can we just have it refresh on demand when the app opens, rather than just a scheduled job? With a pull down to refresh or something similar to force a sync? I don't understand why it needs to refresh automatically and take up a scheduled job? Every 15 minutes while it's open is not helpful, I would have to leave the app open for up to 15 minutes to align that timing." Approved-change notes added to SPEC and ARCHITECTURE.

- Read when Today opens and whenever the app or window comes back into view, skipped if read in the last minute (opening and focusing fire together); pull down at the top of Today (phone) or the Refresh button on Today's plan (computer) always reads, and also sends waiting taps and fetches the day.
- Seth has set up the new Google account, with the Coparent calendar syncing into it. For Sprint 2.2: Ember shows the Coparent calendar from its own feed (locked) and syncs only the Life calendar on that account, so Coparent events don't appear twice.

## 2026-12-19: Sprint 2.1 choices (calendar feeds)

- **Feeds are read by the server, from a copy kept for 7 days back and 90 ahead.** Each feed is read when Today opens, every 15 minutes while it's open, and on returning to the window, each feed at most every 15 minutes. There is no background job yet (Vercel's free plan runs scheduled jobs only daily); it comes with nudges in Milestone 5, when something needs the calendar while Ember is closed.
- **Feed events are written with the secret key** (people can read but not write them, so nobody can edit a feed event), after `requireUser()`, limited to that person. The stored copy is replaced on each read; removing a feed clears its copy. This is a cache, not history.
- **A link is checked before it's saved:** it must be a web or webcal link that answers with a calendar. Ember never fetches an address inside a private network or itself: the check runs on the address the connection actually uses, covers every way of writing an address, and repeats on each redirect. At most 5 MB and 12 seconds for the whole fetch.
- **One refresh of a feed at a time:** a refresh claims the feed for a minute and stamps its rows with its own run ID; rows from other runs are cleared (after the review).
- **Times with no time zone** in a feed are Mountain Time.
- **Repeating events are expanded** into one stored row per occurrence (skipped dates and moved occurrences honoured, cancelled ones left out), at most 3,000 per feed. All-day events keep the calendar's own date; timed events use Mountain Time days.
- **The link is private:** Settings shows only the site and file name; changing it means pasting a new one.
- **Kids' days:** the setting is stored now; shading comes with the Week view (2.3).
- **Today's plan and Next up are real** once a calendar is added (empty states point to Settings). Life events, the "+" to add one, and Claude's suggested blocks come in 2.2 and Milestone 4.

## 2026-12-19: Milestone 1 approved; Milestone 2 begins

Seth: "Approve. Proceed." Milestone 1 is approved before the several days of use the gate calls for; anything found in use comes in as fixes during Milestone 2. The Milestone 1 independent review (`docs/reviews/2026-12-19-milestone-1-gate.md`) and its fixes were done.

- **Milestone 2 doesn't wait for Coparent Sidekick.** The approved feeds are general (any calendar link), so Sprint 2.1 is built and tested with public calendars; the Coparent link is added in Settings when Coparent Sidekick has it. No swap with Milestone 3.
- **Sprints:** 2.1 feeds, 2.2 the Life calendar (Google), 2.3 the Week view (design options on the canvas first, per Seth's standing preference), 2.4 the gate.

## 2026-12-19: Shopping list intelligence, screen time and more from Apple Health on the roadmap

Seth: "when we add the Ember Health app, or whatever we end up calling it, id also like to bring in screen time and be able to set goals in Ember and tie them to actual screen time. Anything else we could tap into using that app that would be helpful?" and "If I add something that seems similar, can we flag that as well? ... can I tell it a dinner idea, have it find a recipe online, and then add the ingredients automatically to my shopping list, with a list of common items I need to verify that I may already have on hand (olive oil, butter, seasonings, etc.)" Asked whether to add these and the Health items proposed, Seth: "Yes."

- **Milestone 4 (with Claude):** similar-item flag; recipe to list using Anthropic's web search, with staples in a "Check you have" group and a learned pantry.
- **Milestone 6 (Ember Health):** screen-time limit goals from Apple's checkpoints (Apple doesn't let apps read exact minutes), with an optional app lock; water and mood both ways; sleep stages; workout heart-rate zones; activity; fitness trends (weekly only); mindful minutes; Siri, Shortcuts, widgets and a gym-arrival prompt. Starts with a prototype to prove the screen-time checkpoints.
- Approved-change notes added to SPEC, ARCHITECTURE and PLAN. Records only; no code yet.

## 2026-12-19: No zoom, no text selection, and a shopping list on the roadmap (0.1.13)

Seth: "The web app on ios is zoomable, which I don't want. And it auto-zooms when clicking into a text field, also don't want. Text should also not be selectable." And: "I would also love to add a shopping list feature that claude can add things to my list, determine whether it's a grocery store item, home improvement store, other, or any, and if grocery store, organize by aisle. Please add to the roadmap where it makes sense." And: "With these few fixes and additions, approved, proceed."

- **Zoom:** off everywhere (pinch, double-tap, and the zoom-in on text boxes, done by keeping boxes at 16 points or more on touch screens; computers keep their sizes). Text selection is off except inside text boxes and the authenticator key in Settings, which is there to be copied. (Note: turning off zoom removes a way to enlarge text; iOS's own text size and Zoom accessibility settings still work.)
- **Shopping list goes in Milestone 4** with Claude, because the store and aisle sorting and adding from the Claude app need the Claude tools and connector. Stores: Grocery, Home improvement, Other, Any store, plus "Not sorted yet" when Claude can't be reached. Grocery uses one standard aisle order rather than a particular store's map. Seth's own moves of an item to another store or aisle are remembered by item name. Approved-change notes added to SPEC, ARCHITECTURE and PLAN.

## 2026-12-19: Edge menu joins always have room (0.1.12)

Seth: "If the fly out item isn't good enough to implement the rounded transition, maybe the radius can auto adjust to a smaller radius to allow for it? Or some other solution?" Both: panels keep 48 points of room at each end (enough for the full 26 corner and 22 join), and the corner and join shrink together if there is ever less. Late taps confirmed: "Good on late taps."

## 2026-12-19: Phone edge menu and late taps (Sprint 1.5b)

Seth: "Definitely the edge tab. Easily accessible one handed. I'd like a setting to be available whether it's on the left or right of the screen, right is default. Make sure the "connected" feel matches the desktop experience with no odd transitions based on the size of the fly out item." And: "Go with your recommendation on late taps." Approved changes added to ARCHITECTURE.md and SPEC.md, and CLAUDE.md's navigation rule updated.

- **Phone bar** holds the three rings, Claude and Settings; the pages stay in the bottom tab bar, so there's nothing in the menu twice.
- **Same join for every panel on the phone:** each panel is made at least 64 points taller than the bar (it reaches 32 or more past each end), so every panel joins the bar with the same curved corners and no panel lands in the in-between size where the corners would clash. A short screen falls back to the desktop rule.
- **Side** is per device, in a cookie like the theme, and applies on the computer too (one menu, one setting). The page's spare room for the tab moves with it.
- **Shade on the phone:** a light shade behind the open menu, so the tap that closes it can't also press a button underneath.
- **Late taps:** water, supplements, top-three ticks and text, check-ins and gratitude count toward their own day within 48 hours; a late move or carry of top-three items is dropped with a note (they plan the next day). The server checks the time against its own clock (five minutes' slack, no more than two days back); a tap stamped for a day the server hasn't reached yet (a fast phone clock) is retried. After a late tap the server scores that day again, replacing its summary rows. Gratitude words are kept even if the gratitude goal started later.
- **Offline at midnight:** only when the server can't be reached (after the review), the device starts the new day itself (empty logs, same goals, yesterday's unfinished items to carry over, streaks and week moved on as far as it can tell), and the server's day replaces it when the connection is back. The date at the top follows the day on screen.

## 2026-12-19: Architecture wording brought in line with the build

Seth: "Yes update the arch doc." Approved changes added to ARCHITECTURE.md for day summaries (written on the first visit after midnight), the secret key's uses (invites, account removal, day summaries, later scheduled jobs), and browser tests (Puppeteer layout and outbox checks for now). The fourth point, taps that arrive after their day, waits on his answer about counting them toward their own day.

## 2026-12-19: Sprint 1.5 choices

Seth: "Continue." (after 0.1.8), taken as his check of 1.4 and the go-ahead for 1.5.

- **Weak connection:** taps wait in an outbox in the browser's storage and are sent in order when the connection is back; tap IDs make repeats harmless. No service worker yet, so opening the app with no connection at all still needs one (backlog). Setup and Settings changes need a connection.
- **Browser tests:** Puppeteer with the system's Chrome instead of Playwright (no extra browser download); signed-in flows wait for a test Supabase project (backlog).
- **Icon:** the Ember tile with a bold E on the dark background, drawn by `scripts/make-icons.py`.
- **Taps from a day that has ended** aren't added, because past days don't change and their results are already written. Open question for Seth (the architecture says a tap is never lost). Until he decides: if the device passes midnight without reaching Ember, new taps are refused with a note rather than queued for the old day.

## 2026-12-19: Sprint 1.4 choices

Seth: "Continue." (after 0.1.7), taken as his check of 1.3 and the go-ahead for 1.4.

- **Days close on the first visit after midnight, not by a nightly job.** Summaries are worked out from the raw logs and the targets in force on each day, so writing them later gives the same result. It avoids the Vercel free-tier cron limits and another secret to set up. An open window still switches to the new day at midnight. The architecture says summaries are "written once at midnight"; updating that wording waits for Seth's approval (backlog).
- **Summaries are written with the secret key** (people can read but not write them), after `requireUser()`, with every query limited to that person.
- **Streak rules:** a streak is the run of met days up to yesterday, plus today once it's met; a day with nothing recorded counts as missed. Groups: water (goal met), supplements (all taken), gratitude (entries at least the goal), check-in (any), top 3 (every filled item done). Starting streaks: water, check-in, gratitude.
- **Gratitude** starts at 3 entries a day when first used; up to 10 a day.
- **"Move to tomorrow"** works from the next day: yesterday's unfinished items show under "From yesterday" with a button to move each one in. Yesterday itself isn't changed.
- **Removing an account** is admin only, can't remove the admin's own account, and needs the person's email typed to confirm.

## 2026-12-19: Sprint 1.3 logging choices

Seth: "Continue." (after 0.1.6), taken as his check of 1.2b and the go-ahead for 1.3.

- Supplements are habits of their own (one row each) with a time of day, so each keeps its own history and can be retired from a day on without touching past days.
- An undo marks the latest entry undone; a supplement "untake" marks that day's entries undone. Nothing is deleted, and logged values can't be edited (the database allows only the undo mark).
- Today's taps show at once and save in order; when all have saved the screen takes the saved day. Other devices' taps appear when the window comes back into focus (no live push yet; a backlog idea if it's needed).
- A water goal change applies from today. Changing it twice in a day keeps the last value for that day.
- Top three reorder and "move to tomorrow" moved to 1.4 with the day rollover.
- After the independent review: the database itself keeps history fixed for signed-in people (only today can be logged, undone or edited; targets only from today on; removals can't be backdated or reversed; the database sets who and when). Server code with the secret key, such as the future Claude tools, is not limited, so it must apply the same rules itself; a deliberate repair stays possible.

## 2026-12-18: Water motion

Seth: "It looks like a cartoon ocean. I want it to be imperfect, and not exactly the same every time. Like a glass of water was set on a table... There should be a handful of random animations, and one of them will play each time at random."

- Six motions, picked at random, each varied slightly every time; the glass's hop varies as well. No movement for people with reduced motion turned on.

## 2026-12-18: Panel sizes and bar motion after Seth's first look

Seth: "The popped out item does not connect well with the side bar... can we slow down the motion just slightly on the bar in and out?... the supplements container is not responsive. That should probably turn into an interior scroll within that container?"

- A panel is either at least 48 px shorter than the bar at each end or at least 32 px taller, never in between, so their curves never collide (my call on the numbers).
- The bar springs out with a softer bounce and glides in without one; moving between icons is unchanged, as Seth asked.
- Cards that can grow (plan, supplements) scroll inside themselves when the window is short.

## 2026-12-18: Sprint 1.2b review fixes and an accepted risk

The independent review (`docs/reviews/2026-12-18-sprint-1.2b-sign-in.md`) found one must-fix: the app decided "needs the authenticator step?" from the session cookie, which a visitor can edit. Fixed: it now asks Supabase's server with the session's token, and fails closed. Also fixed: the authenticator rule is now a CLAUDE.md rule with a database check (18); a second authenticator can't be added while one is on; the sign-in form can't get stuck; the unchecked user lookup is private.

Accepted risk (my call, for Seth to overrule): no app-side limit on guessing the 6-digit codes yet. Supabase's limits apply, the email code expiry is set to 10 minutes in Seth's setup steps, and the app is invite-only with a handful of accounts. A per-account attempt limit is in the backlog.

## 2026-12-18: Edge menu chosen and approved

Seth picked option C on the canvas and shaped it over three rounds: "much smaller and more subtle, just enough to know you can hover over it, and then it grows out of the edge into the bubble menu"; "I want the popped out components to feel like they're part of that menu, with rounded edges that flow as each layer comes out"; the icon bar keeps its size when the joined window is taller; "a slight halo effect on any of the areas that are popped out"; "The claude chat should be centered vertically with the icon bar"; "a little bit bubbly, with some bounce effect when they spring out and in. Go ahead and build it."

- The menu is desktop and tablet only; the phone keeps its bottom bar plus a top-right gear (my call, to keep iOS conventions).
- The panels always use the dark tokens because the menu surface is dark in every theme.
- Until Sprint 1.3, the rings and panels share the sample day with the Today cards.
- CLAUDE.md rule changed from "fits 1440 by 900" to "fills the window", at Seth's request ("so it always tries to fill the page").

## 2026-12-18: Sprint 1.2b added (navigation and sign-in)

Seth, after testing 0.1.1: "6 digit code I think is preferred. And maybe even another step forward would be adding authenticator app if that's easily achievable?" and asked for a visible settings gear, a side menu instead of the top header, Claude as a flyout, and Today filling whatever window size is available. "Proceed."

- New Sprint 1.2b between 1.2 and 1.3. Approved change to SPEC and ARCHITECTURE: sign-in uses a 6-digit email code (the link still works); an optional authenticator app can be turned on in Settings > Account.
- The authenticator is enforced in the database too (migration 0002): once someone turns it on, no data comes back until that step is passed.
- Lost authenticator: Seth removes the factor in Supabase (Authentication > Users). No self-service reset yet.
- Navigation layout waits on Seth's pick of option A, B or C on the design canvas.

## 2026-12-18 — Sprint 1.2 build decisions

- **Sample content is generic** ("A friend", "Family", "Plan the week"), never personal, and every unbuilt card carries a "Sample" tag.
- **Tablet layout:** between 640 and 1100 px wide, cards are paired by height in two columns (Top 3 with the streaks, the plan with the experiment stack, the fuel stack with Claude) instead of copying the desktop order, which left gaps.
- **Navigation:** desktop tabs are Today, Week, 2027, Notes; the phone bar is Today, Week, Claude, 2027; Settings opens from the Ember mark and name, as in the spec.
- **Layout preview page** at `/preview/today` for checking layouts without signing in. Development only; not found in production.

## 2026-12-18 — Sprint 1.1 build decisions

- **Next.js Cache Components is off.** Every page sits behind sign-in and reads the session, so prerendering gains nothing and adds complexity.
- **Invites use Ember's own `invites` table**, not Supabase's built-in invite email: Supabase email links last at most a day, and the spec says 7 days. Ember stores only a hash of each invite token and sends the invite through Resend.
- **Invite-only is enforced twice:** Supabase's "Allow new users to sign up" is off, and the database refuses any new account without an accepted invite (except the very first, admin, account).
- **Sign-in links use the token-hash form** (`/auth/callback?token_hash=…&type=email`, set in Supabase's Magic Link email template) so a link works even when opened in a different browser than the one that asked for it, which the Home Screen app needs.
- **Sign-out ends only the current device's session**, not every device.
- **The Supabase secret key is used server-side for invites** (sending, checking and accepting them), as well as for scheduled jobs. The architecture's Security section says scheduled jobs only; that sentence needs updating through the change process.
- **Removing an account** (spec, Accounts and invites) moves to Sprint 1.4.
- **First admin:** created by hand in Supabase, then marked admin with `supabase/make-admin.sql`.

## 2026-12-18 — How development runs

- Development is coordinated from the Claude chat, not by Seth driving Claude Code himself: "Typically you would build it here, and then ask a separate independent agent with no history to do the reviews." Seth watches progress from the chat. `KICKOFF.md` removed.

## 2026-12-18 — Milestone 0 closed

- **Name:** Ember, at ember.idlefalse.com, repo `ember`. Chosen over Tend, Daybook and Life.
- **Plan approved.** "Build plan is approved."
- **Apple Health** through a small personal iPhone app (Ember Health), added at the end as Milestone 6: "I think the small iphone app would be better. If I can do that on my personal developer account and it's minimal effort, let's go that route. We can add it to the end, but I'd like that included." Replaces the iOS Shortcut idea.
- **Spec approved**, with two changes:
  - **Invite-only accounts** for family and friends: "if I wanted to give a cousin or brother access to it, I'd like them to be able to sign up with their email and have access. Maybe that's limited to invite only scenario, so if someone stumbled upon the subdomain they couldn't sign up on their own." The app should be generic, not "Seth's Life Tracker".
  - **Configurable where reasonable:** supplements and reminder times in Settings, not code. "The ones that can be reasonably configurable in settings can be, for others that would require reworking code we will just leave those as hard coded."
- **Calendar feeds are general:** any number of subscribed feeds (Coparent Sidekick, school, US holidays), not Coparent-only.
- **Architecture approved.**
- **Claude memory** on, visible and editable in its own tab.
- **Milestone order** as written.
- **Day rollover** at midnight Mountain Time: "I'd stick with midnight mountain time so it's clear."
- **Where things are edited:** things that change day to day, week to week or month to month are edited on the main page; slow-changing targets like water in Settings. Changing a setting must never overwrite past history.
- **Calendar hub:** a new Google account, set up by Seth.
- **Claude:** in-app chat kept focused on the dashboard "within reason", with instructions and limited access to reduce drift. Also reachable from the Claude app through a connector.
- **Hosting:** a subdomain of idlefalse.com.
- **Nudges:** Claude Duet and iPhone push; no Telegram.
- **Design:** the Ember direction, with orange glow behind cards, varied colour, aligned columns, desktop fitting one screen, and an integrated Claude chat. Use it every day.
- **New repo**, separate from Ops Console.
