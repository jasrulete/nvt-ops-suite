"use strict";
/* TalentMatch — deterministic, explainable JD-to-candidate matching.
   Vanilla ES6, zero dependencies, works from file://. */

/* =========================================================
   Skill taxonomy — canonical name + synonyms (lowercase).
   Matching is whole-word, case-insensitive, longest-first.
   ========================================================= */
const SKILLS = [
  // --- Software ---
  { name: "JavaScript",        syn: ["javascript", "js", "ecmascript"] },
  { name: "TypeScript",        syn: ["typescript", "ts"] },
  { name: "React",             syn: ["react", "react.js", "reactjs"] },
  { name: "Next.js",           syn: ["next.js", "nextjs", "next js"] },
  { name: "Vue.js",            syn: ["vue", "vue.js", "vuejs"] },
  { name: "Angular",           syn: ["angular", "angularjs"] },
  { name: "Node.js",           syn: ["node.js", "node", "nodejs"] },
  { name: "Express",           syn: ["express", "express.js", "expressjs"] },
  { name: "Python",            syn: ["python"] },
  { name: "Django",            syn: ["django"] },
  { name: "Flask",             syn: ["flask"] },
  { name: "PHP",               syn: ["php"] },
  { name: "Laravel",           syn: ["laravel"] },
  { name: "WordPress",         syn: ["wordpress", "word press"] },
  { name: ".NET",              syn: [".net", "dotnet", "asp.net", "c#", "csharp"] },
  { name: "Java",              syn: ["java"] },
  { name: "SQL",               syn: ["sql"] },
  { name: "PostgreSQL",        syn: ["postgresql", "postgres"] },
  { name: "MySQL",             syn: ["mysql"] },
  { name: "MongoDB",           syn: ["mongodb", "mongo"] },
  { name: "Redis",             syn: ["redis"] },
  { name: "AWS",               syn: ["aws", "amazon web services"] },
  { name: "Azure",             syn: ["azure"] },
  { name: "Google Cloud",      syn: ["google cloud", "gcp"] },
  { name: "Docker",            syn: ["docker"] },
  { name: "Kubernetes",        syn: ["kubernetes", "k8s"] },
  { name: "Git",               syn: ["git", "github", "gitlab"] },
  { name: "CI/CD",             syn: ["ci/cd", "ci-cd", "continuous integration", "continuous deployment"] },
  { name: "QA Testing",        syn: ["qa", "quality assurance", "manual testing", "test automation", "software testing"] },
  { name: "Selenium",          syn: ["selenium"] },
  { name: "Playwright",        syn: ["playwright"] },
  { name: "Cypress",           syn: ["cypress"] },
  { name: "GraphQL",           syn: ["graphql"] },
  { name: "REST APIs",         syn: ["rest apis", "rest api", "restful", "rest"] },
  { name: "HTML/CSS",          syn: ["html/css", "html", "css", "sass", "scss"] },
  { name: "Tailwind CSS",      syn: ["tailwind css", "tailwind", "tailwindcss"] },
  { name: "Redux",             syn: ["redux"] },
  // --- Finance / admin ---
  { name: "Bookkeeping",       syn: ["bookkeeping", "bookkeeper", "book keeping"] },
  { name: "Accounting",        syn: ["accounting", "accountant"] },
  { name: "Xero",              syn: ["xero"] },
  { name: "QuickBooks",        syn: ["quickbooks", "quickbooks online", "qbo"] },
  { name: "MYOB",              syn: ["myob"] },
  { name: "Payroll",           syn: ["payroll", "pay roll"] },
  { name: "Accounts Payable",  syn: ["accounts payable", "a/p"] },
  { name: "Accounts Receivable", syn: ["accounts receivable", "a/r"] },
  { name: "Bank Reconciliation", syn: ["bank reconciliation", "bank reconciliations", "reconciliations"] },
  { name: "BAS",               syn: ["bas", "business activity statement", "bas lodgement"] },
  { name: "Financial Reporting", syn: ["financial reporting", "financial reports", "management reports", "management reporting"] },
  { name: "Excel",             syn: ["excel", "microsoft excel", "ms excel", "spreadsheets"] },
  { name: "Google Sheets",     syn: ["google sheets"] },
  { name: "Invoicing",         syn: ["invoicing", "invoices", "invoice processing"] },
  { name: "Tax Preparation",   syn: ["tax preparation", "tax prep", "taxation", "tax returns"] },
  { name: "Data Entry",        syn: ["data entry"] },
  { name: "Admin Support",     syn: ["admin support", "administrative support", "virtual assistant", "executive assistant"] },
  { name: "Dext",              syn: ["dext", "receipt bank"] },
  { name: "Hubdoc",            syn: ["hubdoc"] },
  // --- Support / marketing ---
  { name: "Customer Support",  syn: ["customer support", "customer service", "customer care", "support agent"] },
  { name: "Zendesk",           syn: ["zendesk"] },
  { name: "Intercom",          syn: ["intercom"] },
  { name: "Freshdesk",         syn: ["freshdesk"] },
  { name: "Live Chat",         syn: ["live chat", "chat support", "livechat"] },
  { name: "Phone Support",     syn: ["phone support", "voice support", "inbound calls", "outbound calls"] },
  { name: "Email Support",     syn: ["email support"] },
  { name: "HubSpot",           syn: ["hubspot"] },
  { name: "Salesforce",        syn: ["salesforce"] },
  { name: "CRM",               syn: ["crm"] },
  { name: "SEO",               syn: ["seo", "search engine optimization", "search engine optimisation"] },
  { name: "Google Ads",        syn: ["google ads", "adwords", "google adwords", "sem"] },
  { name: "Facebook Ads",      syn: ["facebook ads", "meta ads", "fb ads"] },
  { name: "Copywriting",       syn: ["copywriting", "content writing", "copywriter"] },
  { name: "Social Media",      syn: ["social media", "social media management", "social media marketing"] },
  { name: "Email Marketing",   syn: ["email marketing", "mailchimp", "klaviyo"] },
  { name: "Shopify",           syn: ["shopify"] },
  { name: "Canva",             syn: ["canva"] },
  { name: "Figma",             syn: ["figma"] },
  { name: "Photoshop",         syn: ["photoshop", "adobe photoshop"] },
  { name: "Team Leadership",   syn: ["team leadership", "team lead", "people management", "team management"] }
];

// alias -> canonical, and a longest-first alias list for scanning
const ALIAS_TO_SKILL = {};
const ALIASES_SORTED = [];
SKILLS.forEach(function (s) {
  s.syn.forEach(function (a) {
    ALIAS_TO_SKILL[a] = s.name;
    ALIASES_SORTED.push(a);
  });
});
ALIASES_SORTED.sort(function (a, b) { return b.length - a.length; });

