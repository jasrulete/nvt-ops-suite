# GoldenHours — Time-zone overlap planner

Part of the **NVT Ops Suite** concept demos. GoldenHours maps the shared "golden
hours" of a distributed team and suggests meeting slots that respect everyone's
working day.

## The problem it solves for NVT

NVT connects Australian and US clients with Philippine-based staff. Scheduling
across Manila, Sydney and New York causes constant friction: someone always ends
up in a 6 a.m. or 10 p.m. call, day boundaries flip (Monday in Manila is still
Sunday in New York), and DST shifts silently break recurring meetings twice a
year. GoldenHours makes the overlap visible and does the conversion math
automatically, so account managers can pick humane meeting times in seconds.

## Features

- **Team roster** — add/edit/remove members with name, role, IANA time zone
  (15 curated zones), staff/client badge, and local working hours. Windows may
  cross midnight (e.g. 22:00–06:00 for night-shift PH staff aligned to US clients).
- **24-hour overlap grid** — one row per member, rendered for today in a
  selectable reference zone (default Manila). Bands are positioned using each
  zone's real UTC offset for today (DST-correct), midnight-crossing windows render
  as two segments, and hour columns where everyone (or ≥70% of the team) is
  working get a golden wash. A live "now" line and per-member local clocks update
  every minute. Hovering a band shows the member's exact local and reference-zone
  window.
- **Meeting slot suggester** — pick a duration (30/45/60/90 min), required
  attendees, and an "avoid before 07:00 / after 20:00 local" preference. It scans
  the next 5 weekdays in 30-minute steps and ranks slots by attendance first,
  then by how few people sit outside 09:00–18:00 comfort hours. Every slot lists
  the local time for each attendee with +1d/−1d badges where calendar dates
  differ, and a **Copy invite text** button produces a plain-text summary with
  all local times.
- **Async handoff strip** — daily live overlap for every staff → client pair;
  pairs with under 2 hours of shared time are flagged **async-first** (warning
  dot + label, never color alone).
- Light/dark theme (shared `nvt.theme` key across the suite), fully responsive,
  and the grid scrolls horizontally inside its card on small screens.

## How it works

Single-page vanilla HTML/CSS/ES6 with zero dependencies and zero network calls —
it runs from `file://` or any static host. All time-zone math funnels through one
helper, `offsetMinutes(tz, date)`, which derives a zone's UTC offset for a given
instant from `Intl.DateTimeFormat(...).formatToParts` (the browser's own IANA
database), so offsets are DST-correct per date and never hardcoded. Working
windows are converted between zones as minutes-of-day, per-minute availability
masks drive the overlap grid, golden-hour detection and handoff math, and the
slot suggester evaluates candidate instants with per-date offsets. State (roster
+ reference zone) persists in `localStorage` under `nvt.goldenhours.*`, seeded
with a believable 7-person demo team on first load; every edit re-renders the
whole page from state.

## How to run

Open `index.html` in any modern browser — that's it. No build step, no server,
works offline. Use **Reset demo data** in the footer to restore the seed roster.

## Production roadmap

A real backend version would add: shared team rosters with auth and per-client
workspaces; calendar integration (Google/Microsoft) to overlay real busy times
and send actual invites; per-member holiday and leave calendars (PH/AU/US public
holidays); recurring-meeting DST drift alerts; fairness tracking so early/late
calls rotate between regions; and Slack/Teams notifications for suggested
golden-hour changes when clocks shift.

---

*Concept demo for Neta Virtual Team — not an official NVT product. Built by
Jeric Rulete.*
