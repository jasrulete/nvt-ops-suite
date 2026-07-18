"use strict";

/* =========================================================================
 * PayrollPH — EOR cost & PH statutory compliance calculator (concept demo)
 *
 * All statutory rates live in DEFAULT_RATES below. The payroll math is a set
 * of small pure functions (computeSSS, computePhilHealth, computePagibig,
 * computeTax, computeAll) with no DOM dependency, so this file also runs
 * under plain `node app.js` — the DOM section at the bottom is guarded.
 * ========================================================================= */

const SEED_VERSION = 1;
const LS_INPUTS = "nvt.payrollph.inputs";
const LS_RATES = "nvt.payrollph.rates";
const LS_THEME = "nvt.theme";

/* ------------------------------------------------------------------ */
/* Rates & assumptions (2025) — single source of truth                */
/* ------------------------------------------------------------------ */

const DEFAULT_RATES = {
  // SSS (2025): 15% of Monthly Salary Credit, EE 5% / ER 10%.
  sssTotalPct: 15,
  sssEePct: 5,
  mscMin: 5000,
  mscMax: 35000,
  mscStep: 500,
  // Employees' Compensation (employer-only, flat)
  ecLow: 10,
  ecHigh: 30,
  ecMscThreshold: 15000,
  // PhilHealth (2025): 5% of basic salary, floor/ceiling, split 50/50.
  phRatePct: 5,
  phFloor: 10000,
  phCeiling: 100000,
  // Pag-IBIG (2024 rules): fund salary cap, EE 2% (1% if pay <= 1,500), ER 2%.
  pagibigCap: 10000,
  pagibigEePct: 2,
  pagibigEeLowPct: 1,
  pagibigLowThreshold: 1500,
  pagibigErPct: 2,
  // Other statutory items
  nightDiffPct: 10,          // night differential, % of basic pay
  thirteenthExemptCap: 90000, // 13th-month tax-exempt ceiling, PHP/year
  silDays: 5,                 // Service Incentive Leave, days/year
  divisorDays: 26,            // working days per month for daily rate
  // TRAIN monthly withholding table (2023 onward).
  // First row where taxable > min applies: tax = base + rate * (taxable - over)
  taxBrackets: [
    { min: 666666, over: 666667, base: 183541.80, rate: 0.35 },
    { min: 166666, over: 166667, base: 33541.80, rate: 0.30 },
    { min: 66666, over: 66667, base: 8541.80, rate: 0.25 },
    { min: 33332, over: 33333, base: 1875, rate: 0.20 },
    { min: 20833, over: 20833, base: 0, rate: 0.15 },
  ],
};

// Rate keys the user can edit in the "Rates & assumptions" panel.
const RATE_FIELDS = [
  { key: "sssTotalPct", label: "SSS total rate (% of MSC)", step: 0.5 },
  { key: "sssEePct", label: "SSS employee share (% of MSC)", step: 0.5 },
  { key: "mscMin", label: "SSS MSC floor (PHP)", step: 500 },
  { key: "mscMax", label: "SSS MSC ceiling (PHP)", step: 500 },
  { key: "phRatePct", label: "PhilHealth premium (% of basic)", step: 0.5 },
  { key: "phFloor", label: "PhilHealth salary floor (PHP)", step: 1000 },
  { key: "phCeiling", label: "PhilHealth salary ceiling (PHP)", step: 1000 },
  { key: "pagibigCap", label: "Pag-IBIG fund salary cap (PHP)", step: 500 },
  { key: "nightDiffPct", label: "Night differential (% of basic)", step: 1 },
  { key: "thirteenthExemptCap", label: "13th-month tax-exempt cap (PHP/yr)", step: 5000 },
  { key: "silDays", label: "Service Incentive Leave (days/yr)", step: 1 },
  { key: "divisorDays", label: "Working-days divisor (days/mo)", step: 1 },
];

const DEFAULT_INPUTS = {
  v: SEED_VERSION,
  salary: 45000,
  allowance: 2000,
  currency: "USD", // "USD" | "AUD" | "PHP"
  fx: { USD: 58.0, AUD: 38.0 },
  nightShift: true,
};

const COMPARE_PRESETS = [30000, 45000, 70000, 120000];