/* =========================================================
   Sample JDs
   ========================================================= */
const SAMPLE_JDS = [
  {
    label: "Senior React Developer — US fintech",
    text: [
      "Senior React Developer — US Fintech (Remote)",
      "",
      "FinLedge is a fast-growing fintech startup in New York building a modern expense",
      "platform for mid-market companies. We are looking for a senior front-end engineer",
      "to own our customer-facing web dashboard end to end.",
      "",
      "Requirements:",
      "- 5+ years of professional experience with JavaScript and React",
      "- Strong TypeScript skills (3+ years required)",
      "- Experience building against Node.js services and REST APIs",
      "- Git and CI/CD workflows are essential",
      "- Excellent English communication — you will demo features to US customers",
      "- Must be available to work US hours (EST overlap until 2pm)",
      "",
      "Nice to have:",
      "- Next.js and Tailwind CSS",
      "- AWS or Docker exposure",
      "- Fintech or trading domain experience"
    ].join("\n")
  },
  {
    label: "Bookkeeper / Xero Specialist — AU firm",
    text: [
      "Bookkeeper / Xero Specialist — Australian Accounting Firm",
      "",
      "Harbourline Advisory (Sydney) needs a reliable offshore bookkeeper to run the",
      "day-to-day books for a portfolio of small-business clients.",
      "",
      "Requirements:",
      "- At least 4 years bookkeeping experience",
      "- Strong Xero experience is required (certification a big advantage)",
      "- Must handle bank reconciliation, accounts payable and payroll end to end",
      "- BAS preparation experience is essential",
      "- Confident Excel skills for client workpapers",
      "- Available during Australian business hours (AEST)",
      "",
      "Nice to have:",
      "- MYOB or QuickBooks exposure",
      "- Experience with Dext or Hubdoc for document collection"
    ].join("\n")
  },
  {
    label: "Customer Support Team Lead — US hours",
    text: [
      "Customer Support Team Lead — US SaaS (Night Shift)",
      "",
      "BrightCart, a US-based e-commerce SaaS company, is hiring a support lead to run",
      "our offshore support pod and own our response-time targets.",
      "",
      "Requirements:",
      "- 5+ years in customer support, with at least 2 years leading a team",
      "- Zendesk administration experience is a must",
      "- Live chat and email support at high volume",
      "- Team leadership: coaching, quality scorecards, shift scheduling",
      "- Near-native English — you will handle escalations from US merchants",
      "- Night shift required (US hours, EST)",
      "",
      "Nice to have:",
      "- Intercom or HubSpot experience",
      "- E-commerce or Shopify background"
    ].join("\n")
  }
];

/* =========================================================
   Helpers
   ========================================================= */
function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function escRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
}
// canonicalize a free-typed skill name (from CSV / candidate form)
function normSkill(name) {
  const key = String(name || "").trim().toLowerCase();
  return ALIAS_TO_SKILL[key] || String(name || "").trim();
}

/* =========================================================
   JD parser — deterministic and transparent
   ========================================================= */
// find all taxonomy skills in a line; longest alias wins, consumed
// ranges block shorter overlapping aliases ("Next.js" won't re-match "js").
function findSkillsInLine(line) {
  const low = line.toLowerCase();
  const consumed = [];
  const found = []; // { skill, pos }
  const seen = {};
  for (let i = 0; i < ALIASES_SORTED.length; i++) {
    const alias = ALIASES_SORTED[i];
    const re = new RegExp("(^|[^a-z0-9#./])(" + escRe(alias) + ")(?=[^a-z0-9#]|$)", "g");
    let m;
    while ((m = re.exec(low)) !== null) {
      const start = m.index + m[1].length;
      const end = start + alias.length;
      let overlaps = false;
      for (let j = 0; j < consumed.length; j++) {
        if (start < consumed[j][1] && end > consumed[j][0]) { overlaps = true; break; }
      }
      if (overlaps) continue;
      consumed.push([start, end]);
      const canon = ALIAS_TO_SKILL[alias];
      if (!seen[canon]) {
        seen[canon] = true;
        found.push({ skill: canon, pos: start });
      }
    }
  }
  return found;
}

