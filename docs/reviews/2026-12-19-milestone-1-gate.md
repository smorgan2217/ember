# Independent review: Milestone 1 gate (December 19, 2026)

Reviewer: a fresh session with no history of the build. Scope: Milestone 1 as a whole (Sprints 1.1 to 1.5), plus the uncommitted Sprint 1.5 work (manifest and icons, safe-area padding, the offline outbox, `0005_offline.sql`, database check 40, `scripts/check-layout.mjs`).

## Summary

**Recommendation: ready for Seth's days of use once the two must-fix items are done. Both are small. Fix the outbox should-fix items (3 to 8) in a follow-up push during the use period, before Seth approves the gate.** The use period is what tests the outbox, so it should run on the fixed version for at least a few of those days.

Milestone 1 does what the plan promises. Seth can sign in on phone and desktop with the emailed code or link, and with the optional authenticator. He can invite and remove people. He can log water, supplements, top three, check-ins and gratitude, with streaks and a "This week" card, in the Ember design with three themes and the edge menu. The database is the strongest part. Every personal table has its own-rows rules, the authenticator rule and history guards, and 40 checks cover them. Service-key use always comes after `requireUser()` or `requireAdmin()`.

The Sprint 1.5 outbox is a sound design. Taps keep their order, each tap has its own ID, the swap checks the expected text, and stale days are refused on the server. Each kind of tap is safe to send twice, as checked below. The weak points are on the client:

- The retry counter mixes offline tries with server refusals.
- A tap the server can't handle blocks the queue for good.
- Two tabs overwrite each other's saved taps.
- After a reload, waiting taps don't show on screen.
- A tap that is let go stays on screen.

None of these loses data in the common case (one phone, airplane mode, back online). Each one is reachable in real use.

**Results here:**

- `npm test`: 31 passed.
- `next typegen && tsc --noEmit`: clean.
- `npm run lint`: clean.
- Database tests (as `pgtest`): all 40 passed.
- `npm run build` with dummy values: clean.
- `npm run test:layout` (Chrome, `EMBER_PREVIEW=1`): all passed in three themes at 1440x780, 1440x900, 1280x720 and 1920x1080 (fits), and at 1024x768 and 390x844 (no sideways scroll). The edge menu and Water panel open.
- `/manifest.webmanifest`, `/icons/*` and `/apple-icon.png` return 200 when signed out. `/` redirects to sign-in. The page has `viewport-fit=cover`, a theme colour, the Apple title and the status-bar meta.

I also ran ad-hoc SQL on a copy of the migrations. A signed-in person can set `undo_client_id` with an undo. Gratitude rows take a `client_id`. `client_id` can't be changed after insert. A swap with stale expected text does nothing.

## Findings

### Must fix before the gate

**1. Apply 0005 before pushing 0.1.9. Today the steps don't say so.**
`docs/PROGRESS.md` (Sprint 1.5, "Seth's setup") and `docs/TESTING.md` ("Before checking: apply 0005").
*What goes wrong:* Vercel deploys on push. If 0.1.9 goes live before 0005 is applied:
- every water "+" and every new gratitude entry fails, because the `client_id` column is missing;
- every reorder fails, because `swap_top3` has no `expected` argument;
- every undo of water fails, because of `undo_client_id`.

Each failure comes back as `retry: true`. The tap is tried 8 times, then dropped with "That didn't save". Meanwhile it blocks every tap behind it, and the screen says the taps are "saved on this device".
*Fix:* say "apply 0005 **before** the push" in Seth's numbered steps. 0005 is safe with the 0.1.8 code: the columns are new and nullable, and `expected` defaults to null, so 0.1.8's two-argument call still resolves. Optionally, treat a "column/function does not exist" error as a non-retry error with a clear message.

**2. A tap from a day that has ended is dropped. The locked architecture says "a tap is never lost", and DECISIONS doesn't record the change.**
`src/app/(app)/day-actions.ts:359-363`; `docs/ARCHITECTURE.md:134`; `docs/DECISIONS.md` (Sprint 1.5 entry).
*What goes wrong:* this is the right call given the history guards and closed-day summaries. But it changes approved behaviour, and only PROGRESS mentions it. It is also wider than "made at 11:58 pm, sent at 12:05 am":
- Taps carry `shownDay`, the day on screen.
- If the app is open, offline, over midnight, the midnight switch can't reach the server. The screen keeps showing yesterday's numbers.
- Every tap after midnight is stamped with yesterday and is dropped later, even though the server is already on today.

*Fix:* get Seth's call and record it in DECISIONS in his words. Add a dated "Approved change" note under Notifications ("Weak signal") in ARCHITECTURE. Consider two client-side changes:
- When `msUntilNextDay()` shows that midnight has passed on the device, stop accepting taps against the old day (or show a "new day, reconnect" note) instead of quietly queueing taps that will be dropped.
- Drop stale taps locally on load, rather than spending a full server round trip on each one.

### Should fix