const CALENDAR = [
  { date: "10th", kind: "Monthly", what: "Pag-IBIG remittance (MCRF filing)" },
  { date: "10th", kind: "Monthly", what: "BIR Form 1601-C — withholding tax remittance" },
  { date: "11th–15th", kind: "Monthly", what: "PhilHealth EPRS premium remittance" },
  { date: "Last day", kind: "Monthly", what: "SSS contributions for the prior month" },
  { date: "Dec 24", kind: "Annual", what: "13th-month pay release deadline" },
  { date: "Jan 15", kind: "Annual", what: "DOLE 13th-month compliance report" },
  { date: "Jan 31", kind: "Annual", what: "BIR 1604-C + alphalist; BIR 2316 to employees" },
];

/* ------------------------------------------------------------------ */
/* Pure payroll math                                                   */
/* ------------------------------------------------------------------ */

function clampNum(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

function roundToStep(v, step) {
  return Math.round(v / step) * step;
}

// SSS: MSC = salary clamped to [mscMin, mscMax], rounded to nearest step.
function computeSSS(basic, r) {
  if (basic <= 0) return { msc: 0, ee: 0, er: 0, ec: 0 };
  const msc = roundToStep(clampNum(basic, r.mscMin, r.mscMax), r.mscStep);
  const ee = (msc * r.sssEePct) / 100;
  const er = Math.max(0, (msc * (r.sssTotalPct - r.sssEePct)) / 100);
  const ec = msc < r.ecMscThreshold ? r.ecLow : r.ecHigh;
  return { msc, ee, er, ec };
}

// PhilHealth: premium on basic salary clamped to [floor, ceiling], split 50/50.
function computePhilHealth(basic, r) {
  if (basic <= 0) return { base: 0, ee: 0, er: 0, total: 0 };
  const base = clampNum(basic, r.phFloor, r.phCeiling);
  const total = (base * r.phRatePct) / 100;
  return { base, ee: total / 2, er: total / 2, total };
}

// Pag-IBIG: fund salary capped; EE 2% (1% if pay <= threshold), ER always 2%.
function computePagibig(basic, r) {
  if (basic <= 0) return { base: 0, eePct: 0, ee: 0, er: 0 };
  const base = Math.min(basic, r.pagibigCap);
  const eePct = basic <= r.pagibigLowThreshold ? r.pagibigEeLowPct : r.pagibigEePct;
  return { base, eePct, ee: (base * eePct) / 100, er: (base * r.pagibigErPct) / 100 };
}

// TRAIN monthly withholding on taxable income.
function computeTax(taxable, brackets) {
  for (const b of brackets) {
    if (taxable > b.min) return b.base + b.rate * Math.max(0, taxable - b.over);
  }
  return 0;
}

// Full monthly breakdown for one employee.
function computeAll(inp, r) {
  const basic = Math.max(0, Number(inp.salary) || 0);
  const allowance = Math.max(0, Number(inp.allowance) || 0);
  const nightDiff = inp.nightShift ? (basic * r.nightDiffPct) / 100 : 0;
  const gross = basic + allowance + nightDiff;

  const sss = computeSSS(basic, r);
  const ph = computePhilHealth(basic, r);
  const pagibig = computePagibig(basic, r);
  const eeContrib = sss.ee + ph.ee + pagibig.ee;

  // Night differential is taxable; the de minimis allowance is not.
  const taxable = Math.max(0, basic + nightDiff - eeContrib);
  const tax = computeTax(taxable, r.taxBrackets);
  const eeDeductions = eeContrib + tax;
  const net = gross - eeDeductions;

  const thirteenth = basic / 12; // monthly accrual; annual = one month's basic
  const thirteenthAnnual = basic;
  const sil = ((basic / r.divisorDays) * r.silDays) / 12;
  const erStatutory = sss.er + sss.ec + ph.er + pagibig.er;
  const erOnCost = erStatutory + thirteenth + sil;
  const totalCost = gross + erOnCost;

  return {
    basic, allowance, nightDiff, gross,
    sss, ph, pagibig,
    eeContrib, taxable, tax, eeDeductions, net,
    thirteenth, thirteenthAnnual, sil,
    erStatutory, erOnCost, totalCost,
    annualCost: totalCost * 12,
    thirteenthOverCap: thirteenthAnnual > r.thirteenthExemptCap,
  };
}

/* ------------------------------------------------------------------ */
/* Self-tests (hand-verified) — run on every load via console.assert   */
/* ------------------------------------------------------------------ */

function approx(a, b, tol = 0.01) {
  return Math.abs(a - b) <= tol;
}

function runSelfTests() {
  const r = DEFAULT_RATES;

  // Case 1: PHP 25,000, no allowance, day shift.
  // MSC 25,000 -> SSS EE 1,250 / ER 2,500 / EC 30. PhilHealth EE 25,000*2.5% = 625.
  // Pag-IBIG EE 200. Taxable 25,000-2,075 = 22,925 -> 15%*(22,925-20,833) = 313.80.
  const c1 = computeAll({ salary: 25000, allowance: 0, nightShift: false }, r);
  console.assert(c1.sss.msc === 25000, "T1 MSC should be 25,000, got", c1.sss.msc);
  console.assert(c1.sss.ee === 1250, "T1 SSS EE should be 1,250, got", c1.sss.ee);
  console.assert(c1.sss.er === 2500, "T1 SSS ER should be 2,500, got", c1.sss.er);
  console.assert(c1.sss.ec === 30, "T1 EC should be 30, got", c1.sss.ec);
  console.assert(approx(c1.ph.ee, 625), "T1 PhilHealth EE should be 625, got", c1.ph.ee);
  console.assert(c1.pagibig.ee === 200 && c1.pagibig.er === 200, "T1 Pag-IBIG should be 200/200");
  console.assert(approx(c1.taxable, 22925), "T1 taxable should be 22,925, got", c1.taxable);
  console.assert(approx(c1.tax, 313.80), "T1 tax should be 313.80, got", c1.tax);

  // Case 2: PHP 45,000 + 2,000 exempt allowance, day shift.
  // MSC capped at 35,000 -> SSS EE 1,750. PhilHealth EE 1,125. Pag-IBIG 200.
  // Taxable 45,000-3,075 = 41,925 -> 1,875 + 20%*(41,925-33,333) = 3,593.40.
  // Net 47,000-6,668.40 = 40,331.60. Total employer cost:
  // 47,000 + 3,500 + 30 + 1,125 + 200 + 3,750 + 721.15 = 56,326.15.
  const c2 = computeAll({ salary: 45000, allowance: 2000, nightShift: false }, r);
  console.assert(c2.sss.msc === 35000 && c2.sss.ee === 1750, "T2 SSS EE should be 1,750 on MSC 35,000");
  console.assert(approx(c2.ph.ee, 1125), "T2 PhilHealth EE should be 1,125, got", c2.ph.ee);
  console.assert(approx(c2.tax, 3593.40), "T2 tax should be 3,593.40, got", c2.tax);
  console.assert(approx(c2.net, 40331.60), "T2 net should be 40,331.60, got", c2.net);
  console.assert(approx(c2.totalCost, 56326.15), "T2 employer cost should be 56,326.15, got", c2.totalCost);

  // Case 3: PHP 12,000 — low-MSC EC tier, zero withholding.
  const c3 = computeAll({ salary: 12000, allowance: 0, nightShift: false }, r);
  console.assert(c3.sss.ee === 600 && c3.sss.ec === 10, "T3 SSS EE 600 / EC 10, got", c3.sss.ee, c3.sss.ec);
  console.assert(approx(c3.ph.ee, 300), "T3 PhilHealth EE should be 300, got", c3.ph.ee);
  console.assert(c3.tax === 0, "T3 tax should be 0, got", c3.tax);

  // MSC clamping and rounding edges.
  console.assert(computeSSS(25300, r).msc === 25500, "MSC 25,300 rounds to 25,500");
  console.assert(computeSSS(4000, r).msc === 5000, "MSC floors at 5,000");
  console.assert(computeSSS(90000, r).msc === 35000, "MSC caps at 35,000");
  // Bracket boundary: exactly 20,833 taxable -> zero withholding.
  console.assert(computeTax(20833, r.taxBrackets) === 0, "Tax at 20,833 should be 0");
}

/* ------------------------------------------------------------------ */
/* Formatting helpers                                                  */
/* ------------------------------------------------------------------ */

const fmtPHP = new Intl.NumberFormat("en-PH", {
  style: "currency", currency: "PHP", minimumFractionDigits: 2, maximumFractionDigits: 2,
});
const fmtPHP0 = new Intl.NumberFormat("en-PH", {
  style: "currency", currency: "PHP", maximumFractionDigits: 0,
});
function makeClientFmt(cur) {
  // en-US locale keeps USD "$" and AUD "A$" visually distinct.
  return new Intl.NumberFormat("en-US", {
    style: "currency", currency: cur, minimumFractionDigits: 2, maximumFractionDigits: 2,
  });
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[ch]));
}