const RE_REQ_HEAD  = /^(requirements?|qualifications?|must[- ]haves?|essentials?|what you('|’)?ll need|skills (required|needed)|key skills)\b/i;
const RE_NICE_HEAD = /^(nice[- ]to[- ]haves?|bonus(es)? points?|bonus\b|preferred( qualifications)?|good[- ]to[- ]have|plus(es)?)\b/i;
const RE_MUST_CUE  = /\b(required|require[sd]?|must|essential|at least|minimum|mandatory|non[- ]negotiable|needs?\b|needed)\b/i;
const RE_NICE_CUE  = /\b(nice to have|a plus|big plus|bonus|preferred but|good to have|advantage(ous)?|exposure)\b/i;
const RE_YEARS     = /(\d{1,2})\s*\+?\s*(?:years?|yrs?)\b/gi;

function detectHours(text) {
  const low = " " + text.toLowerCase().replace(/[\n\r]/g, " ") + " ";
  const us = ["us hours", "us business hours", "us time", "eastern time", "pacific time",
    "central time", "night shift", "graveyard", "est)", " est ", "(est", " edt", " pst", " pdt", " cst", " cdt"];
  const au = ["au hours", "australian business hours", "australian hours", "aest", "aedt",
    "awst", "sydney hours", "au business hours", "morning shift"];
  for (let i = 0; i < au.length; i++) if (low.indexOf(au[i]) !== -1) return "AU";
  for (let i = 0; i < us.length; i++) if (low.indexOf(us[i]) !== -1) return "US";
  return null;
}

function detectEnglish(text) {
  const low = text.toLowerCase();
  if (/\b(near[- ]native|native)[^.\n]{0,40}\benglish\b/.test(low)) return "native";
  if (/\b(excellent|fluent|strong|great|professional)[^.\n]{0,40}\benglish\b/.test(low)) return "professional";
  if (/\benglish\b[^.\n]{0,40}\b(fluent|excellent|required|essential)/.test(low)) return "professional";
  return null;
}

function detectSeniority(text) {
  const lines = text.split(/\r?\n/).filter(function (l) { return l.trim() !== ""; });
  const title = (lines[0] || "").toLowerCase();
  if (/\b(senior|sr\.?|lead|principal|head of)\b/.test(title)) return "senior";
  if (/\b(junior|jr\.?|entry[- ]level|graduate|intern)\b/.test(title)) return "junior";
  let maxYears = 0;
  let m;
  RE_YEARS.lastIndex = 0;
  while ((m = RE_YEARS.exec(text)) !== null) maxYears = Math.max(maxYears, parseInt(m[1], 10));
  if (maxYears >= 6) return "senior";
  if (maxYears >= 3) return "mid";
  if (maxYears >= 1) return "junior";
  return "mid";
}

// nearest "N+ years" mention on the same line, by character distance
function yearsForSkill(line, pos) {
  let best = null, bestDist = Infinity, m;
  RE_YEARS.lastIndex = 0;
  while ((m = RE_YEARS.exec(line)) !== null) {
    const d = Math.abs(m.index - pos);
    if (d < bestDist) { bestDist = d; best = parseInt(m[1], 10); }
  }
  return bestDist <= 80 ? best : null;
}

function parseJD(text) {
  const mustMap = {}; // name -> years|null
  const niceMap = {};
  const lines = text.split(/\r?\n/);
  let section = null; // null | "req" | "nice"
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const line = raw.trim();
    if (line === "") continue;
    const bare = line.replace(/[:\s]+$/, "");
    if (RE_NICE_HEAD.test(bare)) { section = "nice"; continue; }
    if (RE_REQ_HEAD.test(bare)) { section = "req"; continue; }
    // any other short heading-looking line ends the current section
    if (/^[^-•*].{0,58}:$/.test(line) ) { section = null; }

    const hits = findSkillsInLine(line);
    if (hits.length === 0) continue;
    // section context outranks inline cues (a "(big advantage)" aside must not
    // demote a bullet that sits under Requirements)
    let isMust;
    if (section === "nice") isMust = false;
    else if (section === "req") isMust = true;
    else if (RE_NICE_CUE.test(line) && !RE_MUST_CUE.test(line)) isMust = false;
    else isMust = RE_MUST_CUE.test(line);
    hits.forEach(function (h) {
      const yrs = yearsForSkill(line, h.pos);
      if (isMust) {
        if (!(h.skill in mustMap) || (yrs && !mustMap[h.skill])) mustMap[h.skill] = yrs || mustMap[h.skill] || null;
      } else if (!(h.skill in mustMap)) {
        if (!(h.skill in niceMap) || yrs) niceMap[h.skill] = yrs || niceMap[h.skill] || null;
      }
    });
  }
  // must-have wins over nice-to-have duplicates
  Object.keys(mustMap).forEach(function (k) { delete niceMap[k]; });
  return {
    must: Object.keys(mustMap).map(function (k) { return { name: k, years: mustMap[k] }; }),
    nice: Object.keys(niceMap).map(function (k) { return { name: k, years: niceMap[k] }; }),
    seniority: detectSeniority(text),
    hours: detectHours(text),
    english: detectEnglish(text)
  };
}

/* =========================================================
   Seed talent pool — 14 PH-based candidates
   ========================================================= */
const SEED_VERSION = 1;
const LS_POOL = "nvt.talentmatch.pool";
const LS_VER  = "nvt.talentmatch.seedVersion";

function sk(name, years) { return { name: name, years: years }; }

const SEED_CANDIDATES = [
  { id: "c1", name: "Miguel Santos", title: "Senior Frontend Developer", years: 7, rate: 2600,
    shift: "US", english: "Native-like",
    bio: "Built trading dashboards for a Singapore fintech; obsessive about clean component APIs.",
    skills: [sk("JavaScript", 7), sk("TypeScript", 5), sk("React", 6), sk("Next.js", 3),
             sk("Node.js", 4), sk("REST APIs", 5), sk("Git", 7), sk("CI/CD", 3), sk("HTML/CSS", 7)] },
  { id: "c2", name: "Angelica Reyes", title: "Full-stack Developer", years: 5, rate: 2200,
    shift: "flex", english: "Professional",
    bio: "Shipped three SaaS MVPs end to end; equally happy in React or Postgres.",
    skills: [sk("JavaScript", 5), sk("React", 4), sk("Node.js", 5), sk("REST APIs", 4),
             sk("PostgreSQL", 4), sk("AWS", 3), sk("Docker", 2), sk("Git", 5)] },
  { id: "c3", name: "Joshua Dela Cruz", title: "Backend Developer", years: 4, rate: 1900,
    shift: "US", english: "Professional",
    bio: "Python/Django specialist who has scaled APIs to 2M requests a day.",
    skills: [sk("Python", 4), sk("Django", 3), sk("PostgreSQL", 4), sk("Redis", 2),
             sk("Docker", 3), sk("AWS", 2), sk("Git", 4)] },
  { id: "c4", name: "Patricia Lim", title: "QA Automation Engineer", years: 6, rate: 1800,
    shift: "flex", english: "Professional",
    bio: "Turned a 3-day manual regression suite into a 40-minute Playwright pipeline.",
    skills: [sk("QA Testing", 6), sk("Selenium", 5), sk("Playwright", 2), sk("Cypress", 3),
             sk("JavaScript", 4), sk("Git", 6), sk("CI/CD", 4)] },
  { id: "c5", name: "Carlo Mendoza", title: "WordPress / PHP Developer", years: 8, rate: 1700,
    shift: "AU", english: "Conversational",
    bio: "Maintains 30+ WooCommerce stores for AU agencies; deep plugin surgery skills.",
    skills: [sk("PHP", 8), sk("WordPress", 7), sk("Laravel", 4), sk("MySQL", 8),
             sk("JavaScript", 5), sk("HTML/CSS", 8)] },
  { id: "c6", name: "Rina Villanueva", title: "Junior React Developer", years: 2, rate: 1100,
    shift: "US", english: "Professional",
    bio: "Bootcamp standout, hungry to grow; strong fundamentals and fast learner.",
    skills: [sk("JavaScript", 2), sk("React", 2), sk("HTML/CSS", 2), sk("Git", 2), sk("Tailwind CSS", 1)] },
  { id: "c7", name: "Grace Aquino", title: "Senior Bookkeeper (AU clients)", years: 9, rate: 1600,
    shift: "AU", english: "Professional",
    bio: "Xero-certified; ran the books for 12 AU trades businesses simultaneously.",
    skills: [sk("Bookkeeping", 9), sk("Xero", 7), sk("BAS", 6), sk("Payroll", 6),
             sk("Bank Reconciliation", 9), sk("Accounts Payable", 8), sk("Excel", 9), sk("Dext", 4)] },
  { id: "c8", name: "Daniel Ocampo", title: "Accountant", years: 6, rate: 1500,
    shift: "US", english: "Professional",
    bio: "CPA supporting two US e-commerce brands with month-end close and reporting.",
    skills: [sk("Accounting", 6), sk("QuickBooks", 5), sk("Financial Reporting", 5),
             sk("Excel", 6), sk("Accounts Receivable", 4), sk("Tax Preparation", 3)] },
  { id: "c9", name: "Maricel Bautista", title: "Bookkeeper", years: 4, rate: 1200,
    shift: "AU", english: "Conversational",
    bio: "Reliable daily-books bookkeeper for small AU cafes and retail shops.",
    skills: [sk("Bookkeeping", 4), sk("Xero", 3), sk("MYOB", 2), sk("Invoicing", 4),
             sk("Bank Reconciliation", 4), sk("Excel", 5), sk("Data Entry", 6)] },
  { id: "c10", name: "Kevin Navarro", title: "Payroll Specialist", years: 5, rate: 1300,
    shift: "flex", english: "Professional",
    bio: "Processes payroll for 400+ heads across PH, AU and US entities.",
    skills: [sk("Payroll", 5), sk("QuickBooks", 4), sk("Excel", 5), sk("Data Entry", 5), sk("Admin Support", 3)] },
  { id: "c11", name: "Jasmine Torres", title: "Customer Support Team Lead", years: 7, rate: 1500,
    shift: "US", english: "Native-like",
    bio: "Led a 12-agent pod for a US SaaS; drove CSAT from 88% to 96% in a year.",
    skills: [sk("Customer Support", 7), sk("Zendesk", 6), sk("Team Leadership", 4),
             sk("Live Chat", 7), sk("Email Support", 7), sk("Intercom", 3), sk("CRM", 5)] },
  { id: "c12", name: "Mark Villegas", title: "Technical Support Representative", years: 3, rate: 1000,
    shift: "US", english: "Professional",
    bio: "Patient troubleshooter; handles 60+ tickets a day without dropping quality.",
    skills: [sk("Customer Support", 3), sk("Intercom", 2), sk("Zendesk", 2),
             sk("Live Chat", 3), sk("Email Support", 3)] },
  { id: "c13", name: "Sofia Ramos", title: "Digital Marketing Specialist", years: 5, rate: 1400,
    shift: "flex", english: "Professional",
    bio: "Runs full-funnel campaigns; cut a client cost-per-lead by 40%.",
    skills: [sk("SEO", 5), sk("Google Ads", 4), sk("Facebook Ads", 4), sk("Copywriting", 5),
             sk("Email Marketing", 3), sk("Canva", 5), sk("Social Media", 5)] },
  { id: "c14", name: "Paolo Garcia", title: "E-commerce Virtual Assistant", years: 4, rate: 1100,
    shift: "AU", english: "Conversational",
    bio: "Keeps two AU Shopify stores running: orders, listings, customer emails.",
    skills: [sk("Shopify", 4), sk("Customer Support", 4), sk("Data Entry", 4),
             sk("Canva", 3), sk("Social Media", 3), sk("Email Support", 4)] }
];

/* =========================================================
   Ranking engine — weighted transparent score (0–100)
   Weights: must 50, nice 20, seniority 15, hours 10, english 5
   ========================================================= */
const WEIGHTS = { must: 50, nice: 20, seniority: 15, hours: 10, english: 5 };
const ENGLISH_RANK = { "Conversational": 1, "Professional": 2, "Native-like": 3 };

function candidateSeniority(years) {
  if (years >= 6) return "senior";
  if (years >= 3) return "mid";
  return "junior";
}
function seniorityFit(required, candYears) {
  if (!required) return 1;
  const order = ["junior", "mid", "senior"];
  const diff = Math.abs(order.indexOf(required) - order.indexOf(candidateSeniority(candYears)));
  return diff === 0 ? 1 : (diff === 1 ? 0.5 : 0);
}
function hoursFit(required, avail) {
  if (!required) return 1;
  return (avail === "flex" || avail === required) ? 1 : 0;
}
function englishFit(required, level) {
  if (!required) return 1;
  const need = required === "native" ? 3 : 2;
  const have = ENGLISH_RANK[level] || 1;
  if (have >= need) return 1;
  return have === need - 1 ? 0.5 : 0;
}

// per-skill credit: 1 full, 0.5 partial (has skill but < required years), 0 missing
function skillCredit(req, candSkills) {
  const hit = candSkills.find(function (s) { return normSkill(s.name) === req.name; });
  if (!hit) return { credit: 0, status: "missing" };
  if (req.years && Number(hit.years || 0) < req.years) {
    return { credit: 0.5, status: "partial", candYears: Number(hit.years || 0) };
  }
  return { credit: 1, status: "full", candYears: Number(hit.years || 0) };
}

function scoreCandidate(cand, parsed) {
  const mustDetail = parsed.must.map(function (req) {
    const r = skillCredit(req, cand.skills);
    return { name: req.name, years: req.years, status: r.status, credit: r.credit, candYears: r.candYears };
  });
  const niceDetail = parsed.nice.map(function (req) {
    const r = skillCredit(req, cand.skills);
    return { name: req.name, years: req.years, status: r.status === "missing" ? "missing" : "full", credit: r.credit > 0 ? 1 : 0 };
  });
  const niceCov = niceDetail.length
    ? niceDetail.reduce(function (a, d) { return a + d.credit; }, 0) / niceDetail.length : 0;
  // if the JD produced zero must-haves, fall back to overall detected-skill coverage
  const mustCov = mustDetail.length
    ? mustDetail.reduce(function (a, d) { return a + d.credit; }, 0) / mustDetail.length
    : niceCov;
  const senFit = seniorityFit(parsed.seniority, cand.years);
  const hrsFit = hoursFit(parsed.hours, cand.shift);
  const engFit = englishFit(parsed.english, cand.english);
  const parts = {
    must: mustCov * WEIGHTS.must,
    nice: niceCov * WEIGHTS.nice,
    seniority: senFit * WEIGHTS.seniority,
    hours: hrsFit * WEIGHTS.hours,
    english: engFit * WEIGHTS.english
  };
  const total = Math.round(parts.must + parts.nice + parts.seniority + parts.hours + parts.english);
  return {
    candidate: cand,
    total: total,
    parts: parts,
    mustDetail: mustDetail,
    niceDetail: niceDetail,
    fits: { seniority: senFit, hours: hrsFit, english: engFit }
  };
}

function rankPool(pool, parsed) {
  return pool.map(function (c) { return scoreCandidate(c, parsed); })
    .sort(function (a, b) {
      return b.total - a.total || b.parts.must - a.parts.must ||
        a.candidate.rate - b.candidate.rate || a.candidate.name.localeCompare(b.candidate.name);
    });
}

/* =========================================================
   Storage
   ========================================================= */
function loadPool() {
  try {
    if (Number(localStorage.getItem(LS_VER)) !== SEED_VERSION) throw new Error("reseed");
    const raw = JSON.parse(localStorage.getItem(LS_POOL));
    if (!Array.isArray(raw) || raw.length === 0) throw new Error("empty");
    return raw;
  } catch (e) {
    const fresh = JSON.parse(JSON.stringify(SEED_CANDIDATES));
    localStorage.setItem(LS_POOL, JSON.stringify(fresh));
    localStorage.setItem(LS_VER, String(SEED_VERSION));
    return fresh;
  }
}
function savePool(pool) {
  localStorage.setItem(LS_POOL, JSON.stringify(pool));
}
function resetDemoData() {
  Object.keys(localStorage)
    .filter(function (k) { return k.indexOf("nvt.talentmatch.") === 0; })
    .forEach(function (k) { localStorage.removeItem(k); });
  location.reload();
}

/* =========================================================
   CSV — export / import
   header: name,title,years,rate,shift,english,bio,skills
   skills field: Skill:years|Skill:years
   ========================================================= */
const CSV_HEADER = ["name", "title", "years", "rate", "shift", "english", "bio", "skills"];

function csvField(v) {
  const s = String(v == null ? "" : v);
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
function poolToCSV(pool) {
  const rows = [CSV_HEADER.join(",")];
  pool.forEach(function (c) {
    const skills = c.skills.map(function (s) { return s.name + ":" + s.years; }).join("|");
    rows.push([c.name, c.title, c.years, c.rate, c.shift, c.english, c.bio, skills]
      .map(csvField).join(","));
  });
  return rows.join("\r\n");
}
// tolerant CSV parser (quotes, escaped quotes, newlines inside quotes)
function parseCSV(text) {
  const rows = [];
  let row = [], field = "", inQ = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQ) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQ = false;
      } else field += ch;
    } else if (ch === '"') {
      inQ = true;
    } else if (ch === ",") {
      row.push(field); field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field);
  if (row.length > 1 || row[0] !== "") rows.push(row);
  return rows;
}
function csvToCandidates(text) {
  const rows = parseCSV(text);
  if (rows.length < 2) throw new Error("CSV needs a header row plus at least one data row.");
  const header = rows[0].map(function (h) { return h.trim().toLowerCase(); });
  const idx = {};
  CSV_HEADER.forEach(function (h) { idx[h] = header.indexOf(h); });
  const missing = CSV_HEADER.filter(function (h) { return idx[h] === -1; });
  if (missing.length) throw new Error("Missing column(s): " + missing.join(", "));
  const out = [];
  const shifts = { au: "AU", us: "US", flex: "flex", flexible: "flex" };
  const englishes = { conversational: "Conversational", professional: "Professional", "native-like": "Native-like", native: "Native-like" };
  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const name = (row[idx.name] || "").trim();
    if (!name) throw new Error("Row " + (r + 1) + ": name is required.");
    const years = Number(row[idx.years]);
    const rate = Number(row[idx.rate]);
    if (!isFinite(years) || years < 0) throw new Error("Row " + (r + 1) + ": bad years value.");
    if (!isFinite(rate) || rate < 0) throw new Error("Row " + (r + 1) + ": bad rate value.");
    const shift = shifts[(row[idx.shift] || "").trim().toLowerCase()];
    if (!shift) throw new Error("Row " + (r + 1) + ": shift must be AU, US or flex.");
    const english = englishes[(row[idx.english] || "").trim().toLowerCase()];
    if (!english) throw new Error("Row " + (r + 1) + ": english must be Conversational, Professional or Native-like.");
    const skills = (row[idx.skills] || "").split("|")
      .map(function (p) { return p.trim(); })
      .filter(function (p) { return p !== ""; })
      .map(function (p) {
        const m = p.match(/^(.*?):\s*(\d+(?:\.\d+)?)$/);
        return m ? sk(m[1].trim(), Number(m[2])) : sk(p, 0);
      });
    if (skills.length === 0) throw new Error("Row " + (r + 1) + ": at least one skill is required.");
    out.push({
      id: "c" + Date.now() + "_" + r,
      name: name.slice(0, 60),
      title: (row[idx.title] || "").trim().slice(0, 80),
      years: Math.min(40, Math.round(years)),
      rate: Math.min(20000, Math.round(rate)),
      shift: shift, english: english,
      bio: (row[idx.bio] || "").trim().slice(0, 140),
      skills: skills
    });
  }
  return out;
}

