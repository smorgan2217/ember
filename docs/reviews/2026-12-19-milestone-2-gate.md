# Independent review: Milestone 2 gate (Calendar)

December 19, 2026. This review was done by a fresh session with no part in the build. It covers the repo at version 0.2.12.

Checks run:
- 71 of 71 unit tests pass.
- `tsc --noEmit` and `eslint src` are clean.
- All 54 database checks pass.

## Summary

**Verdict: ready after the listed fixes.** The build does what Milestone 2 promises:
- Feeds are locked in the database and on screen.
- Life events are written to Google first, then read back on open or on pull to refresh.
- Today's plan, Next up, Week (grid and lanes, and the phone's 3-day and list views), dragging, day-long events along the top, and kids' days by matched words all work as approved.
- The must-fixes from 2.1 to 2.3 are in place.
- Both new secret-key uses hold up line by line.

Three things remain:
- **Seth's decision on the secret key.** The architecture approves five uses; the build has seven.
- **Records out of step** with the build.
- **Week events silently disappear** outside the kept window.

## Must fix

**M1. The secret key's two new uses aren't approved.**
- Where: `docs/ARCHITECTURE.md:183` and `:189`, and the BACKLOG entry under "Fixes needed in approved documents".
- `calendar/sync.ts` (feed events) and `google/life.ts` (the Google connection and Life copy) use the secret key. DECISIONS records that Seth hasn't answered yet.
- The code is sound (table below), so this needs an approval, not a code change.
- **Fix:** ask Seth.
  - If he approves: add a dated Approved change in ARCHITECTURE Security and a DECISIONS entry in his words, and clear the BACKLOG line.
  - If he declines: move these writes into `security definer` database functions limited to `auth.uid()`. That is rework and needs a plan.

## Should fix

**S1. Week drops events outside the kept window without saying so.**
- What allows it:
  - `week/page.tsx:15` opens any week up to five years either side.
  - `calendar-actions.ts:180` (add) and `:223` (drag) accept days up to 365 days ahead.
- What the syncs keep: only 7 days back to 90 ahead (`calendar/types.ts:38-39`, `sync.ts:61`, `life.ts:106-120`).
- Scenario: an event added four months out saves to Google, then disappears from Ember on the next open. Weeks outside the window show an empty calendar with no note. Flagged by the 2.2 review; unrecorded.
- **Fix:** limit adding and dragging to the window, and show one line in place on weeks outside it ("Ember keeps calendars from a week ago to three months ahead"). Or widen the window. Record the choice either way.

**S2. PLAN status is stale.**
- `docs/PLAN.md:91` still says "In progress (Sprint 2.1)".
- `:134` says the gate is "Not started", but DECISIONS says it began.
- **Fix:** mark the milestone "In its gate (2.4)" and the 2.4 row "Started December 19".

**S3. TESTING is missing the 2.1 and 2.2 use checklists.**
- `docs/TESTING.md` has no checklist for feeds or the Life calendar.
- `:12` still refers to checks "49 to 52"; there are now 54.
- **Fix:** add two checklists.
  - Feeds (2.1): a feed's events appear within a minute; pull to refresh; locked events; the warning after three failures, with Try again.
  - Life calendar (2.2): connect Google; add in Ember and see it in Google; add in Google, pull, and see it in Ember; rename an event that spans several days; the overlap note; disconnect.

**S4. Two records are in the wrong place.**
- `docs/DECISIONS.md:194-208`: two December 19 entries sit below the December 18 ones, which breaks "newest first".
- `docs/ARCHITECTURE.md:223`: the "Life calendar read in full" change sits after the risks table, outside "Approved changes" (line 164).
- **Fix:** move both into place.

