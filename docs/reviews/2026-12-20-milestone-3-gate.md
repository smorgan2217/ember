# Independent review: Milestone 3 gate (Experiments and goals)

December 20, 2026. A fresh session with no part in the build did this review. It covers the repo at version 0.3.6 (commit `1518d59`), with migrations 0009 to 0012 applied by Seth.

## Checks run

- `npx vitest run`: 112 of 112 tests pass (14 files).
- `npx tsc --noEmit`: clean.
- `npm run -s lint`: clean.
- `supabase/tests/run.sh` (as `pgtest`, Postgres 16): all 86 database checks pass.
- Ran all migrations on a separate throwaway database and listed, for every public table:
  - row-level security;
  - its own-rows policies;
  - the restrictive authenticator rule, in both `using` and `with check`;
  - table and column grants for `anon` and `authenticated`;
  - which functions are security definer, and who can run them.
- Built a production copy (`EMBER_PREVIEW=1`) and ran `npm run test:layout`: every check passes. That covers Today at 1440×780, 1440×900, 1280×720 and 1920×1080 in all three themes, the phone, the edge menu on both sides, and Week.
- Ran a throwaway Puppeteer probe on the preview Today, using the weekly review, the day 7 review and calendar states, at 1440×780, 1280×720 and 1100×700. It measured which cards cut off or scroll their contents, and I took screenshots.
- Read every `createAdminClient()` call and compared each one with the approved list.

## Summary

**Verdict: ready after the listed fixes.** The fixes are mostly approvals and records, with two small code changes.

The build does what Milestone 3 promises:
- your own habits, meals and meal prep;
- week, month and 2027 goals with their "why";
- workout experiments with the day 7 review;
- reach-outs;
- the weekly review;
- life areas;
- the 2027 screen.

The database side is solid:
- All 20 tables have row-level security.
- All 19 personal tables have their own-rows rules and the restrictive authenticator rule on reads and writes.
- Every Milestone 3 table starts with `revoke all` and then grants only narrow columns.
- No signed-in client can delete anything.
- Past days are closed to the signed-in client by database guards that use `app_today()` (America/Denver).

The must-fixes from the four sprint reviews are in the code, and the database checks cover them.

What stands between this and approval:
- **One use of the secret key, and one widening of another, that Seth has not approved** (Must fix 1). "Filling in a past day" writes closed days up to 14 days back with the secret key. The records call this the same as late taps, but the late-taps approval is for offline taps that arrive within 48 hours. That approval says it is "the only case where a closed day's records change", and CLAUDE.md repeats it.
- **SPEC differences recorded only in DECISIONS** (Must fix 2). These need Seth's yes and dated "Approved change" notes.
- **The Move ring shows a made-up "3/4" to every real user** (Must fix 3).
- Stale records and a few smaller points.

## Must fix

**M1. Filling in a past day is a new use of the secret key, not covered by an approval.**
- Where:
  - `src/app/(app)/day-actions.ts:864` (`addLateEntry`) and `:846` (`getPastDay`);
  - `docs/DECISIONS.md:33`;
  - `docs/ARCHITECTURE.md:166` and `:186`;
  - `CLAUDE.md:85`.
- **What's wrong.** ARCHITECTURE approves the secret key in seven places. One of them is "writing a late tap and re-scoring its day", and the late-taps note (`:186`) defines a late tap as an offline tap that arrives within 48 hours. It says: "This is the only case where a closed day's records change." CLAUDE.md says: "No other path writes to a closed day."
- `addLateEntry` is a different path:
  - Seth taps a dot on Week and writes water, supplements, his own habits, meal prep and meals into any of the last 14 days (`LATE_ENTRY_DAYS = 14`, `src/lib/day-data/types.ts:15`).
  - It then re-scores that day with the secret key.
  - `getPastDay` re-scores a closed day **just from opening it**, even when nothing was written.
- SPEC asks for the feature ("Tapping a past day's dot opens that day's log in place so a forgotten entry can be added"). So the feature itself is approved. How it is built (the secret key on closed days up to two weeks back, and re-scoring on view) is not.
- The 3.3 review raised this. The rebuild moved the write from the database guard to the secret key, then recorded "no approved document changes". I don't agree with that conclusion.
- **Code quality.** The code is careful:
  - `requireUser()` runs first, so the authenticator step applies.
  - Every query is filtered by `user_id`.
  - The habit must have been tracked on that day.
  - Entries made on the day can't be taken back.
  - Only entries marked as added late can be undone.
