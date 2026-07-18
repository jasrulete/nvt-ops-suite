# TalentMatch — JD-to-candidate matching engine

Part of the **NVT Ops Suite** — concept demos built by Jeric Rulete to pitch software
capability to Neta Virtual Team (NVT), an offshore staffing / EOR company connecting
Australian and US clients with Philippine-based staff.

## The problem it solves

NVT recruiters manually match global clients to specialized PH talent: read the job
description, remember who is on the bench, guess who fits. That is slow, inconsistent,
and impossible to audit. TalentMatch parses a pasted job description and ranks the
internal talent pool in seconds — with a fully transparent score breakdown, so a
recruiter can defend every shortlist to the client. No black box.

## Features

- **JD parser** — paste any job description (or load one of 3 realistic samples:
  a US-fintech Senior React Developer, an AU bookkeeper / Xero specialist, and a
  US-hours customer support lead). The parser extracts, entirely client-side:
  - **Skills**, against a ~75-entry taxonomy (software, finance/admin,
    support/marketing) with synonym awareness ("JS" → JavaScript, "postgres" →
    PostgreSQL, "react.js" → React) and whole-word, longest-alias-first matching.
  - **Must-have vs nice-to-have**, from requirement cues ("required", "must",
    "essential", "at least") and section headings ("Requirements:", "Nice to have:").
    Section context outranks inline cues.
  - **Required years per skill** ("5+ years … React"), **seniority**
    (title words + years regex), **hours** (US/AU cues like "EST", "AEST",
    "night shift"), and an **English requirement** cue.
- **"What I understood" panel** — every extracted requirement is a chip. Delete a
  wrong chip, or click a nice-to-have to promote it to must-have; the ranking
  re-computes instantly. The recruiter stays in control of what the machine understood.
- **Explainable ranking (0–100)** — a fixed, published weighting:
  | Category | Weight | Rule |
  |---|---|---|
  | Must-have coverage | 50 | full credit per skill; 0.5 credit if the candidate has it with fewer years than the JD asked |
  | Nice-to-have coverage | 20 | fraction of nice-to-haves held |
  | Seniority fit | 15 | exact 1.0 · one level off 0.5 · two off 0 |
  | Hours / shift fit | 10 | required shift matches availability, or candidate is flexible |
  | English | 5 | meets the cue level; half credit one level below |
- **Top-3 podium** with match-% ring, per-category scorebars (fixed s1–s5 colors,
  always labelled), "why they rank here" bullets, and an honest **Gaps** line listing
  missing must-haves. Below it, the full ranked table — click any row to expand the
  same breakdown inline.
- **Talent pool manager** — 14 seeded PH-based candidates across all three domains,
  searchable table, add/edit/delete modal, CSV export and CSV import.
- **Honest edge states** — no must-haves detected shows a banner pointing at the
  chips; nobody above 30% shows a "No strong match — recommend sourcing" state
  instead of a fake top-3.

## How it works (architecture)

Three static files, zero dependencies, zero network calls. `app.js` holds small pure
functions: the skill taxonomy, `parseJD()` (line-by-line section tracking + whole-word
synonym scanning with consumed-range overlap protection, so "Next.js" never
double-counts as "JS"), `scoreCandidate()` / `rankPool()` (the weighted math above),
and a CSV codec with proper quoting. One render pass per state change writes escaped
HTML into the page — all user, JD and CSV input passes through an `esc()` helper
before rendering. The pool persists in `localStorage` under `nvt.talentmatch.*` and is
reseeded on first load or via **Reset demo data** in the footer. The same scoring
functions are exported for Node, so the ranking is verifiable headlessly.

**Matching is deterministic keyword/weight scoring — "explainable matching".**
The same JD and pool always produce the same ranking, and every point is traceable to
a visible rule. It is intentionally not an LLM: nothing is probabilistic or opaque.

## CSV format

Header row (import appends rows to the pool; export produces the same shape):

```
name,title,years,rate,shift,english,bio,skills
```

- `shift` = `AU` | `US` | `flex` · `english` = `Conversational` | `Professional` | `Native-like`
- `skills` = `Skill:years|Skill:years` (e.g. `Xero:5|Payroll:3`)
- Fields containing commas/quotes/newlines must be double-quoted; quotes escape as `""`.

## How to run

Open `index.html` in any modern browser — it works from `file://` or any static host
(e.g. GitHub Pages). No build step, no server, no accounts.

## Production roadmap

A real deployment would add: a shared candidate database with roles/permissions
instead of `localStorage`; an ATS/HRIS sync for the talent pool; richer taxonomy
management in-app; and an **LLM parsing layer via API** in front of the deterministic
scorer — the model would only *extract* requirements from messy JDs (better recall on
unusual phrasing), while ranking stays deterministic and explainable, so the score
breakdown remains auditable. Interview-note ingestion, client-facing shortlist
exports, and placement-outcome feedback loops to tune the weights would follow.

---

*Concept demo for Neta Virtual Team — not an official NVT product. Built by Jeric Rulete.*
