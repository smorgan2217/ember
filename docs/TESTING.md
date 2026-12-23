# Testing

## How to run

- **Unit tests:** `npm test`
- **Type check:** `npm run typecheck`
- **Lint:** `npm run lint`
- **Database rules:** `bash supabase/tests/run.sh` (needs a local Postgres 15+; runs every migration on a throwaway database, then checks the row rules and the invite-only guard)
- **Layout preview:** `npm run dev`, then open `/preview/today` (add `?theme=light` or `?theme=dark`). Development only.
- **Build:** `npm run build` (needs the variables in `.env.example`; dummy values are fine for a build check)
- **Calendar feeds (unit):** `src/lib/calendar/*.test.ts` read sample feeds (all-day, several days, weekly with a skipped date, an evening event in UTC, cancelled and untitled events) and check the fetch guard refuses private addresses. Run them under other server time zones too: `TZ=UTC npx vitest run src/lib/calendar`.
- **Life calendar (unit):** `src/lib/google/map.test.ts` checks Google events onto Mountain Time days (timed, all-day, cancelled), what's typed into Google's format, Mountain Time in winter and summer, clashes, and that the sealed Google token can't be read without its key. Database checks 49 to 53 cover the connection table and the Life replace step.
- **Layout (browser):** build and start with `EMBER_PREVIEW=1` on port 3123, then `CHROME_PATH=/path/to/chrome npm run test:layout`. Checks Today fills the window with no scrolling at 1440 by 780, 1440 by 900, 1280 by 720 and 1920 by 1080, no sideways scrolling at any size including the phone, in all three themes, and that the edge menu and its Water panel open. On the phone, on both sides: the tab opens the bar on a tap, all five panels open and reach past both ends of the bar while staying on screen, and tapping outside closes the menu without tapping the card underneath.
- **Week (browser):** part of `test:layout`. Both layouts fit the window at 1440 by 780 and 1920 by 1080, nothing scrolls sideways on the phone, and dragging an event in the preview moves it a day and an hour. Preview: `/preview/week` (add `?layout=lanes`).
- **Outbox (browser):** with the same server running, `CHROME_PATH=/path/to/chrome npm run test:outbox`. Blocks saving, taps water, and checks the count is right and stays right, undo, the waiting note, and the count after a reload.
- **Not automated yet:** signed-in flows (sign-in, logging, undo, offline taps) need a test Supabase project; they are covered by the use checklist until one exists (backlog).

## Kinds of test

Planned kinds, from `docs/ARCHITECTURE.md`:

| Kind | Tool | Covers | When |
| --- | --- | --- | --- |
| Unit | Vitest | Day boundaries across daylight saving, streaks with missed days, targets changing mid-month, calendar merging | Every commit |
| Database | SQL tests against a local Postgres with a Supabase stub (`supabase/tests/`) | Row rules refuse another user's reads and writes | Every commit |
| Browser | Puppeteer with the system's Chrome (`npm run test:layout`) | Window fit at desktop sizes, no sideways scrolling, phone layout, the edge menu. Signed-in flows wait for a test Supabase project | Every push |
| Claude test set | Script over `docs/AGENT.md` | Scope, tone, correct tool use | Each milestone gate and each change to the instructions |
| Use checklist | Seth, by hand | Real use on iPhone and desktop | Every sprint |

## Use checklist

### Sprint 1.5

Before checking: apply `supabase/migrations/0005_offline.sql`.

- [ ] On the iPhone in Safari: open ember.idlefalse.com, tap Share, then "Add to Home Screen", then Add. The Ember icon (orange tile with an E) is on the Home Screen
- [ ] Open it from the icon: full screen with no Safari bars; the top of Today clears the clock and the notch; the tab bar sits above the home bar
- [ ] Sign in inside the Home Screen app with the 6-digit code (the email link would open Safari instead)
- [ ] Turn on Airplane Mode, tap + on water twice and tick a supplement: the numbers change and a note says the taps are saved on this device
- [ ] Turn Airplane Mode off and come back to Ember: the note goes away; on the laptop, the same water count and supplement show
- [ ] Close the app while offline with a tap waiting, reopen it once you're back online: the tap still arrives
- [ ] Use Ember for several days on the phone and laptop; note anything odd for the gate