/* ------------------------------------------------------------------ */
/* DOM application (skipped when running under node)                   */
/* ------------------------------------------------------------------ */

let state = null;

const $ = (id) => document.getElementById(id);

function loadInputs() {
  try {
    const raw = JSON.parse(localStorage.getItem(LS_INPUTS));
    if (raw && raw.v === SEED_VERSION) {
      const merged = { ...structuredClone(DEFAULT_INPUTS), ...raw };
      merged.fx = { ...DEFAULT_INPUTS.fx, ...(raw.fx || {}) };
      return merged;
    }
  } catch (e) { /* corrupted storage — reseed */ }
  const seed = structuredClone(DEFAULT_INPUTS);
  localStorage.setItem(LS_INPUTS, JSON.stringify(seed));
  return seed;
}

function saveInputs() {
  localStorage.setItem(LS_INPUTS, JSON.stringify({ ...state.inputs, v: SEED_VERSION }));
}

function loadRates() {
  const rates = structuredClone(DEFAULT_RATES);
  try {
    const raw = JSON.parse(localStorage.getItem(LS_RATES));
    if (raw && raw.v === SEED_VERSION && raw.values) {
      for (const f of RATE_FIELDS) {
        const v = raw.values[f.key];
        if (typeof v === "number" && isFinite(v) && v >= 0) rates[f.key] = v;
      }
    }
  } catch (e) { /* corrupted storage — use defaults */ }
  return rates;
}