- So this needs Seth's decision, not rework.
- **Scenario.** The approved documents tell Seth (and the next reviewer) that a closed day only changes through an offline tap within 48 hours. In fact any day in the last two weeks can change from Week. Also, if a later version changes how a day is scored (as 0.3.2 did for "at most" limits), simply opening an old day on Week rewrites its stored result under the new rule. A streak can then change without Seth adding anything.
- **Fix:**
  1. Ask Seth to approve, as built, an eighth use: "filling in a past day from Week, up to 14 days back, marked added late, then re-scoring that day".
  2. If he approves, add a dated Approved change in ARCHITECTURE Security and Data model, a DECISIONS entry in his words, and update CLAUDE.md's late-taps rule.
  3. Separately, make `getPastDay` re-score only when the day has no summary yet, or when it has an added-late entry newer than its summary. Viewing a day should never rewrite it.
- **The late-tap kinds also grew without a note.** Late-tap kinds now include your own habits, meals, workout ratings and reach-outs (`src/lib/day-data/taps.ts:47`). The approval lists "water, supplements, top-three ticks and text, check-ins and gratitude".
- **One late write changes a habit row.** A late first meal can move the meals habit's `active_from` back (`src/lib/day-data/late.ts:204`). It is a small case, but it is a secret-key write that changes a habit row.
- Include both points in the same question to Seth. They fit the spirit of his "Go with your recommendation on late taps", but the approved wording lists the kinds.

**M2. SPEC and ARCHITECTURE differ from the build, recorded only in DECISIONS.**
- Where: `docs/DECISIONS.md:9`, `docs/SPEC.md:48`, `:117–119`, `docs/ARCHITECTURE.md:58`.
- CLAUDE.md says a change to a locked document needs Seth's approval, a DECISIONS entry **and** a dated "Approved change" note in that document. These have the first two, or only a DECISIONS entry:
  1. **Weekly review placement.** SPEC: "a card appears at the top of Week and Today". Built: in Week's side column, and on Today in place of Claude's note from Sunday 6 pm through Monday. Seth hasn't been asked.
  2. **Connection card lists everyone, due first.** SPEC: "A person appears when their gap passes their chosen frequency." Seth picked option A ("Connection card: A."), which is his approval in effect, but SPEC has no note.
  3. **`people` is split into `people` and `reach_outs`.** ARCHITECTURE's `people` row says "last contact … edited in place". The split is better for history. It still needs a note.
  4. **Filling in a past day is limited to the last 14 days.** SPEC sets no limit. This is reasonable; record it.
- **Scenario.** At the Milestone 4 gate, a reviewer reading SPEC flags the review card as wrong, or a later sprint "fixes" it back to the top of Week.
- **Fix:** one short question to Seth covering items 1, 3 and 4 (item 2 needs only the note). Then add dated Approved change notes to SPEC and ARCHITECTURE, and list them under BACKLOG "Fixes needed in approved documents" until they're done.

**M3. The Move ring shows a fixed "3/4" to every real user.**
- Where: `src/components/edge-menu/edge-menu.tsx:352`, `ring("move", "Move", 3 / 4, "3/4", …)`.
- This number dates from Milestone 1, when Move was a sample. Since Sprint 3.4 the Move panel behind it is real, but the ring on the icon bar still shows three quarters full, "3/4", with no Sample label, for everyone. That breaks the rule that sample data is clearly labelled.
- **Scenario:** Seth has no experiment running, or one session in a week. The menu still tells him "Move 3/4" every day.
- **Fix:** drive the ring from the running experiment: sessions logged so far out of the run's days to date, or the share of the 7 days. With nothing running, show "–", as Water and Habits do when unset.

## Should fix

**S1. Records out of step with the build.**
- `docs/PLAN.md:92`: Milestone 3 still says "In progress (Sprint 3.1 done; 3.2 next)". The 3.6 row (`:155`) says "Proposed". Mark the milestone as in its gate, and 3.6 as "Started December 20".
- `docs/BACKLOG.md:13`: "Week: fill in a habit for an earlier day … planned for Milestone 3" was built in 0.3.4. Remove it.
- `docs/BACKLOG.md:7`: "Fixes needed in approved documents" is empty, but M1 and M2 belong there.
- `src/components/edge-menu/edge-menu.tsx:347`: Notes is labelled "Milestone 3". See S2.
- `docs/PROGRESS.md` has an uncommitted edit (0012 applied). Commit it with the gate records.