### Sprint 1.4

Before checking: apply `supabase/migrations/0004_reflection.sql`.

- [ ] Check-in: pick a mood; a note box opens; type a few words and press Return. Reload: both are kept. The card names the part of the day (morning, afternoon, evening)
- [ ] Grateful for: type and press Return, twice. Tap one to change it; clear one and press Return to remove it
- [ ] Settings > Habits: change gratitude entries a day; Today's "x of y" follows. Pick three streaks; Today shows those three
- [ ] Top 3: drag an item to another row (or click it, then Option + arrow keys). Leave one unticked overnight: tomorrow it shows under "From yesterday"; tap it to move it in
- [ ] Leave Ember open past midnight: the date changes on its own, and This week marks yesterday
- [ ] After a few days, streak counts and This week match what you logged, including a missed day
- [ ] Settings > Invites (with a test account you invited): Remove account asks for their email, then removes it; they can no longer sign in


### Sprint 1.3

Before checking: apply `supabase/migrations/0003_logging.sql`.

- [ ] Today's Water card says "Track glasses of water each day": Set a goal, pick a number, Save. The card shows 0 of that number
- [ ] Tap + a few times and − once: the count follows; reload the page and it is the same
- [ ] Supplements: Add, type a name, pick a time of day, Add again for a second, Done. Tap one to take it, tap again to untake it
- [ ] Top 3: tap "Add a priority…", type, press Return. Tick it; tap the text to change it in place
- [ ] Open Ember on the phone (or another browser): the same water, supplements and priorities show. Log one there, come back to the laptop window: it appears
- [ ] The day ring and the edge menu's Water and Habits rings match what you logged
- [ ] Settings > Habits: change the water goal; Today shows the new goal. "Goal history" lists the old one with its date
- [ ] Settings > Habits: rename, move up or down, change the time of, and remove a supplement; Today follows
- [ ] Turn off Wi-Fi and tap +: a short message says it didn't save; turn it back on and it works again


### Sprint 1.2b

Before checking: apply `supabase/migrations/0002_mfa.sql` and update the Magic Link email (steps in PROGRESS, 0.1.3).

- [ ] Sign in on the laptop: type your email, then the 6-digit code from the email (opened on your phone). You land on Today on the laptop
- [ ] A wrong code says it didn't work; "Use a different email or send a new code" starts again
- [ ] Today has no header. On the MacBook with the dock showing, every card shows with no scrolling, and a bigger window or monitor fills with no blank space at the bottom
- [ ] The thin orange tab on the right edge springs out into the icon bar when you hover it; names slide out as you hover each icon; moving away tucks it back
- [ ] Clicking Water, Move or Habits springs out its panel beside that ring; "+ Glass" there also moves the Water card and ring
- [ ] Clicking Claude (or Reply on the Claude card) opens the chat, centred on the bar; the bar keeps its size
- [ ] The gear opens Settings: the theme switches at once; "All settings" opens the full page
- [ ] Every panel (Water, Move, Habits, Claude, Settings) joins the bar with smooth curves, no bumps; the bar opens and closes smoothly
- [ ] Shrink the window's height: Supplements, Today's plan, Grateful for, Connection and This week scroll inside themselves rather than spilling out
- [ ] Tap + or − on water a few times: the glass hops and the water sloshes and settles like a real glass, a little differently each time; at 8 of 8 it only hops
- [ ] Escape or clicking elsewhere closes it; on a phone the bottom tab bar and the top-right gear are there instead
- [ ] Settings > Account > Authenticator app: turn it on with Apple Passwords (or another app), confirm a code. Sign out and in: after the email code it asks for the app's code
- [ ] Turn the authenticator off again, or leave it on (your call)


