# PayrollPH — EOR cost & PH statutory compliance calculator

Part of the **NVT Ops Suite** concept demos. Accent: aqua.

## The problem it solves

As an Employer of Record, NVT must manage Philippine statutory contributions
(SSS, PhilHealth, Pag-IBIG), BIR withholding tax, and 13th-month pay for
international clients who think in AUD/USD. Quoting "₱45,000/month" tells an
Australian or US client almost nothing about what they will actually pay.
PayrollPH turns a monthly salary into a full, transparent employer-cost
breakdown in both PHP and the client's currency — the payslip the employee
sees, and the true monthly/annual cost the client pays.

## Features

- **Inputs**: monthly basic salary, tax-exempt de minimis allowance, client
  currency (USD / AUD / PHP-only) with an editable FX rate, and a
  "US-hours shift (10pm–6am)" toggle that adds a 10% night differential.
- **Employee payslip view**: gross pay, each employee deduction (SSS,
  PhilHealth, Pag-IBIG, withholding tax), and net take-home as the hero number.
- **Employer cost view**: pay + employer SSS/EC/PhilHealth/Pag-IBIG +
  13th-month and Service Incentive Leave accruals = total monthly employer
  cost, shown in PHP **and** the client currency, plus the annual total and
  the on-cost percentage.
- **Cost composition chart**: hand-rolled SVG stacked bars — "what the
  employee receives" vs "true employer cost" — with per-segment tooltips,
  legend, and direct-labeled totals.
- **Comparison table**: what ₱30k / ₱45k / ₱70k / ₱120k (plus your current
  input) really cost per month, including the client-currency figure. Shows
  how the on-cost % falls as contribution caps kick in.
- **Rates & assumptions panel**: every statutory rate is displayed and the key
  ones are editable, persisted locally; one click restores 2025 defaults.
- **Compliance calendar**: monthly remittance deadlines (SSS, PhilHealth,
  Pag-IBIG, BIR 1601-C) and annual milestones (13th month by Dec 24,
  1604-C/alphalist and BIR 2316 in January).
- **Print summary**: a clean one-page cost breakdown via the print stylesheet.
- Light/dark theme, responsive to 360px, seeded demo data, "Reset demo data".

## Statutory rules implemented (2025)

- **SSS**: 15% of the Monthly Salary Credit (salary clamped to ₱5,000–₱35,000,
  rounded to the nearest ₱500) — employee 5%, employer 10%, plus employer-paid
  EC of ₱10 (MSC below ₱15,000) or ₱30.
- **PhilHealth**: 5% of basic salary (floor ₱10,000, ceiling ₱100,000), split
  equally — 2.5% each.
- **Pag-IBIG**: fund salary capped at ₱10,000; employee 2% (1% if pay ≤
  ₱1,500), employer always 2%.
- **Withholding tax**: TRAIN monthly table (2023 onward) on basic + night
  differential − employee contributions; the de minimis allowance is exempt.
- **13th-month pay**: 1/12 of annual basic, accrued monthly; flagged when it
  exceeds the ₱90,000/yr tax-exempt cap.
- **Service Incentive Leave**: 5 paid days/yr costed at salary ÷ 26 per day,
  accrued monthly.

## How it works

A single vanilla ES6 file (`app.js`) holds one `DEFAULT_RATES` config object —
the single source of truth for every statutory figure — and a set of small
pure functions (`computeSSS`, `computePhilHealth`, `computePagibig`,
`computeTax`, `computeAll`) that map inputs to a full breakdown with no DOM
dependency, so the same file runs under plain `node app.js` and self-tests
hand-verified cases with `console.assert` on every load. A thin DOM layer
renders three result cards, an inline-SVG stacked-bar chart, and the
comparison table in one pass per state change; inputs and rate overrides
persist to `localStorage` under `nvt.payrollph.*`. No dependencies, no network
calls, no build step.

## How to run

Open `index.html` in any modern browser — it works from `file://` or any
static host. Print via the "Print summary" button. "Reset demo data" in the
footer restores the seeded defaults.

## Production roadmap

A real backend version would add: a live FX feed with dated rate locking; the
official SSS contribution table including MPF/WISP tiers; versioned statutory
tables with effectivity dates (auto-switch on Jan 1 changes); multi-employee
batch payroll and payslip PDF generation; direct e-filing integrations
(SSS R3, PhilHealth EPRS, Pag-IBIG ESRS, BIR eFPS); client invoicing in
AUD/USD with margin rules; approval workflows and an audit trail; and
role-based access for clients vs payroll staff.

## Disclaimer

Estimates for demonstration. Statutory rates as of 2025 — verify current
tables with SSS/PhilHealth/Pag-IBIG/BIR before payroll use.

Concept demo for Neta Virtual Team — not an official NVT product.
Built by Jeric Rulete.