/* =========================================================
   UI
   ========================================================= */
const CAT_META = [
  { key: "must",      label: "Must-haves",    color: "var(--s1)" },
  { key: "nice",      label: "Nice-to-haves", color: "var(--s2)" },
  { key: "seniority", label: "Seniority",     color: "var(--s3)" },
  { key: "hours",     label: "Hours",         color: "var(--s4)" },
  { key: "english",   label: "English",       color: "var(--s5)" }
];
const SHIFT_LABEL = { AU: "AU hours", US: "US hours", flex: "Flexible" };
const SENIORITY_LABEL = { junior: "Junior", mid: "Mid-level", senior: "Senior" };

let pool = [];
let parsed = null;     // parsed JD currently driving the ranking (chips edit this)
let expandedId = null; // rank-table row expanded inline
let editingId = null;  // candidate id being edited in the modal

function $(id) { return document.getElementById(id); }
function money(n) { return "$" + Number(n).toLocaleString("en-US"); }

/* ---------- chips ---------- */
function renderChips() {
  const mustEl = $("mustChips"), niceEl = $("niceChips"), profEl = $("profileChips");
  mustEl.innerHTML = parsed.must.length
    ? parsed.must.map(function (s) {
        return '<span class="chip must"><span>' + esc(s.name) + "</span>" +
          (s.years ? '<span class="chip-years">' + s.years + "y+</span>" : "") +
          '<button class="chip-x" data-act="rm-must" data-name="' + esc(s.name) +
          '" aria-label="Remove must-have ' + esc(s.name) + '">&times;</button></span>';
      }).join("")
    : '<span class="none-note">None detected</span>';
  niceEl.innerHTML = parsed.nice.length
    ? parsed.nice.map(function (s) {
        return '<span class="chip nice"><button class="chip-promote" data-act="promote" data-name="' +
          esc(s.name) + '" title="Promote to must-have">' + esc(s.name) + "</button>" +
          '<button class="chip-x" data-act="rm-nice" data-name="' + esc(s.name) +
          '" aria-label="Remove nice-to-have ' + esc(s.name) + '">&times;</button></span>';
      }).join("")
    : '<span class="none-note">None detected</span>';
  const prof = [];
  if (parsed.seniority) {
    prof.push('<span class="chip plain"><span><span class="chip-label-strong">Seniority:</span> ' +
      esc(SENIORITY_LABEL[parsed.seniority]) + '</span><button class="chip-x" data-act="rm-seniority" aria-label="Remove seniority requirement">&times;</button></span>');
  }
  if (parsed.hours) {
    prof.push('<span class="chip plain"><span><span class="chip-label-strong">Hours:</span> ' +
      esc(SHIFT_LABEL[parsed.hours]) + '</span><button class="chip-x" data-act="rm-hours" aria-label="Remove hours requirement">&times;</button></span>');
  }
  if (parsed.english) {
    prof.push('<span class="chip plain"><span><span class="chip-label-strong">English:</span> ' +
      (parsed.english === "native" ? "Native-like" : "Professional") +
      '+</span><button class="chip-x" data-act="rm-english" aria-label="Remove English requirement">&times;</button></span>');
  }
  profEl.innerHTML = prof.length ? prof.join("") : '<span class="none-note">No seniority, hours or English requirement detected</span>';
  $("noMustBanner").classList.toggle("hidden", parsed.must.length > 0);
}