function saveRates() {
  const values = {};
  for (const f of RATE_FIELDS) values[f.key] = state.rates[f.key];
  localStorage.setItem(LS_RATES, JSON.stringify({ v: SEED_VERSION, values }));
}

/* ---------- small render helpers ---------- */

function line(label, val, cls) {
  return `<div class="line${cls ? " " + cls : ""}"><span>${label}</span><span class="val">${val}</span></div>`;
}
function group(label) {
  return `<div class="group-label">${label}</div>`;
}
function flagHTML(text) {
  return `<p class="flag"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.3 3.9 1.9 18a2 2 0 0 0 1.7 3h16.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/></svg><span>${text}</span></p>`;
}

/* ---------- results rendering ---------- */

function renderResults() {
  const inp = state.inputs;
  const r = state.rates;
  const c = computeAll(inp, r);
  const cur = inp.currency;
  const showFx = cur !== "PHP";
  const fxRate = showFx ? Math.max(0, Number(inp.fx[cur]) || 0) : 0;
  const fmtC = showFx ? makeClientFmt(cur) : null;
  const toClient = (v) => (showFx && fxRate > 0 ? fmtC.format(v / fxRate) : null);

  renderPayslip(c, r, toClient);
  renderEmployer(c, r, toClient);
  renderChart(c, r);
  renderComparison(inp, r, showFx, cur, fxRate, fmtC);
  renderPrintMeta(inp, r, showFx, cur);

  $("ndHint").textContent =
    `Adds +${r.nightDiffPct}% of basic pay as night differential (assumes all 8 work hours fall in the 10pm–6am window)`;
}

