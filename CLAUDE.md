# Ember

Ember is a private, invite-only habits and goals dashboard at ember.idlefalse.com, for Seth and a few invited family or friends. Each user's data is fully separate. It is not for sale and not on the App Store.

## Start of every session

1. Read this file, `docs/PLAN.md`, and the newest entries in `docs/PROGRESS.md` and `docs/DECISIONS.md`.
2. Tell Seth in three lines where the project stands: current milestone and sprint, what was done last, what is next.
3. Then wait for his go-ahead, or continue if he has already given it for this sprint.

## Approved documents

- `docs/ARCHITECTURE.md`: approved December 18, 2026. Locked.
- `docs/SPEC.md`: approved December 18, 2026. Locked.
- `docs/PLAN.md`: approved December 18, 2026. Milestone 0 is closed.
- `docs/design/`: the approved Ember design. `ember-desktop.dc.html` and `ember-phone.dc.html` are design-canvas files; read their markup and colour tokens as the visual reference (layout, three themes, orange glow, four-column grid). They are not app code. `edge-menu-*.dc.html` are the approved edge menu (Sprint 1.2b, approved December 18, 2026): resting tab, icon bar, a ring's panel, and Claude's panel. `phone-edge-menu-*.dc.html` are the approved phone version (option A, approved December 19, 2026).

Locked documents change only through the change process below. Where an "Approved changes" section exists, it overrides the text above it.

## How the work runs

- **Seth works with one Claude chat** (the coordinating chat). That chat builds each sprint itself in this repo, pushes to GitHub at the end of the sprint, updates the records, and reports to Seth there. Seth watches progress in that chat and tests on the hosted build.
- **Reviews are independent.** At each milestone gate, and for risky pieces inside a sprint, the coordinating chat starts a separate agent with no history of the build. It gets only the repo and these records, and writes its report to `docs/reviews/`.
- **Seth does account work himself:** creating services, DNS, secrets, and applying database migrations. He gets numbered steps for each.

## How we work

- **Seth decides** scope, design direction, how it should feel, and anything that changes the approved documents.
- **Work in sprints.** A sprint leaves the hosted build working and testable. Stop at the end of every sprint and wait for "continue". Never roll into the next sprint on your own.
- **Milestones end with a gate:** full tests, an independent review (by a fresh session that has not seen the build work, saved to `docs/reviews/`), the Claude test set once it exists, days of real use, and Seth's approval.
- **Ask only when it matters.** If a question blocks you or changes the plan, stop and ask. Otherwise decide, write it in `docs/DECISIONS.md`, and keep going.
- **Show status.** Say when work starts, and say clearly when it is finished and waiting on Seth.
- Seth may loosen this ("run the next three sprints"). That applies only to what he named.

## Always stop and ask before

- Starting the next sprint or milestone
- Changing the approved architecture, spec or milestone order
- Deleting data, breaking existing data, or rewriting git history
- Creating accounts, spending money, or adding a paid service
- Removing or replacing a feature Seth has used and approved

## Do not stop for

- Naming, file layout, small implementation choices
- Bugs found and fixable inside the sprint
- Anything these records already answer

## Changes

Sort feedback from use into fix now, next milestone, or backlog (`docs/BACKLOG.md`) before acting. A change to a locked document needs Seth's approval, a dated entry in `docs/DECISIONS.md`, and a dated "Approved change" note in that document.

## Records

| File | Holds | Updated |
| --- | --- | --- |
| `CLAUDE.md` | These rules, the stack, how to build, test and deploy | When a rule changes |
| `docs/ARCHITECTURE.md`, `docs/SPEC.md` | Approved design | Only through the change process |
| `docs/PLAN.md` | Milestones, sprints, acceptance criteria, status | Every sprint |
| `docs/PROGRESS.md` | Sprint log, newest first: date, version, what was built, tests, deviations, next | Every sprint |
| `docs/DECISIONS.md` | Dated decisions, in Seth's words where he made the call | When a decision is made |
| `docs/BACKLOG.md` | Ideas, feedback, known issues not yet scheduled | When something is parked or picked up |
| `docs/TESTING.md` | How to run each kind of test; the use checklist | When tests are added |
| `docs/AGENT.md` | The in-app Claude's instructions, allowed tools, test set | Through the change process |
| `docs/reviews/` | One independent review per milestone | Every milestone |
| `CHANGELOG.md` | What changed in each version, in plain words | Every push |

