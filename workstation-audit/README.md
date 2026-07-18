# SecureDesk — Remote Workstation Compliance Dashboard

Part of the **NVT Ops Suite** concept demos. SecureDesk gives an offshore staffing
firm a lightweight, client-ready security picture of its remote Philippine
workstations — with **no agents installed and no telemetry**.

## The problem it solves

NVT's enterprise clients in finance and healthcare worry about data privacy on
remote PH workstations: is the disk encrypted, is the antivirus current, does the
screen lock, has a USB stick ever been plugged in? Traditional endpoint-management
agents are heavy, invasive and hard to sell to staff working on their own machines.

SecureDesk takes the opposite approach: staff run a **read-only PowerShell audit
script** on their machine, the script writes a **local JSON report**, and the staff
member shares that file themselves. This dashboard imports the reports and scores
the whole fleet against a 10-control baseline, giving account managers a
compliance summary they can put in front of a client.

## Features

- **Fleet dashboard** — average score, compliant / needs-attention / at-risk
  counts, and reporting freshness (% of machines reporting in the last 7 days).
- **Control pass-rate chart** — hand-rolled SVG horizontal bars, one per control,
  weakest control sorted to the top, with hover tooltips ("6/9 machines pass").
- **Sortable fleet table** — sort by machine name, report age or score; overdue
  reports (older than 7 days) are flagged; click a row for full details.
- **Machine detail drawer** — all 10 controls with pass/fail state, the actual
  reported value ("Signatures 12 days old", "BitLocker: Off"), and a remediation
  tip for every failure. One click copies a plain-text remediation checklist to
  the clipboard for emailing to the staff member.
- **Import flow** — `Import report` accepts the JSON produced by `audit.ps1`,
  validates it, and adds or updates the machine (matched by machine name).
  Malformed files show a friendly error banner. `Load sample report` demos the
  flow without running the script.
- **Download audit script** — the exact `audit.ps1` in this folder, served from
  the page itself via a Blob (no server involved).
- **Privacy card** — states exactly what is and isn't collected.
- Light/dark theme, responsive to 360 px, works from `file://`, zero dependencies.

## The 10-control baseline

| Control | Weight | Pass condition |
|---|---|---|
| Windows Firewall | 15 | Enabled on Domain, Private and Public profiles |
| Antivirus | 15 | Real-time protection on, signatures ≤ 7 days old |
| Disk encryption | 15 | BitLocker "On" for the system drive |
| OS version | 10 | Supported Windows 10/11 build (≥ 19045) |
| Automatic updates | 10 | Most recent hotfix ≤ 30 days before the report |
| Screen lock | 10 | Timeout ≤ 10 min **and** password on resume |
| USB storage | 10 | No USB mass-storage device history |
| Company VPN | 5 | ≥ 1 VPN profile configured |
| Local admins | 5 | ≤ 2 members in the Administrators group |
| Password on wake | 5 | Auto-login (AutoAdminLogon) disabled |

Machine score = sum of passed weights (0–100).
Bands: **≥ 90 Compliant**, **70–89 Needs attention**, **< 70 At risk**.
Values the script could not read (e.g. BitLocker without admin rights) are shown
as "unknown" and **fail closed** — unverified is not compliant.

## The audit script (`audit.ps1`)

A Windows PowerShell 5.1-compatible, **read-only** script. It changes nothing,
installs nothing and makes **no network calls** — its only output is
`securedesk-report-<COMPUTERNAME>.json` in the folder it is run from, plus a
console summary. It collects the computer name, the Windows username, a
timestamp, and the boolean/numeric results of the 10 checks. No file contents,
no file names, no screenshots, no browsing data; for USB history it reports only
a *count* of device classes, never device details.

```
powershell -ExecutionPolicy Bypass -File .\audit.ps1
```

Administrator rights are optional — without them BitLocker (and sometimes the
admin count) are reported as "unknown".

Report schema (`securedesk/1`), abbreviated:

```json
{
  "schema": "securedesk/1",
  "machineName": "NVT-MNL-01",
  "userName": "a.reyes",
  "collectedAt": "2026-07-18T09:30:00Z",
  "checks": {
    "firewall":   { "domain": true, "private": true, "public": true },
    "antivirus":  { "realTimeProtection": true, "signatureAgeDays": 1 },
    "encryption": { "systemDrive": "On" },
    "os":         { "caption": "Microsoft Windows 11 Pro", "build": 26100, "lastBootUpTime": "..." },
    "updates":    { "lastHotfixId": "KB5062553", "lastHotfixDate": "2026-07-09" },
    "screenLock": { "timeoutSeconds": 600, "secure": true },
    "usbStorage": { "deviceHistoryCount": 0 },
    "vpn":        { "profileCount": 1 },
    "admins":     { "count": 1 },
    "autoLogin":  { "enabled": false }
  }
}
```

## How it works (architecture)

Three static files and one script, no build step. `app.js` holds the 10-control
definitions (id, name, category, weight, description, remediation tip) and a
single `evaluate(report)` function that maps a raw JSON report to per-control
pass/fail results and a weighted score — the dashboard, table, chart and drawer
are all pure renders of that evaluation. Fleet state lives in `localStorage`
(key `nvt.securedesk.data`) and is seeded with nine believable demo machines on
first load; imported reports are validated, escaped before rendering, and merged
into the fleet by machine name. The chart is hand-rolled inline SVG that
re-renders on resize. The download button serves the embedded copy of
`audit.ps1` via a Blob so the whole demo works from `file://`.

## How to run

1. Open `index.html` in any modern browser (double-click works — no server needed).
2. Explore the seeded fleet, or click **Load sample report** to see the import flow.
3. To audit a real machine: **Download audit script**, run it in PowerShell on
   that machine, then **Import report** and select the generated JSON.
4. **Reset demo data** (footer) restores the original nine seeded machines.

## Production roadmap

A real deployment would add: a small ingestion API so staff can submit reports
with one click (signed URLs, per-staff tokens); report signing/tamper checks;
scheduled re-audit reminders and Slack/email nudges for overdue machines;
staff/client assignment synced from the HR system instead of the report's
username; per-client baseline profiles (e.g. stricter controls for healthcare);
historical trend charts per machine and per client; export of a client-facing
PDF attestation; and role-based access for account managers vs. auditors.

## Disclaimer

Concept demo for Neta Virtual Team — not an official NVT product. Built by
Jeric Rulete. Demo data is fictional; the audit script is read-only but should
still be reviewed before use in a real environment.