function renderPayslip(c, r, toClient) {
  const rows = [];
  rows.push(group("Earnings"));
  rows.push(line("Basic salary", fmtPHP.format(c.basic)));
  if (c.allowance > 0) rows.push(line("De minimis allowance (tax-exempt)", fmtPHP.format(c.allowance)));
  if (c.nightDiff > 0) rows.push(line(`Night differential (+${r.nightDiffPct}% of basic)`, fmtPHP.format(c.nightDiff)));
  rows.push(line("Gross pay", fmtPHP.format(c.gross), "sub"));

  rows.push(group("Deductions — employee share"));
  rows.push(line(`SSS (${r.sssEePct}% of MSC ${fmtPHP0.format(c.sss.msc)})`, "−" + fmtPHP.format(c.sss.ee), "deduct"));
  rows.push(line(`PhilHealth (${r.phRatePct / 2}% of ${fmtPHP0.format(c.ph.base)})`, "−" + fmtPHP.format(c.ph.ee), "deduct"));
  rows.push(line(`Pag-IBIG (${c.pagibig.eePct}% of capped ${fmtPHP0.format(c.pagibig.base)})`, "−" + fmtPHP.format(c.pagibig.ee), "deduct"));
  rows.push(line("Withholding tax (BIR)", "−" + fmtPHP.format(c.tax), "deduct"));
  rows.push(line("Total deductions", "−" + fmtPHP.format(c.eeDeductions), "sub"));

  const fxNet = toClient(c.net);
  let hero = `<div class="hero"><div class="hero-label">Net take-home (monthly)</div>` +
    `<div class="hero-num">${fmtPHP.format(c.net)}</div>`;
  if (fxNet) hero += `<div class="hero-fx">≈ ${fxNet} / month</div>`;
  hero += `</div>`;

  let meta = `<p class="meta-line">Taxable income ${fmtPHP.format(c.taxable)} · ` +
    `13th-month ${fmtPHP0.format(c.thirteenthAnnual)}/yr` +
    (c.thirteenthOverCap ? "" : " (tax-exempt)") + `</p>`;
  if (c.thirteenthOverCap) {
    meta += flagHTML(`13th-month pay (${fmtPHP0.format(c.thirteenthAnnual)}) exceeds the ${fmtPHP0.format(r.thirteenthExemptCap)} tax-exempt cap — the excess is taxable.`);
  }

  $("payslipBody").innerHTML = rows.join("") + hero + meta;
}

function renderEmployer(c, r, toClient) {
  const rows = [];
  rows.push(group("Pay to employee"));
  rows.push(line("Basic salary", fmtPHP.format(c.basic)));
  if (c.allowance > 0) rows.push(line("De minimis allowance", fmtPHP.format(c.allowance)));
  if (c.nightDiff > 0) rows.push(line(`Night differential (+${r.nightDiffPct}%)`, fmtPHP.format(c.nightDiff)));

  rows.push(group("Employer statutory contributions"));
  rows.push(line(`SSS — employer (${r.sssTotalPct - r.sssEePct}% of MSC)`, fmtPHP.format(c.sss.er)));
  rows.push(line("SSS Employees' Compensation (EC)", fmtPHP.format(c.sss.ec)));
  rows.push(line(`PhilHealth — employer (${r.phRatePct / 2}%)`, fmtPHP.format(c.ph.er)));
  rows.push(line(`Pag-IBIG — employer (${r.pagibigErPct}%)`, fmtPHP.format(c.pagibig.er)));

  rows.push(group("Mandatory accruals"));
  rows.push(line("13th-month pay (1/12 of annual basic)", fmtPHP.format(c.thirteenth)));
  rows.push(line(`Service Incentive Leave (${r.silDays} days/yr)`, fmtPHP.format(c.sil)));

  const fxTotal = toClient(c.totalCost);
  const fxAnnual = toClient(c.annualCost);
  let hero = `<div class="hero"><div class="hero-label">Total monthly employer cost</div>` +
    `<div class="hero-num">${fmtPHP.format(c.totalCost)}</div>`;
  if (fxTotal) hero += `<div class="hero-fx">≈ ${fxTotal} / month</div>`;
  hero += `<div class="hero-annual">Annual: ${fmtPHP.format(c.annualCost)}${fxAnnual ? ` ≈ ${fxAnnual}` : ""}</div></div>`;

  const onPct = c.gross > 0 ? ((c.erOnCost / c.gross) * 100).toFixed(1) : "0.0";
  let meta = `<p class="meta-line">Employer on-cost ${fmtPHP.format(c.erOnCost)} — +${onPct}% on top of gross pay</p>`;
  if (c.thirteenthOverCap) {
    meta += flagHTML(`13th-month accrual exceeds the ${fmtPHP0.format(r.thirteenthExemptCap)}/yr tax-exempt cap.`);
  }

  $("employerBody").innerHTML = rows.join("") + hero + meta;

  $("oncostBadge").textContent = c.gross > 0 ? `+${onPct}% employer on-cost` : "";
}

/* ---------- chart ---------- */