Update the records in the same commit as the work. A sprint whose records are not updated is not finished. Never let the plan and the build disagree.

## Stack

Next.js (App Router), TypeScript, Tailwind · Supabase (Postgres, row-level security, emailed-link sign-in, invite only) · Vercel (free tier, production at ember.idlefalse.com) · Resend from ember@idlefalse.com · Vercel cron · Anthropic API, server side only · remote MCP server at `/mcp` in the same app · Web Push from the Home Screen app · later, "Ember Health", a SwiftUI iPhone app for Apple Health (Milestone 6).

## Rules that matter in this codebase

- **Every table has a user ID** and row-level security limiting each user to their own rows. Test it.
- **Every table with personal data also gets the authenticator rule:** a restrictive policy `using ((select public.mfa_satisfied())) with check (...)` for all commands (see `0002_mfa.sql`). A database check fails if one is missing.
- **Code that uses the Supabase service key on someone's behalf must call `requireUser()` (or `requireAdmin()`) first**, which includes the authenticator step.
- **History is never rewritten.** Targets and settings are stored with the date they take effect. Day results are judged against the target in force that day.
- **Days are calendar days in America/Denver**, ending at midnight. Store timestamps in UTC; use time-zone rules, never fixed offsets.
- **Edits expand in place** inside their card. No pop-up forms, no jumping to another page, except Settings. Follow iOS conventions adapted to the browser.
- **Three themes:** Light, Dark (blue-black) and Classic Dark (default), as colour tokens.
- **Desktop Today fills the window without scrolling** (four columns from 1100 px wide; checked at 1440 by 780, a MacBook with the dock showing, up to 1920 by 1080). Below about 680 px tall it scrolls.
- **Navigation is the edge menu** (tab, icon bar, panels as one surface), on the right by default or the left (a per-device setting). On the phone it holds the rings, Claude and Settings, opens on a tap, and every panel reaches past both ends of the bar; the phone also keeps its bottom tab bar.
- **Late writes** (approved December 19 and 20, 2026): a tap that arrives after its day ended counts toward that day within 48 hours, and a forgotten entry can be filled in from Week for the last 14 days (marked added late). Both are written by the server with the secret key after `requireUser()`, limited to that person, and followed by re-scoring that day. No other path writes to a closed day.
- **Nothing personal is hard-coded:** no names, supplements, targets or reminder times in code. No screen names Seth unless he is the signed-in user.
- **Sample data** shown before a feature is real is clearly labelled as sample.
- **Claude reaches data only through the tools** listed in `docs/ARCHITECTURE.md`. Every call is logged to `claude_actions`.
- **Secrets** stay in Vercel's environment settings. The Supabase service key never reaches the browser.

## Commands

`npm run dev` · `npm test` · `npm run typecheck` · `npm run lint` · `npm run build` · `bash supabase/tests/run.sh` (database rules). Next.js 16 has breaking changes from older versions: read `node_modules/next/dist/docs/` before using an API you are unsure of (see `AGENTS.md`). Route protection lives in `src/proxy.ts` (the old `middleware.ts` name is retired).

## Versioning

Versions read `0.<milestone>.<push>`: 0.1.3 is the third push after Milestone 1 began. Show the version in Settings > About. Every push to main updates the hosted build and adds a `CHANGELOG.md` entry. Push at the end of a sprint, not after every commit; commit often.

## Database changes

Write migrations as SQL files in `supabase/migrations/`. Seth applies them himself in Supabase's SQL editor. Give him the file name and what it does, and wait for him to confirm before relying on it.

## Working with Seth

- Plain, common words in the UI and in reports.
- When he needs to do something, give numbered steps in exact order, with what to click and what he should see.
- If a fix has failed twice, or a sprint is growing well past its plan, stop and say so.