**S5. Today's kids' note ignores a kids' calendar set to "Week only".**
- Where: Today loads with `place = "today"` (`calendar-actions.ts:39`, `(app)/page.tsx:12`), and `sync.ts:136` drops "Week only" feeds before `KidsNote` (`agenda.tsx:244`) runs.
- SPEC says the date card names the kids' days from the co-parenting feed. A reasonable choice, keeping custody blocks off Today's plan, also removes that note.
- The 2.3 review noted this; it is unrecorded.
- **Fix:** work out kids' days from every active feed, and filter only the listed events. Or record the behaviour as intended.

## Notes

- **N1. Week shows the clash note only after a drag.** Today shows it on the event (`agenda.tsx:344`), but Week's event panel doesn't. Add it there, or record Today as the place for it.
- **N2. A forced refresh has no floor.** Each pull or Refresh re-reads every feed and Google. The claims (`sync.ts:27-36`, `life.ts:96-102`) stop overlapping runs, not rapid repeats. Risk is low; a floor of about 10 seconds would close it.
- **N3. A personal name in a comment.** `supabase/migrations/0008_kids_match.sql:5` uses "with Seth" as its example. Use "with Dad", which is what the UI shows.
- **N4. Invite acceptance and `requireUser()`.** ARCHITECTURE says every secret-key use follows `requireUser()`, but accepting an invite (`invite/[token]/*`) can't, because the person has no account yet. It checks the hashed one-time token instead, which is correct. Say so in the M1 note.
- **N5. Already recorded for later:** past-day habit fill-in, week goals and review (Milestone 3); Claude and clashes (Milestone 4); colour tokens (backlog).

## Secret key uses

| Where | Use | Approved? | Holds up? |
| --- | --- | --- | --- |
| `settings/actions.ts:27`, `:84` | Send and cancel invites | Yes | Yes, after `requireAdmin()` |
| `settings/actions.ts:176` | Remove an account | Yes | Yes: admin only, can't remove own account, email typed to confirm |
| `settings/page.tsx:50` | List invites | Yes | Yes, only for an admin, after `requireUser()` |
| `invite/[token]/page.tsx:8`, `actions.ts:20` | Show and accept an invite | Yes | Yes: hashed token, claimed once (see N4) |
| `day-data/load.ts:75` | Day summaries | Yes | Yes: callers run `requireUser()`, every query by `user_id` |
| `day-data/late.ts:49`, `:154` | Late taps and re-scoring | Yes | Yes: same as above |
| `calendar/sync.ts:25`, `:88`, `:101` | Write feed events, claim the feed, record failures, clear a removed feed | **Awaiting Seth** | Yes |
| `google/life.ts:20`, `:52`, `:58`, `:63`, `:91`, `:134`, `:171`, `:186` | Google connection, token, Life copy | **Awaiting Seth** | Yes |

**`sync.ts`**
- Every caller runs `requireUser()` first, including the authenticator step: `calendar-actions.ts:22`, `:33`, and `:56` to `:137`.
- Every query filters on `user_id` (lines 31, 42, 61, 67, 77, 89, 101).
- A feed ID sent from the browser is checked under row rules before it reaches the server query, and that query filters by `user_id` again. Another person's ID finds nothing.
- Row owners are set by the server.
- Links are fetched only from the person's own rows, through the fetch guard.
- Only `loadEvents` sends anything back to the browser, and it reads through the person's own session.

**`life.ts`**
- Every caller runs `requireUser()` first: `calendar-actions.ts:176`, `:215`, `:241`, `:256`, and both Google routes. The callback also matches the state cookie's user to the signed-in person.
- Every query is filtered or keyed on `user_id`.
- `replace_life_events` runs only as the server's own database role (check 51). It locks the connection and keeps nothing after a disconnect (check 53).
- Event UIDs come from the person's own rows, read under row rules (`calendar-actions.ts:191-197`), never from the browser. Google calls use only their own token and calendar.
- The refresh token is read only at lines 20 and 64. It is never returned or logged, and signed-in people can't read its column (check 49b).
- Errors shown in Settings use fixed wording.