function chartComponents(c) {
  // Fixed component -> series-color order (--s1..--s8), per the design spec.
  return [
    { label: "Basic salary", color: "var(--s1)", employee: true, value: c.basic },
    { label: "De minimis allowance", color: "var(--s2)", employee: true, value: c.allowance },
    { label: "Night differential", color: "var(--s3)", employee: true, value: c.nightDiff },
    { label: "SSS employer + EC", color: "var(--s4)", employee: false, value: c.sss.er + c.sss.ec },
    { label: "PhilHealth employer", color: "var(--s5)", employee: false, value: c.ph.er },
    { label: "Pag-IBIG employer", color: "var(--s6)", employee: false, value: c.pagibig.er },
    { label: "13th-month accrual", color: "var(--s7)", employee: false, value: c.thirteenth },
    { label: "SIL accrual", color: "var(--s8)", employee: false, value: c.sil },
  ];
}

function renderChart(c, r) {
  const comps = chartComponents(c);
  const barA = comps.filter((s) => s.employee && s.value > 0.004);
  const barB = comps.filter((s) => s.value > 0.004);
  const totalA = c.gross;
  const totalB = c.totalCost;

  if (totalB <= 0) {
    $("chartWrap").innerHTML = `<p class="note">Enter a salary to see the cost composition.</p>`;
    $("chartLegend").innerHTML = "";
    return;
  }

  const W = 920, H = 164, padL = 10, padR = 142, barH = 32;
  const yA = 34, yB = 112;
  const scale = (W - padL - padR) / totalB;

  function segs(bar, y, total, clipId) {
    let x = padL;
    const parts = [];
    bar.forEach((s, i) => {
      const w = s.value * scale;
      const gap = i < bar.length - 1 ? 2 : 0; // 2px gap between stacked fills
      const drawW = Math.max(0.5, w - gap);
      parts.push(
        `<rect class="seg" x="${x.toFixed(2)}" y="${y}" width="${drawW.toFixed(2)}" height="${barH}"` +
        ` fill="${s.color}" clip-path="url(#${clipId})"` +
        ` data-label="${esc(s.label)}" data-amount="${s.value}" data-pct="${((s.value / total) * 100).toFixed(1)}"></rect>`
      );
      x += w;
    });
    return parts.join("");
  }

  const wA = totalA * scale;
  const wB = totalB * scale;
  const onPct = totalA > 0 ? (((totalB - totalA) / totalA) * 100).toFixed(1) : "0.0";

  const svg =
    `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Employee gross pay ${fmtPHP0.format(totalA)} versus true employer cost ${fmtPHP0.format(totalB)} per month">` +
    `<defs>` +
    `<clipPath id="clipA"><rect x="${padL}" y="${yA}" width="${wA.toFixed(2)}" height="${barH}" rx="4" ry="4"></rect></clipPath>` +
    `<clipPath id="clipB"><rect x="${padL}" y="${yB}" width="${wB.toFixed(2)}" height="${barH}" rx="4" ry="4"></rect></clipPath>` +
    `</defs>` +
    `<line x1="${padL}" y1="${yA - 6}" x2="${padL}" y2="${yB + barH + 6}" stroke="var(--baseline)" stroke-width="1"></line>` +
    `<text class="bar-label" x="${padL}" y="${yA - 12}">What the employee receives (gross pay)</text>` +
    segs(barA, yA, totalA, "clipA") +
    `<text class="bar-total" x="${(padL + wA + 10).toFixed(2)}" y="${yA + barH / 2 + 4}">${fmtPHP0.format(totalA)}</text>` +
    `<text class="bar-label" x="${padL}" y="${yB - 12}">True employer cost</text>` +
    segs(barB, yB, totalB, "clipB") +
    `<text class="bar-total" x="${(padL + wB + 10).toFixed(2)}" y="${yB + barH / 2 + 2}">${fmtPHP0.format(totalB)}</text>` +
    `<text class="bar-sub" x="${(padL + wB + 10).toFixed(2)}" y="${yB + barH / 2 + 17}">+${onPct}% vs gross</text>` +
    `</svg>`;

  $("chartWrap").innerHTML = svg;

  $("chartLegend").innerHTML = barB
    .map((s) => `<span class="legend-item"><span class="swatch" style="background:${s.color}"></span>${esc(s.label)}</span>`)
    .join("");
}

/* ---------- comparison table ---------- */