function onChipClick(e) {
  const btn = e.target.closest("[data-act]");
  if (!btn || !parsed) return;
  const act = btn.dataset.act, name = btn.dataset.name;
  if (act === "rm-must") parsed.must = parsed.must.filter(function (s) { return s.name !== name; });
  else if (act === "rm-nice") parsed.nice = parsed.nice.filter(function (s) { return s.name !== name; });
  else if (act === "promote") {
    const i = parsed.nice.findIndex(function (s) { return s.name === name; });
    if (i !== -1) { parsed.must.push(parsed.nice[i]); parsed.nice.splice(i, 1); }
  }
  else if (act === "rm-seniority") parsed.seniority = null;
  else if (act === "rm-hours") parsed.hours = null;
  else if (act === "rm-english") parsed.english = null;
  renderChips();
  renderResults();
}

/* ---------- score visuals ---------- */
function scorebarsHTML(parts) {
  return '<div class="scorebars">' + CAT_META.map(function (c) {
    const w = WEIGHTS[c.key];
    const v = parts[c.key];
    const pct = Math.max(0, Math.min(100, (v / w) * 100));
    return '<div class="scorebar-row"><span class="scorebar-label">' + c.label + "</span>" +
      '<span class="scorebar-track"><span class="scorebar-fill" style="width:' + pct.toFixed(0) +
      "%;background:" + c.color + '"></span></span>' +
      '<span class="scorebar-val">' + (Math.round(v * 10) / 10) + "/" + w + "</span></div>";
  }).join("") + "</div>";
}
function ringHTML(total) {
  const r = 26, c = 2 * Math.PI * r;
  const filled = (Math.max(0, Math.min(100, total)) / 100) * c;
  return '<div class="podium-ring" aria-label="Match score ' + total + ' percent">' +
    '<svg width="64" height="64" viewBox="0 0 64 64">' +
    '<circle cx="32" cy="32" r="' + r + '" fill="none" stroke="var(--grid)" stroke-width="6"/>' +
    '<circle cx="32" cy="32" r="' + r + '" fill="none" stroke="var(--accent)" stroke-width="6" stroke-linecap="round" ' +
    'stroke-dasharray="' + filled.toFixed(1) + " " + c.toFixed(1) + '" transform="rotate(-90 32 32)"/>' +
    '</svg><span class="ring-num">' + total + "%</span></div>";
}