**S2. Notes and the gratitude archive aren't planned anywhere.**
- SPEC lists a Notes screen ("Free-form notes and the gratitude archive"). The Gratitude card says "Past entries go to the archive in Notes".
- No milestone in PLAN holds it, yet the edge menu promises it for Milestone 3, which is now closing.
- **Scenario:** Seth hovers Notes and reads "Milestone 3" after approving Milestone 3.
- **Fix:** ask Seth where Notes goes (Milestone 4 sits next to Claude's Memory tab), put it in PLAN, and change the label.

**S3. Workouts don't count anywhere outside the experiment.**
- BACKLOG (from the 3.4 review) already notes this. Sessions don't feed day summaries, streaks, This week, the Week grid or the 2027 map.
- SPEC's starting habit "Workout · Yes/no with enjoyment 1–10 · [workouts a week] · Settings", and Settings > Targets "workouts per week", aren't built.
- **Scenario:** Seth works out four times in a week inside an experiment. Week's grid and his streaks show nothing for it, and a goal "work out 3 times a week" can't be tied to anything but a yes/no.
- Milestone 3's headline ("Run workout experiments") is met, so this is not a blocker. But it is the main daily habit the milestone is about.
- **Fix:** ask Seth whether this is a fix now or the first item in Milestone 4, and record the answer.

**S4. On a 1280 by 720 window, Supplements and Gratitude shrink to almost nothing on busy days.**
- My probe measured the visible part of each card's list: Supplements 7 px tall and the Gratitude list 0 px on the day 7 review. Supplements stays at 92 px when only the weekly review is showing.
- At 1100 by 700 both lists are about 24 to 32 px, with any of the states open.
- The page itself never scrolls, so the layout check passes, but those cards can't be used without the edge menu. BACKLOG already notes the day 7 case.
- 1440 by 780 is fine.
- **Fix:** give Supplements and Gratitude a minimum height (two rows), and let Today's plan or the This week card give up the space first.

**S5. A filled-in entry can be doubled by a retry.**
- Where: `src/app/(app)/day-actions.ts:864` onward.
- `addLateEntry` inserts water and count-habit entries without a client ID. If the reply is lost after the insert has saved (weak signal), Seth sees "That didn't save" and taps again, and the day gets two.
- On-time taps avoid this through the outbox's `client_id`.
- **Fix:** send an ID with each fill-in and use the same unique-index check.

## Notes

1. **Database check 18** (`supabase/tests/rls.test.sql:153`) only looks at tables that already have row-level security on. A new table that forgot `enable row level security` would pass it. All 20 tables have it today. Add "and every public table has row-level security on" to the same check.
2. **Meal-prep day change is two writes** (retire, then add), as noted in 3.2. If the second write fails, meal prep is off until set again.
3. **"Three to five" week goals** in SPEC; the build allows up to 12 a period. That's harmless; mention it in the M2 note.
4. **The streaks card's Sample tag** sits on top of the third number at 1280 and 1440 wide (preview screenshot). This is cosmetic, and only affects sample data.
5. **The weekly review on Today** is decided by the server's hour when the page loads. A Today left open across 6 pm on Sunday shows it only after a refresh or a return to the app, which re-fetches the page. That's fine; it is noted for the use checklist.
6. **Items checked and found sound:**
   - **Experiments:** the start, keep, tweak and drop guards, and the one-step `tweak_experiment` (security invoker; signed-in users only).
   - **Goals:** goal dates checked against their period; `goal_changes` written by a security-definer trigger that nobody can call directly.
   - **Reach-outs:** limited to your own, not-removed people.
   - **Reviews:** a review window from its Sunday to the Saturday after.
   - **Undo:** an undo can't be taken back, on every log table.
   - **Late paths:** all limited by `user_id`.
   - **Days:** `denverHour()` and `dayKey()` use the time-zone rules, and no fixed offsets were found.
7. **BACKLOG items reviewed.** None is serious enough to hold approval beyond S3 and S4 above. The items are:
   - an "at most" day showing as part-done on the 2027 map;
   - a stranded Saturday-night draft;
   - the late-clear edge cases;
   - the idea-bank race.

## What Seth needs to decide

1. Approve filling in a past day (14 days, secret key, re-score), plus the wider list of late-tap kinds (M1).
2. Approve the weekly review placement, the people / reach-outs split, and the 14-day limit (M2).
3. Where Notes goes (S2), and whether workouts should count in the week and streaks now or in Milestone 4 (S3).

## Outcome (coordinating chat, 2026-12-20)

- Must fix 1: code part fixed (`getPastDay` re-scores only when an added-late entry is newer than the day's last scoring; `rescoreDay` stamps `written_at`). The approval is put to Seth.
- Must fix 2: put to Seth; listed under BACKLOG "Fixes needed in approved documents" until he answers.
- Must fix 3: fixed (the Move ring comes from the running experiment).
- Should fix 1: PLAN, BACKLOG and the edge menu's Notes label updated. 2 and 3: put to Seth. 4: Supplements and Gratitude keep at least 112 px when they fill a column. 5: fixed (filled-in entries carry a client ID; a repeat is saved once).
- Notes: in BACKLOG.