function renderComparison(inp, r, showFx, cur, fxRate, fmtC) {
  const current = Math.max(0, Number(inp.salary) || 0);
  const salaries = [...new Set([...COMPARE_PRESETS, current])].sort((a, b) => a - b);

  $("compareTitle").textContent = `What a ${fmtPHP0.format(current)} salary really costs`;

  let head = `<tr><th>Monthly salary</th><th class="num">EE deductions</th><th class="num">Net pay</th>` +
    `<th class="num">ER on-cost</th><th class="num">Total monthly cost</th>`;
  if (showFx) head += `<th class="num">${esc(cur)} / month</th>`;
  head += `</tr>`;
  $("compareHead").innerHTML = head;

  $("compareBody").innerHTML = salaries.map((s) => {
    const c = computeAll({ salary: s, allowance: inp.allowance, nightShift: inp.nightShift }, r);
    const isCurrent = s === current;
    const onPct = c.gross > 0 ? ((c.erOnCost / c.gross) * 100).toFixed(1) : "0.0";
    let row = `<tr${isCurrent ? ' class="current"' : ""}>` +
      `<td>${fmtPHP0.format(s)}${isCurrent ? '<span class="chip-current">current</span>' : ""}</td>` +
      `<td class="num">${fmtPHP.format(c.eeDeductions)}</td>` +
      `<td class="num">${fmtPHP.format(c.net)}</td>` +
      `<td class="num">${fmtPHP.format(c.erOnCost)} <span class="pct-sub">(${onPct}%)</span></td>` +
      `<td class="num">${fmtPHP.format(c.totalCost)}</td>`;
    if (showFx) {
      row += `<td class="num">${fxRate > 0 ? fmtC.format(c.totalCost / fxRate) : "—"}</td>`;
    }
    return row + `</tr>`;
  }).join("");
}

/* ---------- rates panel, calendar, print meta ---------- */

function buildRatesPanel() {
  $("ratesFields").innerHTML = RATE_FIELDS.map((f) =>
    `<label class="rate-field">${esc(f.label)}` +
    `<input type="number" data-rate="${f.key}" step="${f.step}" min="0" value="${state.rates[f.key]}"></label>`
  ).join("");

  const r = state.rates;
  $("ratesFixed").innerHTML =
    `<strong>Fixed assumptions:</strong> SSS employer share = total − employee (${r.sssTotalPct - r.sssEePct}%). ` +
    `MSC rounds to the nearest ${fmtPHP0.format(r.mscStep)} step. ` +
    `EC (employer only): ${fmtPHP0.format(r.ecLow)} if MSC &lt; ${fmtPHP0.format(r.ecMscThreshold)}, else ${fmtPHP0.format(r.ecHigh)}. ` +
    `Pag-IBIG employee: ${r.pagibigEePct}% (${r.pagibigEeLowPct}% if pay ≤ ${fmtPHP0.format(r.pagibigLowThreshold)}); employer always ${r.pagibigErPct}%. ` +
    `De minimis allowance is tax-exempt; night differential is taxable.`;

  const asc = [...r.taxBrackets].sort((a, b) => a.min - b.min);
  const rows = [`<tr><td>${fmtPHP0.format(asc[0].min)} and below</td><td class="num">No withholding</td></tr>`];
  asc.forEach((b, i) => {
    const upper = i + 1 < asc.length ? ` – ${fmtPHP0.format(asc[i + 1].min)}` : "+";
    const basePart = b.base ? `${fmtPHP.format(b.base)} + ` : "";
    rows.push(`<tr><td>Over ${fmtPHP0.format(b.min)}${upper}</td>` +
      `<td class="num">${basePart}${(b.rate * 100).toFixed(0)}% of excess over ${fmtPHP0.format(b.over)}</td></tr>`);
  });
  $("taxTable").innerHTML =
    `<thead><tr><th>Monthly taxable income</th><th class="num">Withholding</th></tr></thead>` +
    `<tbody>${rows.join("")}</tbody>`;
}

function buildCalendar() {
  $("timeline").innerHTML = CALENDAR.map((e) =>
    `<div class="tl-chip"><div class="tl-date"><span class="tl-dot${e.kind === "Annual" ? " annual" : ""}"></span>` +
    `${esc(e.date)}<span class="tl-kind">${esc(e.kind)}</span></div>` +
    `<div class="tl-what">${esc(e.what)}</div></div>`
  ).join("");
}