### Sprint 1.2

- [ ] On the Mac at full screen (1440 by 900 or larger), Today shows every card with no scrolling
- [ ] On the phone, Today is one column in this order: date, Claude, Top 3, Next up, water, supplements, workout, fuel, check-in, gratitude, connection, streaks; the tab bar sits at the bottom
- [ ] Every card that isn't built yet says "Sample"
- [ ] Settings > Appearance switches between Classic Dark, Dark and Light at once; reload keeps the choice; the other device keeps its own
- [ ] Settings opens from your name at the top left; Today brings you back
- [ ] Nothing looks cut off or squashed on the phone or a narrow browser window

### Sprint 1.1

- [ ] ember.idlefalse.com opens the sign-in page; any other page sends you there when signed out
- [ ] Your email gets a sign-in link; the link signs you in, on the phone too
- [ ] An address with no account gets the same "Check your email" reply, and no email
- [ ] Settings shows your email, first name (edit it in place), and version 0.1.1
- [ ] Invites: send one to a second address you own; the email arrives from ember@idlefalse.com
- [ ] The invite link asks for a first name, then emails a sign-in link; the second account sees no Invites section
- [ ] Opening the same invite link again says it was already used
- [ ] Sign out on one device leaves the other signed in

### Week (Sprint 2.3)

- [ ] Open Week from the edge menu on the laptop: seven days, your calendars and Life events, kids' days shaded, habit dots under each day
- [ ] Switch to day lanes and back; reload: your pick is kept
- [ ] Drag one of your events to another day and time; open Google Calendar: it moved there too
- [ ] Try to drag a calendar-feed event: it doesn't move; tapping it shows its details
- [ ] Click an empty time: the add form opens with that time filled in
- [ ] On the phone: tap a day in the strip to move the three days; press and hold an event, then drag it; switch to the list
- [ ] Open the Home Screen app in Airplane Mode: the last Today shows. Sign out and back in: works as normal
- [ ] Settings > Calendars > your co-parenting calendar: with "Counts as kids' days" on, type the words that mark your time in "Only events whose name includes". Week shades only those days, and Today's greeting names them

### Calendar feeds (Sprint 2.1)

- [ ] Settings > Calendars > Add: paste a feed link (Coparent, school). Within a minute its events show on Today and Week
- [ ] Reload: they're still there. Pull down on Today (or tap Refresh): an event added at the source shows up
- [ ] Tap a feed event: it shows its details with a lock; it can't be changed or dragged
- [ ] Break a feed's link (Change, paste a bad link): after three failed reads its row shows a warning with Try again

### Life calendar (Sprint 2.2)

- [ ] Settings > Calendars > Connect Google: sign in with the Ember Google account; the row says connected and a "Life" calendar appears in Google
- [ ] On Today, tap + and add an event: it shows in Google Calendar under Life
- [ ] Add an event in Google under Life, then pull down on Today: it shows in Ember
- [ ] Rename an event that runs over several days: its dates stay the same in Google
- [ ] Add an event that overlaps a feed event: a note says so, and stays on the event
- [ ] Disconnect: your Life events leave Ember; the Life calendar stays in Google
- [ ] Open Week two months back and six months ahead: events show. Try to add an event 13 months out: Ember says it keeps calendars to a year ahead

### Your habits and meals (Sprint 3.2)

- [ ] Settings > Habits > Your habits > Add a habit: try an idea (Read), change the number, pick days and time; it shows in Today's plan under Habits (phone: a Habits card)
- [ ] Tap + and − on a counted habit, and tick a yes/no one; reload: it's kept. Change the number in Settings: today uses the new one, Week's earlier days keep theirs
- [ ] Add a weekday-only habit: it's not on Today on the other days
- [ ] Fuel: tap Home, Out or Skipped for each meal; tap the same again to clear it. The day's bar turns green (no meals out, all three logged), amber (one out) or orange (two or more)
- [ ] Settings: set "Meals out, at most" a week; Fuel's header shows "x of y out"
- [ ] Settings: set a meal-prep day; on that day Fuel shows "Mark done"
- [ ] Airplane mode: log a meal and a habit; turn it off: both save

