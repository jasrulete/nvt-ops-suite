# NVT Ops Suite

Five working concept apps that solve operational pain points for offshore
staffing / Employer-of-Record (EOR) teams — built as a capability pitch for
**Neta Virtual Team (NVT)** by Jeric Rulete.

> Concept demos only — not official NVT products. Not affiliated with or
> endorsed by Neta Virtual Team.

## The apps

| App | Folder | What it does |
|---|---|---|
| **GoldenHours** | [`timezone-sync/`](timezone-sync/) | Maps the shared "golden hours" between PH staff and AU/US clients, suggests DST-correct meeting slots, and flags async-first pairs. |
| **PayrollPH** | [`payroll-ph/`](payroll-ph/) | Turns a monthly PHP salary into a full statutory breakdown (SSS, PhilHealth, Pag-IBIG, TRAIN withholding, 13th month) and true employer cost in the client's currency. |
| **TalentMatch** | [`talent-match/`](talent-match/) | Parses a pasted job description and ranks the talent pool with transparent, weighted 0–100 scores — top 3 with gap analysis. |
| **PulseHub** | [`engagement-hub/`](engagement-hub/) | Remote-team engagement portal: weekly mood/eNPS pulses with burnout signals, kudos wall, celebrations, anonymous feedback. |
| **SecureDesk** | [`workstation-audit/`](workstation-audit/) | Workstation compliance dashboard fed by a read-only PowerShell audit script — 10-control baseline, fleet scoring, remediation checklists. |

`index.html` at the repo root is the suite landing page linking all five.

## Architecture (deliberately simple)

- **Plain HTML + CSS + vanilla JS.** No frameworks, no build step, no CDNs,
  no network calls. Every app runs offline, straight from the folder.
- **Demo data is seeded into `localStorage`** on first load; every app has a
  "Reset demo data" control.
- **Shared design system** — common tokens, light/dark themes, and chart rules
  across all five apps, with a per-app accent color.

This is what makes the suite **free to host forever** on any static host.

## Run locally

Option A — just double-click `index.html` (everything works from `file://`).

Option B — serve it (nicer URLs):

```
python -m http.server 8123
# then open http://localhost:8123
```

## Deploy for free (GitHub Pages)

1. Create a **public** repo on GitHub (e.g. `nvt-ops-suite`).
2. From this folder:
   ```
   git remote add origin https://github.com/<you>/nvt-ops-suite.git
   git push -u origin main
   ```
3. On GitHub: **Settings → Pages → Source: Deploy from a branch →
   Branch: `main` / `/ (root)` → Save.**
4. Your suite is live at `https://<you>.github.io/nvt-ops-suite/` in ~1 minute.

(Netlify and Vercel also deploy this repo as-is — no config needed — via
"Import project" on their free tiers, or drag-and-drop the folder onto
[Netlify Drop](https://app.netlify.com/drop).)

## Production roadmap

Each app's own README lists its concrete next steps. The common themes: a real
backend (PostgreSQL + a small API), authentication/roles, integrations
(Slack, Google Calendar, Xero/QuickBooks, HRIS), and an LLM layer where it
genuinely adds value (JD parsing, feedback summarization).

## Disclaimer

PayrollPH figures are estimates based on published 2025 statutory tables
(editable in-app). Always verify current SSS / PhilHealth / Pag-IBIG / BIR
tables before using any output for real payroll.
