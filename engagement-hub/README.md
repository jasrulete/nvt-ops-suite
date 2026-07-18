# PulseHub — remote employee engagement micro-portal

Part of the **NVT Ops Suite** concept demos. Concept demo for Neta Virtual Team — not an
official NVT product. Built by Jeric Rulete.

## The problem it solves

Maintaining culture and catching burnout is hard for fully remote, outsourced teams spread
across time zones. A team lead in Sydney rarely sees the 2 AM face of a QA analyst in Manila.
PulseHub gives NVT team leads a lightweight portal — weekly pulse checks, peer recognition,
celebrations, and anonymous feedback — no heavyweight HR suite, no per-seat license, no IT
project.

## Features

### Pulse
- **Weekly check-in**: 1–5 mood picker (keyboard-accessible emoji radios), the eNPS question
  ("How likely are you to recommend NVT as a place to work?", 0–10), and an optional comment.
  A "Demo: acting as" selector simulates login; one response per member per ISO week
  (resubmitting updates it).
- **Team mood trend**: hand-rolled SVG line chart of the weekly average over the last 12 weeks,
  with crosshair + tooltip (week, average, response count) and a direct label on the last point.
- **Stat tiles**: current average mood, eNPS (promoters − detractors over the trailing 4 weeks),
  and this week's response rate.
- **Burnout signals**: members whose mood dropped ≥1.0 over the last 3 weeks, or who rated ≤2
  this week, are listed with a "check in with them" prompt.

### Kudos
- Give kudos with a category (🤝 Teamwork, 🚀 Above & Beyond, 💙 Client Love, 🧠 Great Idea)
  and a message; each kudos is worth 10 points to the recipient.
- Reverse-chronological kudos wall with relative timestamps.
- Top-5 monthly leaderboard as an SVG horizontal bar chart with hover tooltips.

### Celebrations
- Auto-generated from the roster — no manual entry. "Coming up" lists birthdays 🎂 and work
  anniversaries 🎉 (with computed years of service) in the next 30 days; "Recent" covers the
  past 14 days.
- One-click **Copy shout-out** produces a ready-to-paste Slack message.

### Feedback
- Anonymous suggestion box — stored with **no member attribution** (the demo stores it locally
  in your browser and never records who typed it).
- Team-lead inbox with a status per item: New / Acknowledged / Actioned.

Extras: light/dark theme (shared `nvt.theme` key across the suite), a tiny "team happiness"
sparkline in the header, hash-based tab routing (refresh keeps your tab), and a
"Reset demo data" button in the footer.

## How it works

Single-page vanilla HTML/CSS/ES6 app with zero dependencies and zero network calls — it runs
straight from `file://`. All state lives in `localStorage` under the `nvt.pulsehub.*` prefix.
On first load (or after a reset) the app seeds a 10-person Philippine-based demo roster plus
12 weeks of believable pulse history, ~13 kudos, and 4 feedback items; all dates are computed
relative to "today" at seed time, so charts and celebrations always look current. Charts are
hand-rolled inline SVG colored entirely through CSS custom properties, so they adapt to both
themes. Rendering is a simple one-pass-per-state-change affair with small pure functions for
the domain math (ISO-week bucketing, eNPS, burnout detection, next-occurrence dates).

## How to run

Open `index.html` in any modern browser. That's it — no build step, no server. (Any static
host works too.)

## Production roadmap

A real deployment would add:

- **Real auth & roles** (member vs team lead vs client) instead of the "acting as" selector.
- **Server-side storage** with per-team scoping, so trends survive browser changes.
- **True anonymity guarantees** for feedback: submissions stripped of IP and identity at the
  edge, no request logs linking a note to a person, randomized batch publishing, and a minimum
  response threshold before anything is shown.
- **Slack/Teams integration**: check-in nudges, kudos cross-posting, automatic celebration
  shout-outs in the team channel.
- **Alerting**: burnout signals pushed to the team lead privately, not just shown on a page.
- **Exports & reporting**: monthly eNPS/mood reports per client account.
- Configurable pulse cadence, question banks, and reward-point redemption.

## Disclaimer

Concept demo for Neta Virtual Team — not an official NVT product. All names and data are
fictional and generated locally. Built by Jeric Rulete.
