# Decisions

Newest first. Seth's calls are recorded close to how he said them.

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