**3. The retry counter counts offline attempts, so a long-offline tap can be dropped on the first server hiccup.**
`src/components/today/day-state.tsx:103-110`.
*What goes wrong:* `tap.tries` goes up on every attempt, including "no connection" (`r === null`). The limit is only checked when the server answered. After about 3 minutes offline (the 20 s timer plus focus events), `tries` is already 8 or more. On reconnecting, the first `retry: true` answer from the server (any thrown database error) drops the tap at once. The sprint's acceptance criterion is "a log made with a weak connection is not lost", so this matters.
*Fix:* count only server refusals (`r && r.retry`) toward `MAX_TRIES`, or reset `tries` when a send gets a response.

**4. A tap the server can't handle blocks the outbox forever.**
`day-state.tsx:103` and `day-actions.ts:364-435`.
*What goes wrong:* `sendTap` returns `undefined` for an unknown `kind` (the switch has no default). Any throw outside `withDay`'s try is also treated as "no connection" (`!r`). Neither path has a limit. Stored taps outlive deploys. When a later milestone renames or removes a tap kind, or changes a tap's shape, an old stored tap will:
- block every later tap;
- keep "N taps saved on this device" showing;
- stop focus refreshes, because `refresh` returns while the outbox isn't empty.

*Fix:* on the server, check `kind` and the field types and return `{ ok: false, error }` without `retry` for anything unknown or malformed. On the client, cap all attempts, including `!r`, at a generous number or age (for example 24 hours), and drop stale-day taps without a request.

**5. Two tabs overwrite each other's saved taps.**
`day-state.tsx:78-89, 143-158`.
*What goes wrong:* each tab keeps its own in-memory outbox and writes the whole list to the same `ember-outbox:<user>` key. Tab A saves `[a1]`. Tab B saves `[b1]` and overwrites it. When A's outbox empties, A calls `removeItem` and wipes B's waiting taps from storage. If a tab is closed while offline, its taps can be gone. A tab opened while another has waiting taps also loads and sends them, so both tabs send the same taps. That is mostly harmless thanks to the IDs, except for gratitude (see 10). This affects the desktop; on the iPhone, the Home Screen app and Safari have separate storage.
*Fix:* read, merge by `id` and write on every change. Listen to the `storage` event. Let one tab send at a time (`navigator.locks.request("ember-outbox", …)`, which Safari 15.4+ supports).

**6. After a reload, waiting taps don't show on screen, which invites a second tap.**
`day-state.tsx:143-158`.
*What goes wrong:* on load, the screen shows the server's day. Stored taps are queued but not applied to the display. On a weak connection the page can load and the sends still fail. Water then shows fewer glasses than Seth tapped. If he taps again, both count once the outbox sends.
*Fix:* keep a pure "apply tap to day" function, the same one each `tap()` call uses for its optimistic change, and apply the stored taps to `initial` on load. This also makes item 11 testable.