function whyListHTML(entry) {
  const full = entry.mustDetail.filter(function (d) { return d.status === "full"; });
  const part = entry.mustDetail.filter(function (d) { return d.status === "partial"; });
  const niceHit = entry.niceDetail.filter(function (d) { return d.status === "full"; });
  const li = [];
  if (full.length) {
    li.push("Must-haves covered (" + full.length + "/" + entry.mustDetail.length + "): " +
      full.map(function (d) { return esc(d.name); }).join(", "));
  }
  part.forEach(function (d) {
    li.push(esc(d.name) + ": " + d.candYears + "y vs " + d.years + "y+ asked — partial credit");
  });
  if (niceHit.length) {
    li.push("Nice-to-haves: " + niceHit.map(function (d) { return esc(d.name); }).join(", "));
  }
  if (parsed.seniority) {
    const cs = candidateSeniority(entry.candidate.years);
    li.push(entry.fits.seniority === 1
      ? "Seniority fits — " + esc(SENIORITY_LABEL[cs]) + " (" + entry.candidate.years + "y)"
      : esc(SENIORITY_LABEL[cs]) + " vs " + esc(SENIORITY_LABEL[parsed.seniority]) + " asked");
  }
  if (parsed.hours) {
    li.push(entry.fits.hours
      ? "Available for " + esc(SHIFT_LABEL[parsed.hours])
      : "Not available for " + esc(SHIFT_LABEL[parsed.hours]) + " (" + esc(SHIFT_LABEL[entry.candidate.shift]) + " only)");
  }
  if (parsed.english) {
    li.push("English: " + esc(entry.candidate.english) +
      (entry.fits.english === 1 ? " — meets the bar" : " — below the bar"));
  }
  if (!li.length) li.push("No requirement signals to compare — check the chips above.");
  return '<ul class="why-list">' + li.map(function (t) { return "<li>" + t + "</li>"; }).join("") + "</ul>";
}
function gapsHTML(entry) {
  if (!entry.mustDetail.length) {
    return '<div class="gaps-line"><span class="dot warn-dot" aria-hidden="true"></span><span>No must-haves defined for this JD.</span></div>';
  }
  const miss = entry.mustDetail.filter(function (d) { return d.status === "missing"; });
  if (!miss.length) {
    return '<div class="gaps-line ok"><span class="dot good-dot" aria-hidden="true"></span><span>No must-have gaps.</span></div>';
  }
  return '<div class="gaps-line"><span class="dot warn-dot" aria-hidden="true"></span><span><strong>Gaps:</strong> missing ' +
    miss.map(function (d) { return esc(d.name); }).join(", ") + "</span></div>";
}

