"use strict";
/* PulseHub — remote employee engagement micro-portal (concept demo)
   All state in localStorage under "nvt.pulsehub.*". Zero dependencies. */
(function () {
  const NS = "nvt.pulsehub.";
  const SEED_VERSION = 1;
  const DAY = 86400000;
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const CAT_ICONS = { "Teamwork": "\u{1F91D}", "Above & Beyond": "\u{1F680}", "Client Love": "\u{1F499}", "Great Idea": "\u{1F9E0}" };
  const TABS = ["pulse", "kudos", "celebrations", "feedback"];

  const $ = (sel, el) => (el || document).querySelector(sel);
  const $$ = (sel, el) => Array.from((el || document).querySelectorAll(sel));

  let state = null;
  let tip = null;
  let celebCache = { upcoming: [], recent: [] };

  /* ---------------- storage ---------------- */
  function load(key, fallback) {
    try {
      const raw = localStorage.getItem(NS + key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (e) { return fallback; }
  }
  function save(key, value) { localStorage.setItem(NS + key, JSON.stringify(value)); }

  /* ---------------- helpers ---------------- */
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
  ));
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  function startOfDay(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
  function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
  function mondayOf(d) { const x = startOfDay(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
  function dateKey(d) {
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function parseKey(k) { const p = k.split("-").map(Number); return new Date(p[0], p[1] - 1, p[2]); }
  function fmtShort(d) { return MONTHS[d.getMonth()] + " " + d.getDate(); }
  function ordinal(n) {
    const v = n % 100;
    if (v >= 11 && v <= 13) return n + "th";
    return n + (["th", "st", "nd", "rd"][n % 10] || "th");
  }
  function relTime(ts) {
    const s = Math.floor((Date.now() - ts) / 1000);
    if (s < 60) return "just now";
    const m = Math.floor(s / 60);
    if (m < 60) return m + "m ago";
    const h = Math.floor(m / 60);
    if (h < 24) return h + "h ago";
    const d = Math.floor(h / 24);
    if (d === 1) return "yesterday";
    if (d < 7) return d + "d ago";
    if (d < 35) return Math.floor(d / 7) + "w ago";
    return fmtShort(new Date(ts));
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------------- seed ---------------- */
  function seed() {
    const rnd = mulberry32(20260718);
    const today = startOfDay(new Date());
    const bd = (off) => {
      const d = addDays(today, off);
      return String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    };
    const joined = (off, yearsAgo) => {
      const d = addDays(today, off);
      d.setFullYear(d.getFullYear() - yearsAgo);
      return dateKey(d);
    };
    // Birthdays / join dates are computed relative to "today" so 2-3 events
    // always land inside the next 30 days and a couple in the past 14.
    const members = [
      { id: "m1",  name: "Maria Santos",     role: "Virtual Assistant", birthday: bd(6),    joined: joined(70, 5) },
      { id: "m2",  name: "Jose Dela Cruz",   role: "Bookkeeper",        birthday: bd(45),   joined: joined(-45, 2) },
      { id: "m3",  name: "Angelica Reyes",   role: "React Developer",   birthday: bd(18),   joined: joined(100, 2) },
      { id: "m4",  name: "Carlo Mendoza",    role: "QA Analyst",        birthday: bd(-60),  joined: joined(12, 4) },
      { id: "m5",  name: "Rowena Bautista",  role: "Support Lead",      birthday: bd(80),   joined: joined(-9, 3) },
      { id: "m6",  name: "Miguel Navarro",   role: "Virtual Assistant", birthday: bd(120),  joined: joined(-160, 3) },
      { id: "m7",  name: "Kristine Aquino",  role: "Bookkeeper",        birthday: bd(-100), joined: joined(140, 1) },
      { id: "m8",  name: "Paolo Garcia",     role: "React Developer",   birthday: bd(160),  joined: joined(-80, 6) },
      { id: "m9",  name: "Diane Villanueva", role: "QA Analyst",        birthday: bd(-140), joined: joined(50, 2) },
      { id: "m10", name: "Ramil Torres",     role: "Customer Support",  birthday: bd(-5),   joined: joined(-200, 2) }
    ];

    // ---- 12 weeks of pulse history (week key = that week's Monday) ----
    const curMon = mondayOf(today);
    const weekKeys = [];
    for (let i = 11; i >= 0; i--) weekKeys.push(dateKey(addDays(curMon, -7 * i)));
    // Team average wanders 3.2-4.4 with a visible dip around weeks 6-7.
    const wave = [3.8, 4.0, 4.2, 4.3, 4.1, 3.7, 3.5, 3.45, 3.6, 3.8, 4.0, 3.9];
    const offsets = [0.3, -0.2, 0.2, 0.1, 0.4, -0.3, 0, 0.2, -0.1, -0.4];
    const enpsBase = [9, 8, 10, 7, 9, 8, 8, 9, 8, 6];
    const curResponders = ["m1", "m3", "m4", "m5", "m7", "m9", "m10"]; // 7 of 10 this week
    const pulses = [];
    members.forEach((m, mi) => {
      weekKeys.forEach((wk, wi) => {
        if (m.id === "m4" && wi >= 9) return; // Carlo's last 3 weeks are scripted below
        if (wi === 11 ? curResponders.indexOf(m.id) === -1 : rnd() > 0.85) return;
        pulses.push({
          memberId: m.id,
          week: wk,
          mood: clamp(Math.round(wave[wi] + offsets[mi] + (rnd() - 0.5) * 0.9), 1, 5),
          enps: clamp(Math.round(enpsBase[mi] + (rnd() - 0.5) * 1.6), 0, 10),
          comment: "",
          ts: parseKey(wk).getTime() + 2 * DAY
        });
      });
    });
    // Carlo Mendoza: seeded burnout signal (4 -> 3 -> 2 over the last 3 weeks)
    [[9, 4, 6], [10, 3, 5], [11, 2, 4]].forEach(([wi, mood, enps]) => {
      pulses.push({ memberId: "m4", week: weekKeys[wi], mood, enps, comment: "", ts: parseKey(weekKeys[wi]).getTime() + 2 * DAY });
    });
    // Guard: make sure nobody else trips the burnout rules on first paint.
    const winKeys = [weekKeys[9], weekKeys[10], weekKeys[11]];
    members.forEach((m) => {
      if (m.id === "m4") return;
      const seq = winKeys
        .map((k) => pulses.find((p) => p.memberId === m.id && p.week === k))
        .filter(Boolean);
      if (!seq.length) return;
      const cur = seq.find((p) => p.week === weekKeys[11]);
      if (cur && cur.mood <= 2) cur.mood = 3;
      const last = seq[seq.length - 1];
      if (seq[0].mood - last.mood >= 1) last.mood = seq[0].mood;
    });

    // ---- Kudos (past ~3 weeks) ----
    const ago = (days, hours) => Date.now() - days * DAY - hours * 3600000;
    const kudos = [
      { from: "m5", to: "m1", category: "Client Love",    message: "Client on the 6 AM call said Maria is the most organized VA they've ever worked with. Agree completely!", ts: ago(0, 2) },
      { from: "m3", to: "m8", category: "Great Idea",     message: "The shared component library you started already saved us hours this sprint.", ts: ago(0, 5) },
      { from: "m1", to: "m7", category: "Teamwork",       message: "Kristine stayed late to help me reconcile the June invoices. Absolute lifesaver!", ts: ago(1, 3) },
      { from: "m9", to: "m3", category: "Above & Beyond", message: "Shipped the client dashboard fix at 11 PM so the AU team woke up to good news.", ts: ago(2, 6) },
      { from: "m2", to: "m5", category: "Teamwork",       message: "Covered my tickets while I was at my daughter's graduation. Salamat, Rowena!", ts: ago(3, 1) },
      { from: "m8", to: "m9", category: "Great Idea",     message: "Diane's regression checklist caught two bugs before UAT. So, so good.", ts: ago(4, 7) },
      { from: "m7", to: "m2", category: "Teamwork",       message: "Walked me through the new expense workflow twice with zero complaints.", ts: ago(5, 2) },
      { from: "m10", to: "m6", category: "Client Love",   message: "Client shout-out in the NPS survey: 'Miguel makes our mornings easier.'", ts: ago(6, 4) },
      { from: "m6", to: "m10", category: "Above & Beyond", message: "Took the graveyard shift swap without blinking. Legend.", ts: ago(8, 3) },
      { from: "m5", to: "m9", category: "Above & Beyond", message: "Ran the full smoke suite on release night AND wrote up the findings before logging off.", ts: ago(10, 5) },
      { from: "m1", to: "m3", category: "Client Love",    message: "The client demo went perfectly — they loved the new booking flow.", ts: ago(13, 2) },
      { from: "m4", to: "m8", category: "Teamwork",       message: "Paired with me on the flaky tests all afternoon. Appreciated it, pare.", ts: ago(16, 6) },
      { from: "m3", to: "m1", category: "Great Idea",     message: "The shared inbox labels mean no more missed client emails. Simple and brilliant.", ts: ago(19, 4) }
    ].map((k, i) => Object.assign({ id: "k" + (i + 1) }, k));

    // ---- Anonymous feedback ----
    const feedback = [
      { id: "f1", text: "Can we do a virtual team lunch once a month? I miss the kamustahan with everyone.", status: "New", ts: ago(1, 2) },
      { id: "f2", text: "More notice before schedule changes please — even 48 hours would help a lot with childcare.", status: "New", ts: ago(3, 5) },
      { id: "f3", text: "The Monday all-hands lands at 9 PM for night-shift folks. Could we rotate the time or record it?", status: "Actioned", ts: ago(8, 1) },
      { id: "f4", text: "A small budget for ergonomic chairs would go a long way. Long shifts are rough on a monobloc.", status: "Acknowledged", ts: ago(12, 4) }
    ];

    save("members", members);
    save("pulses", pulses);
    save("kudos", kudos);
    save("feedback", feedback);
    save("actingAs", "m1");
    save("seedVersion", SEED_VERSION);
  }

  /* ---------------- derived data ---------------- */
  function last12WeekKeys() {
    const cur = mondayOf(new Date());
    const keys = [];
    for (let i = 11; i >= 0; i--) keys.push(dateKey(addDays(cur, -7 * i)));
    return keys;
  }
  function weeklyStats(keys) {
    return keys.map((wk) => {
      const list = state.pulses.filter((p) => p.week === wk);
      const count = list.length;
      const avg = count ? list.reduce((s, p) => s + p.mood, 0) / count : null;
      return { week: wk, count, avg };
    });
  }
  function enpsScore() {
    const cur = mondayOf(new Date());
    const keys = [0, 1, 2, 3].map((i) => dateKey(addDays(cur, -7 * i)));
    const list = state.pulses.filter((p) => keys.indexOf(p.week) !== -1 && p.enps != null);
    if (!list.length) return null;
    let prom = 0, det = 0;
    for (const p of list) {
      if (p.enps >= 9) prom++;
      else if (p.enps <= 6) det++;
    }
    return Math.round(((prom - det) / list.length) * 100);
  }
  function burnoutSignals() {
    const curMon = mondayOf(new Date());
    const winKeys = [dateKey(addDays(curMon, -14)), dateKey(addDays(curMon, -7)), dateKey(curMon)];
    const out = [];
    for (const m of state.members) {
      const seq = winKeys
        .map((k) => state.pulses.find((p) => p.memberId === m.id && p.week === k))
        .filter(Boolean);
      const cur = seq.find((p) => p.week === winKeys[2]);
      const reasons = [];
      if (cur && cur.mood <= 2) reasons.push("rated mood " + cur.mood + "/5 this week");
      if (seq.length >= 2) {
        const drop = seq[0].mood - seq[seq.length - 1].mood;
        if (drop >= 1) reasons.push("mood dropped " + drop.toFixed(1) + " over the last 3 weeks");
      }
      if (reasons.length) out.push({ member: m, reasons });
    }
    return out;
  }
  function memberName(id) {
    const m = state.members.find((x) => x.id === id);
    return m ? m.name : "Former teammate";
  }

  /* ---------------- tooltip ---------------- */
  function showTip(html, cx, cy) {
    tip.innerHTML = html;
    tip.hidden = false;
    const r = tip.getBoundingClientRect();
    let left = cx + 14;
    if (left + r.width > window.innerWidth - 8) left = cx - r.width - 14;
    let top = cy - r.height - 12;
    if (top < 8) top = cy + 16;
    tip.style.left = Math.max(4, left) + "px";
    tip.style.top = top + "px";
  }
  function hideTip() { tip.hidden = true; }

  /* ---------------- Pulse tab ---------------- */
  function renderMoodChart() {
    const el = $("#mood-chart");
    const stats = weeklyStats(last12WeekKeys());
    const W = 720, H = 248, L = 30, R = 54, T = 14, B = 30;
    const iw = W - L - R, ih = H - T - B;
    const xAt = (i) => L + (i * iw) / (stats.length - 1);
    const yAt = (v) => T + ((5 - v) / 4) * ih;
    let gridLines = "", labels = "";
    for (let v = 1; v <= 5; v++) {
      gridLines += '<line x1="' + L + '" x2="' + (L + iw) + '" y1="' + yAt(v) + '" y2="' + yAt(v) +
        '" stroke="var(' + (v === 1 ? "--baseline" : "--grid") + ')" stroke-width="1"/>';
      labels += '<text class="ax" x="' + (L - 8) + '" y="' + (yAt(v) + 3.5) + '" text-anchor="end">' + v + "</text>";
    }
    stats.forEach((s, i) => {
      if ((stats.length - 1 - i) % 2 !== 0) return;
      labels += '<text class="ax" x="' + xAt(i) + '" y="' + (H - 8) + '" text-anchor="middle">' +
        fmtShort(parseKey(s.week)) + "</text>";
    });
    const pts = stats
      .map((s, i) => (s.avg === null ? null : { x: xAt(i), y: yAt(s.avg), s }))
      .filter(Boolean);
    const path = pts.map((p, i) => (i === 0 ? "M" : "L") + p.x.toFixed(1) + " " + p.y.toFixed(1)).join(" ");
    const last = pts[pts.length - 1];
    let lastBits = "";
    if (last) {
      lastBits = '<circle cx="' + last.x + '" cy="' + last.y + '" r="3.2" fill="var(--s1)"/>' +
        '<text class="dlabel" x="' + (last.x + 9) + '" y="' + (last.y + 4) + '">' + last.s.avg.toFixed(1) + "</text>";
    }
    el.innerHTML =
      '<svg class="chart" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Team average mood by week, last 12 weeks">' +
      gridLines + labels +
      '<line class="cross" x1="0" x2="0" y1="' + T + '" y2="' + (T + ih) + '" stroke="var(--baseline)" stroke-dasharray="3 3" visibility="hidden"/>' +
      (path ? '<path d="' + path + '" fill="none" stroke="var(--s1)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>' : "") +
      lastBits +
      '<circle class="focus-dot" r="3.5" fill="var(--s1)" stroke="var(--surface)" stroke-width="1.5" visibility="hidden"/>' +
      '<rect class="overlay" x="' + L + '" y="' + T + '" width="' + iw + '" height="' + ih + '" fill="transparent"/></svg>';

    const svg = $("svg", el);
    const cross = $(".cross", svg), dot = $(".focus-dot", svg), overlay = $(".overlay", svg);
    overlay.addEventListener("mousemove", (e) => {
      if (!pts.length) return;
      const rect = svg.getBoundingClientRect();
      const vx = ((e.clientX - rect.left) / rect.width) * W;
      let best = pts[0];
      for (const p of pts) if (Math.abs(p.x - vx) < Math.abs(best.x - vx)) best = p;
      cross.setAttribute("x1", best.x); cross.setAttribute("x2", best.x);
      cross.setAttribute("visibility", "visible");
      dot.setAttribute("cx", best.x); dot.setAttribute("cy", best.y);
      dot.setAttribute("visibility", "visible");
      const n = best.s.count;
      showTip("<strong>Week of " + fmtShort(parseKey(best.s.week)) + "</strong><br>Avg mood " +
        best.s.avg.toFixed(1) + " / 5 &middot; " + n + " response" + (n === 1 ? "" : "s"), e.clientX, e.clientY);
    });
    overlay.addEventListener("mouseleave", () => {
      cross.setAttribute("visibility", "hidden");
      dot.setAttribute("visibility", "hidden");
      hideTip();
    });
  }

  function renderTiles() {
    const el = $("#pulse-tiles");
    const stats = weeklyStats(last12WeekKeys());
    const cur = stats[stats.length - 1];
    const rate = Math.round((cur.count / state.members.length) * 100);
    const enps = enpsScore();
    const tile = (v, l, s) =>
      '<div class="tile"><div class="tile-v">' + v + '</div><div class="tile-l">' + l +
      '</div><div class="tile-s">' + s + "</div></div>";
    el.innerHTML =
      tile(cur.avg === null ? "&mdash;" : cur.avg.toFixed(1), "Avg mood this week", "out of 5") +
      tile(enps === null ? "&mdash;" : (enps > 0 ? "+" + enps : String(enps)), "eNPS", "promoters &minus; detractors, trailing 4 wks") +
      tile(rate + "%", "Response rate", cur.count + " of " + state.members.length + " this week");
  }

  function renderBurnout() {
    const el = $("#burnout-list");
    const sigs = burnoutSignals();
    if (!sigs.length) {
      el.innerHTML = '<p class="empty">\u{1F64C} No burnout signals this week. Keep an eye on the trend anyway.</p>';
      return;
    }
    el.innerHTML = sigs.map((s) =>
      '<div class="sig-item"><span class="sig-dot" aria-hidden="true"></span><div>' +
      "<div><strong>" + esc(s.member.name) + '</strong> <span class="sig-role">&middot; ' + esc(s.member.role) + "</span></div>" +
      '<div class="sig-reason">⚠️ Signal: ' + esc(s.reasons.join(" · ")) + "</div>" +
      '<div class="sig-note">&rarr; Check in with them this week — a quick 1-on-1 goes a long way.</div>' +
      "</div></div>").join("");
  }

  function prefillCheckin() {
    const wk = dateKey(mondayOf(new Date()));
    const p = state.pulses.find((x) => x.memberId === state.actingAs && x.week === wk);
    $$('#checkin-form input[name="mood"]').forEach((r) => { r.checked = !!p && Number(r.value) === p.mood; });
    $$('#checkin-form input[name="enps"]').forEach((r) => { r.checked = !!p && Number(r.value) === p.enps; });
    $("#checkin-comment").value = p && p.comment ? p.comment : "";
    $("#checkin-submit").textContent = p ? "Update check-in" : "Submit check-in";
    const note = $("#checkin-note");
    note.className = "form-note";
    note.textContent = p ? "Already checked in this week — submitting updates it." : "";
  }

  /* ---------------- header sparkline ---------------- */
  function renderSparkline() {
    const el = $("#header-spark");
    const stats = weeklyStats(last12WeekKeys().slice(4)).filter((s) => s.avg !== null);
    if (stats.length < 2) { el.innerHTML = ""; return; }
    const W = 110, H = 30, P = 4;
    const vals = stats.map((s) => s.avg);
    const min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
    const span = Math.max(0.5, max - min);
    const x = (i) => P + (i * (W - 2 * P)) / (stats.length - 1);
    const y = (v) => H - P - ((v - min) / span) * (H - 2 * P);
    const path = stats.map((s, i) => (i === 0 ? "M" : "L") + x(i).toFixed(1) + " " + y(s.avg).toFixed(1)).join(" ");
    el.innerHTML = '<svg viewBox="0 0 ' + W + " " + H + '" width="' + W + '" height="' + H + '" aria-hidden="true">' +
      '<path d="' + path + '" fill="none" stroke="var(--muted)" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/>' +
      '<rect class="overlay" x="0" y="0" width="' + W + '" height="' + H + '" fill="transparent"/></svg>';
    const svg = $("svg", el);
    const overlay = $(".overlay", svg);
    overlay.addEventListener("mousemove", (e) => {
      const rect = svg.getBoundingClientRect();
      const vx = ((e.clientX - rect.left) / rect.width) * W;
      let bi = 0;
      for (let i = 0; i < stats.length; i++) if (Math.abs(x(i) - vx) < Math.abs(x(bi) - vx)) bi = i;
      showTip("<strong>Week of " + fmtShort(parseKey(stats[bi].week)) + "</strong><br>Team mood " +
        stats[bi].avg.toFixed(1) + " / 5", e.clientX, e.clientY);
    });
    overlay.addEventListener("mouseleave", hideTip);
  }

  /* ---------------- Kudos tab ---------------- */
  function renderWall() {
    const el = $("#kudos-wall");
    const items = state.kudos.slice().sort((a, b) => b.ts - a.ts);
    if (!items.length) { el.innerHTML = '<p class="empty">No kudos yet — give the first one!</p>'; return; }
    el.innerHTML = items.map((k) =>
      '<div class="feed-item"><div class="feed-head"><strong>' + esc(memberName(k.from)) +
      '</strong><span class="arrow">&rarr;</span><strong>' + esc(memberName(k.to)) + "</strong>" +
      '<span class="cat-chip">' + (CAT_ICONS[k.category] || "⭐") + " " + esc(k.category) + "</span>" +
      '<span class="time">' + relTime(k.ts) + "</span></div>" +
      '<p class="feed-msg">' + esc(k.message) + "</p></div>").join("");
  }

  function renderLeaderboard() {
    const el = $("#leaderboard");
    const now = new Date();
    const byTo = {};
    for (const k of state.kudos) {
      const d = new Date(k.ts);
      if (d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()) {
        byTo[k.to] = (byTo[k.to] || 0) + 10;
      }
    }
    const rows = state.members
      .map((m) => ({ m, pts: byTo[m.id] || 0 }))
      .filter((r) => r.pts > 0)
      .sort((a, b) => b.pts - a.pts || a.m.name.localeCompare(b.m.name))
      .slice(0, 5);
    if (!rows.length) { el.innerHTML = '<p class="empty">No kudos yet this month — be the first!</p>'; return; }
    const W = 520, ROW = 34, L = 138, R = 52, T = 4;
    const H = rows.length * ROW + T * 2;
    const maxPts = rows[0].pts;
    let bars = "";
    rows.forEach((r, i) => {
      const y = T + i * ROW + 5, h = ROW - 10;
      const w = Math.max(8, (r.pts / maxPts) * (W - L - R));
      const rr = Math.min(4, w / 2);
      const d = "M" + L + " " + y + " H" + (L + w - rr) +
        " Q" + (L + w) + " " + y + " " + (L + w) + " " + (y + rr) +
        " V" + (y + h - rr) +
        " Q" + (L + w) + " " + (y + h) + " " + (L + w - rr) + " " + (y + h) +
        " H" + L + " Z";
      bars += '<g><text class="bar-name" x="' + (L - 10) + '" y="' + (y + h / 2 + 4) + '" text-anchor="end">' + esc(r.m.name) + "</text>" +
        '<path d="' + d + '" fill="var(--accent)"/>' +
        '<text class="bar-val" x="' + (L + w + 8) + '" y="' + (y + h / 2 + 4) + '">' + r.pts + "</text>" +
        '<rect class="lb-hit" x="0" y="' + (T + i * ROW) + '" width="' + W + '" height="' + ROW + '" fill="transparent"/></g>';
    });
    el.innerHTML = '<svg class="chart" viewBox="0 0 ' + W + " " + H +
      '" role="img" aria-label="Kudos points this month, top ' + rows.length + '">' + bars + "</svg>";
    $$(".lb-hit", el).forEach((hit, i) => {
      hit.addEventListener("mousemove", (e) => {
        const r = rows[i];
        showTip("<strong>" + esc(r.m.name) + "</strong><br>" + r.pts + " pts &middot; " + (r.pts / 10) +
          " kudos received this month", e.clientX, e.clientY);
      });
      hit.addEventListener("mouseleave", hideTip);
    });
  }

  /* ---------------- Celebrations tab ---------------- */
  function computeCelebrations() {
    const today = startOfDay(new Date());
    const upcoming = [], recent = [];
    function addEvent(type, m, month, day, baseYear) {
      let next = new Date(today.getFullYear(), month, day);
      if (next < today) next = new Date(today.getFullYear() + 1, month, day);
      const inDays = Math.round((next - today) / DAY);
      if (inDays <= 30) {
        upcoming.push({ type, member: m, date: next, inDays, years: baseYear === null ? null : next.getFullYear() - baseYear });
      }
      let prev = new Date(today.getFullYear(), month, day);
      if (prev >= today) prev = new Date(today.getFullYear() - 1, month, day);
      const agoDays = Math.round((today - prev) / DAY);
      if (agoDays <= 14) {
        recent.push({ type, member: m, date: prev, agoDays, years: baseYear === null ? null : prev.getFullYear() - baseYear });
      }
    }
    for (const m of state.members) {
      const bp = m.birthday.split("-").map(Number);
      addEvent("birthday", m, bp[0] - 1, bp[1], null);
      const jd = parseKey(m.joined);
      addEvent("anniversary", m, jd.getMonth(), jd.getDate(), jd.getFullYear());
    }
    upcoming.sort((a, b) => a.date - b.date);
    recent.sort((a, b) => b.date - a.date);
    celebCache = { upcoming, recent };
  }

  function celItem(ev, list, i) {
    const d = ev.date;
    const title = ev.type === "birthday"
      ? "\u{1F382} " + esc(ev.member.name) + " — birthday"
      : "\u{1F389} " + esc(ev.member.name) + " — " + ev.years + (ev.years === 1 ? " year" : " years") + " at NVT";
    const when = list === "upcoming"
      ? (ev.inDays === 0 ? "Today!" : ev.inDays === 1 ? "Tomorrow" : "in " + ev.inDays + " days")
      : (ev.agoDays === 1 ? "yesterday" : ev.agoDays + " days ago");
    return '<div class="cel-item"><span class="date-badge"><span class="db-mon">' + MONTHS[d.getMonth()] +
      '</span><span class="db-day">' + d.getDate() + "</span></span>" +
      '<div class="cel-main"><div class="cel-title">' + title + '</div><div class="cel-sub">' +
      esc(ev.member.role) + " &middot; " + when + "</div></div>" +
      '<button type="button" class="btn ghost small copy-btn" data-list="' + list + '" data-i="' + i + '">Copy shout-out</button></div>';
  }

  function renderCelebrations() {
    computeCelebrations();
    $("#upcoming-list").innerHTML = celebCache.upcoming.length
      ? celebCache.upcoming.map((ev, i) => celItem(ev, "upcoming", i)).join("")
      : '<p class="empty">Nothing in the next 30 days.</p>';
    $("#recent-list").innerHTML = celebCache.recent.length
      ? celebCache.recent.map((ev, i) => celItem(ev, "recent", i)).join("")
      : '<p class="empty">Nothing in the past 14 days.</p>';
  }

  function shoutout(ev) {
    if (ev.type === "birthday") {
      return "\u{1F382} Happy birthday, " + ev.member.name + "! Wishing you an amazing year ahead — drop your greetings below! \u{1F973}";
    }
    return "\u{1F389} Happy " + ordinal(ev.years) + " work anniversary, " + ev.member.name + "! " +
      ev.years + (ev.years === 1 ? " great year" : " great years") + " with the team — cheers to many more! \u{1F64C}";
  }

  function copyText(text, btn) {
    const done = () => {
      const old = btn.textContent;
      btn.textContent = "Copied ✓";
      btn.classList.add("copied");
      setTimeout(() => { btn.textContent = old; btn.classList.remove("copied"); }, 1600);
    };
    const fallback = () => {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); done(); } catch (e) { /* noop */ }
      ta.remove();
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, fallback);
    } else {
      fallback();
    }
  }

  /* ---------------- Feedback tab ---------------- */
  function renderFeedbackList() {
    const el = $("#feedback-list");
    const items = state.feedback.slice().sort((a, b) => b.ts - a.ts);
    if (!items.length) { el.innerHTML = '<p class="empty">No feedback yet.</p>'; return; }
    const ST = { "New": "st-new", "Acknowledged": "st-ack", "Actioned": "st-act" };
    el.innerHTML = items.map((f) =>
      '<div class="feed-item"><p class="feed-msg">' + esc(f.text) + "</p>" +
      '<div class="fb-row"><span class="time">' + relTime(f.ts) + "</span>" +
      '<label class="status-wrap ' + (ST[f.status] || "st-new") + '"><span class="status-dot" aria-hidden="true"></span>' +
      '<select class="status-select" data-id="' + esc(f.id) + '" aria-label="Feedback status">' +
      ["New", "Acknowledged", "Actioned"].map((s) => "<option" + (s === f.status ? " selected" : "") + ">" + s + "</option>").join("") +
      "</select></label></div></div>").join("");
  }

  /* ---------------- selects / acting-as ---------------- */
  function populateSelects() {
    const opts = state.members.map((m) => '<option value="' + m.id + '">' + esc(m.name) + "</option>").join("");
    $("#acting-as").innerHTML = opts;
    $("#kudos-from").innerHTML = opts;
    $("#kudos-to").innerHTML = opts;
    $("#acting-as").value = state.actingAs;
    $("#kudos-from").value = state.actingAs;
    const firstOther = state.members.find((m) => m.id !== state.actingAs);
    if (firstOther) $("#kudos-to").value = firstOther.id;
  }
  function setActingAs(id) {
    state.actingAs = id;
    save("actingAs", id);
    $("#acting-as").value = id;
    $("#kudos-from").value = id;
    prefillCheckin();
  }

  /* ---------------- routing ---------------- */
  function currentTab() {
    const h = location.hash.replace(/^#\/?/, "");
    return TABS.indexOf(h) !== -1 ? h : "pulse";
  }
  function onHashChange() {
    const t = currentTab();
    TABS.forEach((name) => { $("#tab-" + name).hidden = name !== t; });
    $$(".tabs a").forEach((a) => {
      if (a.dataset.tab === t) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
  }

  /* ---------------- events ---------------- */
  function wireEvents() {
    window.addEventListener("hashchange", onHashChange);

    $("#theme-toggle").addEventListener("click", () => {
      const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      localStorage.setItem("nvt.theme", next);
    });

    $("#reset-demo").addEventListener("click", () => {
      const keys = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.indexOf(NS) === 0) keys.push(k);
      }
      keys.forEach((k) => localStorage.removeItem(k));
      location.reload();
    });

    $("#acting-as").addEventListener("change", (e) => setActingAs(e.target.value));
    $("#kudos-from").addEventListener("change", (e) => setActingAs(e.target.value));

    $("#checkin-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const note = $("#checkin-note");
      const mood = $('#checkin-form input[name="mood"]:checked');
      const enps = $('#checkin-form input[name="enps"]:checked');
      if (!mood || !enps) {
        note.className = "form-note err";
        note.textContent = "Pick a mood and a 0–10 score first.";
        return;
      }
      const wk = dateKey(mondayOf(new Date()));
      const comment = $("#checkin-comment").value.trim();
      const existing = state.pulses.find((p) => p.memberId === state.actingAs && p.week === wk);
      if (existing) {
        existing.mood = Number(mood.value);
        existing.enps = Number(enps.value);
        existing.comment = comment;
        existing.ts = Date.now();
      } else {
        state.pulses.push({ memberId: state.actingAs, week: wk, mood: Number(mood.value), enps: Number(enps.value), comment, ts: Date.now() });
      }
      save("pulses", state.pulses);
      renderSparkline();
      renderMoodChart();
      renderTiles();
      renderBurnout();
      $("#checkin-submit").textContent = "Update check-in";
      note.className = "form-note ok";
      note.textContent = "Recorded for this week ✓";
    });

    $("#kudos-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const note = $("#kudos-note");
      const from = $("#kudos-from").value;
      const to = $("#kudos-to").value;
      const cat = $('#kudos-form input[name="kcat"]:checked');
      const msg = $("#kudos-message").value.trim();
      if (to === from) {
        note.className = "form-note err";
        note.textContent = "Pick a teammate other than yourself.";
        return;
      }
      if (!msg) {
        note.className = "form-note err";
        note.textContent = "Write a short message — it makes the kudos.";
        return;
      }
      state.kudos.push({ id: "k" + Date.now(), from, to, category: cat ? cat.value : "Teamwork", message: msg, ts: Date.now() });
      save("kudos", state.kudos);
      $("#kudos-message").value = "";
      note.className = "form-note ok";
      note.textContent = "Kudos sent — +10 pts to them \u{1F389}";
      renderWall();
      renderLeaderboard();
    });

    $("#tab-celebrations").addEventListener("click", (e) => {
      const btn = e.target.closest(".copy-btn");
      if (!btn) return;
      const listArr = celebCache[btn.dataset.list] || [];
      const ev = listArr[Number(btn.dataset.i)];
      if (ev) copyText(shoutout(ev), btn);
    });

    $("#feedback-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const ta = $("#feedback-text");
      const note = $("#feedback-note");
      const text = ta.value.trim();
      if (text.length < 4) {
        note.className = "form-note err";
        note.textContent = "Add a bit more detail first.";
        return;
      }
      state.feedback.push({ id: "f" + Date.now(), text, status: "New", ts: Date.now() });
      save("feedback", state.feedback);
      ta.value = "";
      note.className = "form-note ok";
      note.textContent = "Sent anonymously ✓";
      renderFeedbackList();
    });

    $("#feedback-list").addEventListener("change", (e) => {
      const sel = e.target.closest(".status-select");
      if (!sel) return;
      const item = state.feedback.find((f) => f.id === sel.dataset.id);
      if (!item) return;
      item.status = sel.value;
      save("feedback", state.feedback);
      renderFeedbackList();
    });
  }

  /* ---------------- init ---------------- */
  function renderAll() {
    renderSparkline();
    renderMoodChart();
    renderTiles();
    renderBurnout();
    prefillCheckin();
    renderWall();
    renderLeaderboard();
    renderCelebrations();
    renderFeedbackList();
  }

  function init() {
    tip = document.createElement("div");
    tip.id = "tooltip";
    tip.hidden = true;
    document.body.appendChild(tip);

    if (load("seedVersion", 0) !== SEED_VERSION) seed();
    let members = load("members", []);
    if (!Array.isArray(members) || !members.length) { seed(); members = load("members", []); }
    state = {
      members,
      pulses: load("pulses", []),
      kudos: load("kudos", []),
      feedback: load("feedback", []),
      actingAs: load("actingAs", null)
    };
    if (!state.members.some((m) => m.id === state.actingAs)) state.actingAs = state.members[0].id;

    populateSelects();
    wireEvents();
    renderAll();
    onHashChange();
  }

  init();
})();