**7. A tap that is let go stays on screen as if saved.**
`day-state.tsx:105-110, 124-127`.
*What goes wrong:* on the `MAX_TRIES` drop path, `r.day` (the server's real day) is not stored in `latest`. If no later tap in that flush succeeds, `accept(latest)` doesn't run. The dropped change stays on screen until the next focus refresh, beside an error that doesn't say which tap failed.
*Fix:* set `latest = r.day` on the drop path too. Consider naming what failed ("A glass of water didn't save").

**8. The outbox stays in the browser after sign-out.**
`src/lib/day-data/taps.ts:21`; sign-out is a plain form post (`src/app/(app)/settings/page.tsx:62`, `src/app/auth/sign-out/route.ts`).
*What goes wrong:* waiting taps can hold gratitude text, check-in notes and top-three text. They stay in `localStorage` in plain text after sign-out and after the account is removed. Anyone using that browser later can read them in the developer tools. The per-user key stops mixing taps between people, but it doesn't make them private. The spec promises that each account's data is separate.
*Fix:* on sign-out, warn if taps are waiting ("2 taps haven't been sent yet. Sign out anyway?"), then clear the key. Optionally, expire stored taps after a day, since they can't be sent after their day anyway.

**9. The outbox and `sendTap` have no automated tests.**
Sprint 1.5 added 0 unit tests (31 before and after) and one database check (40). Check 40 covers only a duplicate water insert. What's missing:
- ordering;
- what is retried and what is dropped;
- stale days;
- replaying each kind;
- reloading with stored taps;
- the water-undo replay (`undo_client_id`), which I checked by hand;
- the gratitude `client_id`.

TESTING.md does record that signed-in flows aren't automated, and BACKLOG has the test-project item.
*Fix:* move the queue logic (retry or drop, merging, applying a tap to a day) into a pure module beside `taps.ts` with Vitest tests. Add database checks for an undo replay (same `undo_client_id` on two entries refused) and for a gratitude row with a `client_id`.

**10. Locked documents now differ from the build in four places. Get Seth's approval at this gate.**
- ARCHITECTURE "Data model": summaries are written on the first visit after midnight, not "at midnight" (BACKLOG).
- ARCHITECTURE "Security": the secret key is also used for invites and for writing day summaries in `closePastDays` (`src/lib/day-data/load.ts:67`). The BACKLOG entry names only invites.
- ARCHITECTURE "Testing": the browser tests were Playwright, covering sign-in, logging, undo and theme switch on every push. They are now a Puppeteer layout check only (DECISIONS 2026-12-19, BACKLOG).
- Item 2 above.

*Fix:* list these for Seth in the gate report. Once he approves, add dated "Approved change" notes to ARCHITECTURE and update the BACKLOG wording on the secret key.

### Notes

**11. A gratitude repeat can double up in one case.**
`day-actions.ts:414-433`. `gratAdd` gets a `client_id` only on insert. When it reuses an existing blank row, the update doesn't set one. Repeats are then caught by matching the text. That works one send at a time, but two tabs sending at once (item 5) could add the entry twice. A side effect of matching the text: the same words can't be added twice in one day. Fine, but undocumented.

**12. "Move from yesterday" is dropped on a passing error, not retried.**
`day-actions.ts:404-412`. The `carry` case calls `carryToToday`, which runs its own `withDay`. That inner call catches the error and returns `retry: true`, but the outer call turns it into a plain error string. The outbox then lets the tap go instead of retrying it. *Fix:* call the inner `saveItemRaw` directly, or pass `retry` through.

**13. The client and server clean text differently.**
`day-state.tsx:262-271` (`setTop` only trims) against `day-actions.ts:98` (the server collapses spaces and cuts to 120 characters). Top-three text with double spaces, or over 120 characters, is stored differently from what the screen shows. If the item is moved before the server's version arrives (for example offline), the swap's `expected` doesn't match and the move quietly comes undone. *Fix:* share one `cleanText` function.

**14. The fallback tap ID is not a UUID.**
`day-state.tsx:53`. `${Date.now()}-${Math.random()}` would be refused by the `uuid` column, so every such tap would retry and then be dropped. `crypto.randomUUID` exists on HTTPS in every supported browser, so this is theoretical. Still, use a UUID-shaped fallback or none.

**15. Each tap is a heavy request.**
Every `sendTap` runs `requireUser` (an Auth server call plus the factor check) and a full `loadDay` (several queries, with paged summaries). Replaying 20 offline taps on a weak connection means 20 full reloads of the day. That's fine for now. A batched `sendTaps(taps[])` that loads the day once would suit weak signal better.

**16. On iPad the Home Screen app can run under the status bar.**
`src/components/app-shell/app-shell.tsx:35`. With the `black-translucent` status bar, the top safe area is applied only below the `sm` width (`sm:pt-5` replaces it). An iPad added to the Home Screen would draw Today under the status bar. *Fix:* `sm:pt-[max(20px,env(safe-area-inset-top))]`. Also, iOS ignores the manifest's `orientation: "portrait"`, so landscape on the phone needs the left and right safe areas, or accept it as is.

**17. Some spec details differ from the build.**
- The spec says each supplement shows "with streak". Only the overall "all supplements" streak exists. DECISIONS records the streak groups but not that per-supplement streaks were left out.
- Gratitude was "up to three" in the spec; it is now a set number of 1 to 10 (recorded).

*Fix:* add the per-supplement streak to BACKLOG, or record it as a decision.

**18. The layout check has small gaps.**
`scripts/check-layout.mjs:37-38`. It prints "ok" for a size even after a "FAIL" line for that size. The "fill" check only checks that nothing overflows, not that the window is filled; a blank strip at the bottom would pass.

**19. The preview pages are safe.**
In production they return 404 unless `EMBER_PREVIEW=1` is set. They show sample data and save nothing (no `userId`, so the outbox is off and `sample` is true). Don't set `EMBER_PREVIEW` in Vercel.

**20. The public manifest is fine.**
It carries only the app name, colours and icons. The proxy's exact-match allowlist (`/manifest.webmanifest`) stays narrow, and its `.png` exclusion already covers the icons. Consider adding the manifest path to `paths.test.ts`.

**21. Things checked and found fine:**
- Sign-in by code and by link: the same answer for unknown addresses, `shouldCreateUser: false`, `safeNext` against open redirects, `needsSecondFactor` checked by Supabase's server.
- Invites: only a hash stored, claimed once by a conditional update, invite-only enforced in the database.
- Account removal: admin only, not your own account, typed email checked on the server, everything removed with it (check 39).
- Row rules plus the authenticator rule on every personal table, with a database check.
- History guards: only today, targets from today on, no backdated or reversed removals, no deletes.
- `swap_top3`: `security invoker`, `search_path ''`, only `authenticated` can run it.
- Secrets: the server-only admin client, nothing secret in the browser bundle.
- `noindex` and a blocking `robots.txt`.
- Nothing personal in the code: sample data is generic and labelled.
- Edits expand in place.
- The three themes are colour tokens.
