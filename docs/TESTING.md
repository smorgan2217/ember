# Testing

Filled in during Sprint 1.1. Planned kinds, from `docs/ARCHITECTURE.md`:

| Kind | Tool | Covers | When |
| --- | --- | --- | --- |
| Unit | Vitest | Day boundaries across daylight saving, streaks with missed days, targets changing mid-month, calendar merging | Every commit |
| Database | SQL tests against a local Supabase | Row rules refuse another user's reads and writes | Every commit |
| Browser | Playwright | Sign-in, invites, logging and undo, theme switch, one-screen fit at 1440 by 900, phone layout at 390 wide | Every push |
| Claude test set | Script over `docs/AGENT.md` | Scope, tone, correct tool use | Each milestone gate and each change to the instructions |
| Use checklist | Seth, by hand | Real use on iPhone and desktop | Every sprint |

## Use checklist

Written per sprint from its acceptance criteria.
