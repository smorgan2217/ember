# Testing

## How to run

- **Unit tests:** `npm test`
- **Type check:** `npm run typecheck`
- **Lint:** `npm run lint`
- **Database rules:** `bash supabase/tests/run.sh` (needs a local Postgres 15+; runs every migration on a throwaway database, then checks the row rules and the invite-only guard)
- **Layout preview:** `npm run dev`, then open `/preview/today` (add `?theme=light` or `?theme=dark`). Development only.
- **Build:** `npm run build` (needs the variables in `.env.example`; dummy values are fine for a build check)

## Kinds of test

Planned kinds, from `docs/ARCHITECTURE.md`:

| Kind | Tool | Covers | When |
| --- | --- | --- | --- |
| Unit | Vitest | Day boundaries across daylight saving, streaks with missed days, targets changing mid-month, calendar merging | Every commit |
| Database | SQL tests against a local Postgres with a Supabase stub (`supabase/tests/`) | Row rules refuse another user's reads and writes | Every commit |
| Browser | Playwright | Sign-in, invites, logging and undo, theme switch, one-screen fit at 1440 by 900, phone layout at 390 wide | Every push |
| Claude test set | Script over `docs/AGENT.md` | Scope, tone, correct tool use | Each milestone gate and each change to the instructions |
| Use checklist | Seth, by hand | Real use on iPhone and desktop | Every sprint |

## Use checklist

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