### Goals and filling in a past day (Sprint 3.3)

- [ ] Week > Week goals > Add a goal: type "Drink 8 glasses 5 days"; Ember picks Water; save. The bar shows this week's days met
- [ ] Tap a goal: it opens in place; change the number or the why; Save. Remove asks once more ("Remove this goal")
- [ ] Add a yes/no goal; tick it done
- [ ] Today: Water's card (and your own habits) show a goal strip. Settings > Habits > "Show a habit's goal inside its card" off: they go away
- [ ] 2027 tab: add a 2027 goal; it shows there, not on Week
- [ ] Go back a week on Week: last week's goals show, read only
- [ ] Week's habit grid: tap a past dot (within 14 days): the day opens in place; add a glass of water or a meal; Save. The dot's colour and This week follow. Older dots can't be tapped

### Workout experiments (Sprint 3.4)

- [ ] Today's Workout card, nothing running: + Add an idea (name, why, plan); Add to ideas. Then Start one: the card shows Day 1 of 7
- [ ] Log session: pick 1 to 10, add a note, Save. The day's bar rises; reload: it's kept. Log again: the rating changes. Clear today removes it
- [ ] Airplane mode: rate a session; turn it off: it saves
- [ ] Change plan: change the why; Save. Stop early asks for what you learned and finishes it as dropped
- [ ] At the review, "What I learned" is needed before keep, tweak or drop
- [ ] Edge menu > Move: tap a number to rate today
- [ ] Day 7 (wait a week, or ask me to move a test experiment's start back): the card turns into the review. Keep: a new habit appears on the chosen days. Tweak: a new run starts today with the change. Drop: it's kept with the lesson
- [ ] 2027 tab: the idea bank (tap an idea to change, remove or start it) and finished experiments with their bars and lessons

### Reach-outs, weekly review, 2027 (Sprint 3.5)

- [ ] Connection card: + Add a person (name, how, how often). They show as due. Tap Done: it turns green and the header count goes up; tap again to take it back
- [ ] Tap a name: change how often; Snooze a week (they show "snoozed to …"); Remove asks once more
- [ ] Airplane mode: tap Done; turn it off: it saves
- [ ] Sunday after 6 pm (or Monday): the weekly review shows on Today (top right) and Week. Type, reload: the text is still there. Save; reload: it's saved. Change it until Saturday
- [ ] Settings > Life areas: rename, reorder, add or remove; the next review uses them
- [ ] 2027 tab: pick a habit to see its days; records show best runs; saved reviews open on tap; the running experiment shows under Now

### Workouts count (Sprint 3.7)

- [ ] Settings > Habits > Workouts: Set a target, then change it with − and +
- [ ] With no experiment running, the Workout card shows "0 of 3 workouts this week" and Log a workout. Tap it: the count goes up; tap again to take it back
- [ ] With an experiment running, rating today's session counts as today's workout (the count beside the title goes up)
- [ ] This week and the Week grid show a Workout row with dots on workout days only
- [ ] Week > add a goal "Work out 3 times": Ember picks Workout

### Claude's chat (Sprint 4.2)

- [ ] Open Claude from the edge menu (phone and computer): the chat opens, with quick replies and this month's spend
- [ ] Send "I had 2 glasses of water": the count goes up by 2 once, and a receipt with Undo shows. Tap Undo: the count goes back, and the receipt says undone
- [ ] Ask Claude to suggest a new workout idea: a card shows, and nothing changes until you tap Accept (the idea shows under Workout ideas) or Dismiss
- [ ] Ask Claude to move a school (feed) event: it says it can't
- [ ] Today's Claude card shows the latest reply, and its button opens the panel
- [ ] Settings > Claude shows the spend this month against the cap

