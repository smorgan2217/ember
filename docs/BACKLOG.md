# Backlog

## Needed from other projects

- **Coparent Sidekick: private calendar feed link** per parent, resettable if it leaks. Built in the Coparent Sidekick repo before Ember's Milestone 2.

## Fixes needed in approved documents

From the Milestone 3 gate review, waiting on Seth (each needs his approval, a DECISIONS entry and an "Approved change" note):
- **ARCHITECTURE / CLAUDE.md, late writes:** filling in one of the last 14 days from Week writes a closed day with the secret key and re-scores it; late taps now cover more kinds than the approved list (habits, meals, workout ratings, reach-outs); a meals entry arriving late can move the meals habit's start back to that day.
- **SPEC, weekly review placement:** in Week's side column, and on Today in place of Claude's note (Sunday 6 pm through Monday), not at the top.
- **SPEC, Connection card:** lists everyone, due first (Seth's pick A), not only those due.
- **ARCHITECTURE, data:** `people` split into people and a log of reach-outs.
- **SPEC, goals:** up to 12 per period (SPEC says three to five week goals).

## Scheduled later


- **Week, overlap note on the event:** Today shows "Overlaps …" on your event; Week shows it only right after a drag. Add it to Week's event panel (gate review N1).
- **Refresh floor:** pull to refresh can be repeated without a pause; add a floor of about 10 seconds (gate review N2).
- **Streaks for your own habits:** let "Streaks on Today" pick one of your own habits or meals (Sprint 3.2 kept the five fixed groups).
- **Habits, from the 3.2 review notes:** a limit of 0 ("no soda") for "at most" habits; a number field beside − and + for big targets; a past meal day with nothing out but a meal not logged shows amber like one meal out (could get its own lighter look); a "clear this meal" tap retried after a newer choice on another device can clear that newer choice (rare).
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

## From the Sprint 3.3 review (2026-12-20)

- The 12-goals-per-period cap is checked before adding, so two very quick adds could pass it; not enforced in the database.
- A goals load error other than "not yet set up" stops Today and Week loading (same as other tables).
- The past-day panel opens at the top of Week's grid card rather than beside the tapped dot. Ask Seth if it should open next to the dot.
- In the goal editor, ticking a yes/no goal done drops unsaved changes to its name or why.

## From the Sprint 3.4 review (2026-12-20)

- Workout sessions don't feed day summaries, streaks, This week or the Week grid, nor SPEC's "workouts a week" target. Decide where they should show.
- A rating that arrives late can bring back one that was cleared later on another device ("Clear today" leaves no dated trace). The same holds for meals.
- Two ideas added at the very same moment can pass the limit of 15 (no lock on the count).
- In the day 7 review with Keep's fields open, Supplements below shrinks to its heading on a 1280 by 720 window until the review is done.

## From the Sprint 3.5 review (2026-12-20)

- On the 2027 map, a day over an "at most" limit shows as partly done rather than missed.
- A draft typed late on Saturday can't be saved once the week's review closes at midnight; it stays on the device.
- The life areas setting isn't checked by the database (the app falls back to the defaults on anything odd).
- A reach-out that arrives late for someone removed after midnight is still saved for that day.
- The 2027 preview's sample reviews have no Sample tag (preview only).

## From the Milestone 3 gate review (2026-12-20)

- Notes and the gratitude archive are in SPEC but in no milestone: Seth to place them.
- Workout sessions don't count in day results, streaks, the Week grid or the 2027 map; SPEC's "workouts a week" target isn't built: Seth to say now or Milestone 4.
- Database check 18 wouldn't catch a new table that forgot to turn on row rules (all 20 have them).
- Changing the meal-prep day is two writes, not one step.
- On sample data, the Sample tag on the streaks card covers the third number.