function renderPrintMeta(inp, r, showFx, cur) {
  const parts = [
    `Prepared ${new Date().toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric" })}`,
    `Basic ${fmtPHP.format(Math.max(0, Number(inp.salary) || 0))}/mo`,
    `Allowance ${fmtPHP.format(Math.max(0, Number(inp.allowance) || 0))}`,
    inp.nightShift ? `Night differential on (+${r.nightDiffPct}%)` : "Day shift",
  ];
  if (showFx) parts.push(`FX: 1 ${cur} = ${fmtPHP.format(Number(inp.fx[cur]) || 0)}`);
  parts.push("Estimates only — verify statutory tables before payroll use");
  $("printMeta").textContent = parts.join(" · ");
}

/* ---------- events & init ---------- */

function syncFxField() {
  const cur = state.inputs.currency;
  if (cur === "PHP") {
    $("fxField").hidden = true;
  } else {
    $("fxField").hidden = false;
    $("fxLabel").textContent = `FX rate — 1 ${cur} in ₱`;
    $("fx").value = state.inputs.fx[cur];
  }
}

function bindTooltip() {
  const wrap = $("chartWrap");
  const tip = $("tooltip");
  wrap.addEventListener("mousemove", (e) => {
    const seg = e.target.closest ? e.target.closest(".seg") : null;
    if (!seg) { tip.hidden = true; return; }
    tip.innerHTML = `<strong>${esc(seg.dataset.label)}</strong>` +
      `<span class="tt-num">${fmtPHP.format(Number(seg.dataset.amount))} · ${seg.dataset.pct}% of bar</span>`;
    tip.hidden = false;
    const pad = 14;
    const rect = tip.getBoundingClientRect();
    let x = e.clientX + pad;
    let y = e.clientY + pad;
    if (x + rect.width > window.innerWidth - 8) x = e.clientX - rect.width - pad;
    if (y + rect.height > window.innerHeight - 8) y = e.clientY - rect.height - pad;
    tip.style.left = x + "px";
    tip.style.top = y + "px";
  });
  wrap.addEventListener("mouseleave", () => { tip.hidden = true; });
}

function toggleTheme() {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  localStorage.setItem(LS_THEME, next);
}

function resetDemo() {
  localStorage.removeItem(LS_INPUTS);
  localStorage.removeItem(LS_RATES);
  location.reload();
}

function wire() {
  const numVal = (el) => Math.max(0, Number(el.value) || 0);

  $("salary").addEventListener("input", (e) => {
    state.inputs.salary = numVal(e.target);
    saveInputs();
    renderResults();
  });
  $("allowance").addEventListener("input", (e) => {
    state.inputs.allowance = numVal(e.target);
    saveInputs();
    renderResults();
  });
  $("currency").addEventListener("change", (e) => {
    state.inputs.currency = e.target.value;
    saveInputs();
    syncFxField();
    renderResults();
  });
  $("fx").addEventListener("input", (e) => {
    const cur = state.inputs.currency;
    if (cur === "PHP") return;
    state.inputs.fx[cur] = numVal(e.target);
    saveInputs();
    renderResults();
  });
  $("nightShift").addEventListener("change", (e) => {
    state.inputs.nightShift = e.target.checked;
    saveInputs();
    renderResults();
  });

  $("ratesFields").addEventListener("input", (e) => {
    const key = e.target.dataset && e.target.dataset.rate;
    if (!key) return;
    const v = Number(e.target.value);
    if (isFinite(v) && v >= 0) {
      state.rates[key] = v;
      saveRates();
      renderResults();
    }
  });
  $("ratesReset").addEventListener("click", () => {
    state.rates = structuredClone(DEFAULT_RATES);
    localStorage.removeItem(LS_RATES);
    buildRatesPanel();
    renderResults();
  });

  $("printBtn").addEventListener("click", () => window.print());
  $("themeToggle").addEventListener("click", toggleTheme);
  $("resetBtn").addEventListener("click", resetDemo);
  bindTooltip();
}

function init() {
  state = { inputs: loadInputs(), rates: loadRates() };
  $("salary").value = state.inputs.salary;
  $("allowance").value = state.inputs.allowance;
  $("currency").value = state.inputs.currency;
  $("nightShift").checked = !!state.inputs.nightShift;
  syncFxField();
  buildRatesPanel();
  buildCalendar();
  wire();
  renderResults();
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
}

runSelfTests();