/* ---------- results ---------- */
function renderResults() {
  const ranked = rankPool(pool, parsed);
  const noStrong = !ranked.length || ranked[0].total <= 30;
  $("resultsSection").classList.remove("hidden");
  $("noMatchBanner").classList.toggle("hidden", !noStrong);

  const podium = $("podium");
  if (noStrong) {
    podium.innerHTML = "";
  } else {
    podium.innerHTML = ranked.slice(0, 3).map(function (entry, i) {
      const c = entry.candidate;
      return '<article class="podium-card rank-' + (i + 1) + '">' +
        '<div class="podium-top"><span class="rank-badge">' + (i + 1) + "</span>" +
        '<div><div class="podium-name">' + esc(c.name) + '</div><div class="podium-title">' + esc(c.title) + "</div></div>" +
        ringHTML(entry.total) + "</div>" +
        '<div class="podium-meta"><span>' + money(c.rate) + "/mo</span><span>" + esc(SHIFT_LABEL[c.shift]) +
        "</span><span>" + esc(c.english) + " English</span></div>" +
        scorebarsHTML(entry.parts) + whyListHTML(entry) + gapsHTML(entry) +
        "</article>";
    }).join("");
  }

  const mustTotal = parsed.must.length;
  $("rankBody").innerHTML = ranked.map(function (entry, i) {
    const c = entry.candidate;
    const mustGot = entry.mustDetail.reduce(function (a, d) { return a + d.credit; }, 0);
    const mustCell = mustTotal ? (Math.round(mustGot * 10) / 10) + "/" + mustTotal : "—";
    const open = expandedId === c.id;
    const shiftCls = !parsed.hours ? "shift-miss" : (entry.fits.hours ? "shift-ok" : "shift-miss");
    let html = '<tr class="rank-row" data-id="' + esc(c.id) + '" aria-expanded="' + open + '" tabindex="0">' +
      '<td class="num">' + (i + 1) + "</td>" +
      '<td class="cand-cell"><div class="cand-name">' + esc(c.name) + '</div><div class="cand-title">' + esc(c.title) + "</div></td>" +
      '<td class="num"><span class="score-cell"><span class="score-mini-track"><span class="score-mini-fill" style="width:' +
      entry.total + '%"></span></span><span class="score-pct">' + entry.total + "%</span></span></td>" +
      '<td class="num">' + mustCell + "</td>" +
      '<td class="num">' + money(c.rate) + "</td>" +
      '<td><span class="' + shiftCls + '">' + esc(SHIFT_LABEL[c.shift]) + "</span></td></tr>";
    if (open) {
      html += '<tr class="detail-row"><td colspan="6"><div class="detail-grid">' +
        "<div><h4>Score breakdown</h4>" + scorebarsHTML(entry.parts) + "</div>" +
        "<div><h4>Why " + esc(c.name.split(" ")[0]) + " ranks here</h4>" + whyListHTML(entry) + gapsHTML(entry) + "</div>" +
        "</div></td></tr>";
    }
    return html;
  }).join("");
}

function onRankClick(e) {
  const row = e.target.closest(".rank-row");
  if (!row) return;
  expandedId = expandedId === row.dataset.id ? null : row.dataset.id;
  renderResults();
}

/* ---------- talent pool table ---------- */
function renderPool() {
  const q = $("poolSearch").value.trim().toLowerCase();
  const list = pool.filter(function (c) {
    if (!q) return true;
    const hay = (c.name + " " + c.title + " " + c.skills.map(function (s) { return s.name; }).join(" ")).toLowerCase();
    return hay.indexOf(q) !== -1;
  });
  $("poolCount").textContent = pool.length + " candidates" + (q ? " · " + list.length + " shown" : "");
  $("poolBody").innerHTML = list.length ? list.map(function (c) {
    return "<tr>" +
      '<td class="cand-cell"><div class="cand-name">' + esc(c.name) + '</div><div class="cand-title">' + esc(c.title) + "</div>" +
      (c.bio ? '<div class="pool-bio">' + esc(c.bio) + "</div>" : "") + "</td>" +
      '<td class="num">' + c.years + "</td>" +
      '<td><div class="skill-tags">' + c.skills.map(function (s) {
        return '<span class="skill-tag">' + esc(s.name) + ' <span class="yrs">' + s.years + "y</span></span>";
      }).join("") + "</div></td>" +
      '<td class="num">' + money(c.rate) + "</td>" +
      "<td>" + esc(SHIFT_LABEL[c.shift]) + "</td>" +
      "<td>" + esc(c.english) + "</td>" +
      '<td class="num"><span class="row-actions">' +
      '<button class="link-btn" data-act="edit" data-id="' + esc(c.id) + '">Edit</button>' +
      '<button class="link-btn danger" data-act="del" data-id="' + esc(c.id) + '">Delete</button>' +
      "</span></td></tr>";
  }).join("") : '<tr><td colspan="7"><span class="none-note">No candidates match your search.</span></td></tr>';
}

function onPoolClick(e) {
  const btn = e.target.closest("[data-act]");
  if (!btn) return;
  const id = btn.dataset.id;
  if (btn.dataset.act === "edit") openCandidateModal(id);
  else if (btn.dataset.act === "del") {
    const c = pool.find(function (x) { return x.id === id; });
    if (c && confirm("Remove " + c.name + " from the talent pool?")) {
      pool = pool.filter(function (x) { return x.id !== id; });
      savePool(pool);
      afterPoolChange();
    }
  }
}

function afterPoolChange() {
  renderPool();
  if (parsed) renderResults();
}

/* ---------- candidate modal ---------- */
function ensureSkillDatalist() {
  if ($("skillList")) return;
  const dl = document.createElement("datalist");
  dl.id = "skillList";
  SKILLS.forEach(function (s) {
    const o = document.createElement("option");
    o.value = s.name;
    dl.appendChild(o);
  });
  document.body.appendChild(dl);
}
function addSkillRowEl(name, years) {
  const div = document.createElement("div");
  div.className = "skill-row";
  const nameIn = document.createElement("input");
  nameIn.type = "text"; nameIn.className = "sr-name"; nameIn.placeholder = "Skill";
  nameIn.maxLength = 40; nameIn.setAttribute("list", "skillList");
  nameIn.value = name || "";
  const yrsIn = document.createElement("input");
  yrsIn.type = "number"; yrsIn.className = "sr-years"; yrsIn.placeholder = "Years";
  yrsIn.min = "0"; yrsIn.max = "40"; yrsIn.step = "1";
  yrsIn.value = years != null ? years : "";
  const rm = document.createElement("button");
  rm.type = "button"; rm.className = "icon-btn"; rm.setAttribute("aria-label", "Remove skill");
  rm.innerHTML = "&times;";
  rm.addEventListener("click", function () { div.remove(); });
  div.appendChild(nameIn); div.appendChild(yrsIn); div.appendChild(rm);
  $("skillRows").appendChild(div);
}
function openCandidateModal(id) {
  ensureSkillDatalist();
  editingId = id || null;
  const c = id ? pool.find(function (x) { return x.id === id; }) : null;
  $("candidateModalTitle").textContent = c ? "Edit candidate" : "Add candidate";
  $("fName").value = c ? c.name : "";
  $("fTitle").value = c ? c.title : "";
  $("fYears").value = c ? c.years : "";
  $("fRate").value = c ? c.rate : "";
  $("fShift").value = c ? c.shift : "AU";
  $("fEnglish").value = c ? c.english : "Professional";
  $("fBio").value = c ? c.bio : "";
  $("skillRows").innerHTML = "";
  (c ? c.skills : [null, null, null]).forEach(function (s) {
    addSkillRowEl(s ? s.name : "", s ? s.years : null);
  });
  $("formError").classList.add("hidden");
  $("candidateOverlay").classList.remove("hidden");
  $("fName").focus();
}
function closeCandidateModal() { $("candidateOverlay").classList.add("hidden"); }
function saveCandidate(e) {
  e.preventDefault();
  const err = $("formError");
  const skills = [];
  $("skillRows").querySelectorAll(".skill-row").forEach(function (row) {
    const n = row.querySelector(".sr-name").value.trim();
    const y = Number(row.querySelector(".sr-years").value);
    if (n) skills.push(sk(n.slice(0, 40), isFinite(y) && y >= 0 ? Math.min(40, y) : 0));
  });
  if (!skills.length) {
    err.textContent = "Add at least one skill.";
    err.classList.remove("hidden");
    return;
  }
  const cand = {
    id: editingId || ("c" + Date.now()),
    name: $("fName").value.trim().slice(0, 60),
    title: $("fTitle").value.trim().slice(0, 80),
    years: Math.min(40, Math.max(0, Math.round(Number($("fYears").value) || 0))),
    rate: Math.min(20000, Math.max(0, Math.round(Number($("fRate").value) || 0))),
    shift: $("fShift").value,
    english: $("fEnglish").value,
    bio: $("fBio").value.trim().slice(0, 140),
    skills: skills
  };
  if (!cand.name || !cand.title) {
    err.textContent = "Name and title are required.";
    err.classList.remove("hidden");
    return;
  }
  const i = pool.findIndex(function (x) { return x.id === cand.id; });
  if (i === -1) pool.push(cand); else pool[i] = cand;
  savePool(pool);
  closeCandidateModal();
  afterPoolChange();
}

/* ---------- CSV import / export ---------- */
function exportCSV() {
  const blob = new Blob([poolToCSV(pool)], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "nvt-talent-pool.csv";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(function () { URL.revokeObjectURL(a.href); }, 500);
}
function openImportModal() {
  $("importFile").value = "";
  $("importError").classList.add("hidden");
  $("importOverlay").classList.remove("hidden");
}
function closeImportModal() { $("importOverlay").classList.add("hidden"); }
function runImport() {
  const err = $("importError");
  const file = $("importFile").files[0];
  if (!file) {
    err.textContent = "Choose a .csv file first.";
    err.classList.remove("hidden");
    return;
  }
  const reader = new FileReader();
  reader.onload = function () {
    try {
      const added = csvToCandidates(String(reader.result));
      pool = pool.concat(added);
      savePool(pool);
      closeImportModal();
      afterPoolChange();
      $("poolCount").textContent = pool.length + " candidates · " + added.length + " imported";
    } catch (ex) {
      err.textContent = "Import failed — " + ex.message;
      err.classList.remove("hidden");
    }
  };
  reader.onerror = function () {
    err.textContent = "Could not read that file.";
    err.classList.remove("hidden");
  };
  reader.readAsText(file);
}

/* ---------- match flow ---------- */
function runMatch() {
  const text = $("jdInput").value;
  if (!text.trim()) {
    $("jdNotice").textContent = "Paste a job description first — or load a sample from the dropdown.";
    return;
  }
  parsed = parseJD(text);
  expandedId = null;
  $("jdNotice").textContent = "Understood " + parsed.must.length + " must-have" + (parsed.must.length === 1 ? "" : "s") +
    " and " + parsed.nice.length + " nice-to-have" + (parsed.nice.length === 1 ? "" : "s") +
    " · ranked " + pool.length + " candidates instantly.";
  $("understoodCard").classList.remove("hidden");
  renderChips();
  renderResults();
  $("understoodCard").scrollIntoView({ behavior: "smooth", block: "start" });
}

/* ---------- init ---------- */
function init() {
  pool = loadPool();
  renderPool();

  $("themeToggle").addEventListener("click", function () {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    localStorage.setItem("nvt.theme", next);
  });
  $("sampleSelect").addEventListener("change", function () {
    const i = this.value;
    if (i === "") return;
    $("jdInput").value = SAMPLE_JDS[Number(i)].text;
    $("jdNotice").textContent = 'Loaded sample: "' + SAMPLE_JDS[Number(i)].label + '" — hit Match candidates.';
  });
  $("matchBtn").addEventListener("click", runMatch);
  $("understoodCard").addEventListener("click", onChipClick);
  $("rankBody").addEventListener("click", onRankClick);
  $("rankBody").addEventListener("keydown", function (e) {
    if ((e.key === "Enter" || e.key === " ") && e.target.classList.contains("rank-row")) {
      e.preventDefault();
      expandedId = expandedId === e.target.dataset.id ? null : e.target.dataset.id;
      renderResults();
    }
  });
  $("poolSearch").addEventListener("input", renderPool);
  $("poolBody").addEventListener("click", onPoolClick);
  $("addCandidateBtn").addEventListener("click", function () { openCandidateModal(null); });
  $("candidateClose").addEventListener("click", closeCandidateModal);
  $("candidateCancel").addEventListener("click", closeCandidateModal);
  $("candidateForm").addEventListener("submit", saveCandidate);
  $("addSkillRow").addEventListener("click", function () { addSkillRowEl("", null); });
  $("exportBtn").addEventListener("click", exportCSV);
  $("importBtn").addEventListener("click", openImportModal);
  $("importClose").addEventListener("click", closeImportModal);
  $("importCancel").addEventListener("click", closeImportModal);
  $("importConfirm").addEventListener("click", runImport);
  $("resetBtn").addEventListener("click", resetDemoData);
  [$("candidateOverlay"), $("importOverlay")].forEach(function (ov) {
    ov.addEventListener("mousedown", function (e) {
      if (e.target === ov) ov.classList.add("hidden");
    });
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      closeCandidateModal();
      closeImportModal();
    }
  });
}

if (typeof document !== "undefined" && typeof document.getElementById === "function" && document.getElementById("matchBtn")) {
  init();
} else if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", init);
}

/* node-only export so the scoring engine can be self-tested headlessly */
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    parseJD: parseJD, scoreCandidate: scoreCandidate, rankPool: rankPool,
    SKILLS: SKILLS, SEED_CANDIDATES: SEED_CANDIDATES, SAMPLE_JDS: SAMPLE_JDS,
    poolToCSV: poolToCSV, csvToCandidates: csvToCandidates, WEIGHTS: WEIGHTS
  };
}
