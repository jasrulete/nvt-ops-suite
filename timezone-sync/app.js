"use strict";
/* GoldenHours — time-zone overlap planner (NVT Ops Suite concept demo)
   Vanilla ES6, zero dependencies, zero network calls. */

(function () {

  // ---------------------------------------------------------------- constants

  const SEED_VERSION = 1;
  const LS_MEMBERS = "nvt.goldenhours.members";
  const LS_SEEDVER = "nvt.goldenhours.seedver";
  const LS_REFZONE = "nvt.goldenhours.refzone";
  const LS_THEME = "nvt.theme";

  const ZONES = [
    "Asia/Manila", "Australia/Sydney", "Australia/Melbourne", "Australia/Brisbane",
    "Australia/Perth", "Australia/Adelaide", "Pacific/Auckland", "America/New_York",
    "America/Chicago", "America/Denver", "America/Los_Angeles", "Europe/London",
    "Asia/Singapore", "Asia/Tokyo", "Asia/Dubai"
  ];

  const DAY_MIN = 24 * 60;
  const COMFORT_START = 9 * 60;    // 09:00
  const COMFORT_END = 18 * 60;     // 18:00
  const EDGE_START = 7 * 60;       // 07:00
  const EDGE_END = 20 * 60;        // 20:00

  const SEED_MEMBERS = [
    { id: "m1", name: "Maria Santos", role: "Client Success Lead", tz: "Asia/Manila", start: "09:00", end: "18:00", type: "staff" },
    { id: "m2", name: "Paolo Reyes", role: "Senior Developer", tz: "Asia/Manila", start: "07:00", end: "16:00", type: "staff" },
    { id: "m3", name: "Kristine Dela Cruz", role: "Support Specialist (night shift)", tz: "Asia/Manila", start: "22:00", end: "06:00", type: "staff" },
    { id: "m4", name: "James Whitfield", role: "Product Owner", tz: "Australia/Sydney", start: "09:00", end: "17:00", type: "client" },
    { id: "m5", name: "Olivia Bennett", role: "Operations Manager", tz: "Australia/Brisbane", start: "08:30", end: "16:30", type: "client" },
    { id: "m6", name: "Daniel Cooper", role: "Founder", tz: "America/New_York", start: "09:00", end: "17:30", type: "client" },
    { id: "m7", name: "Sarah Nguyen", role: "Marketing Director", tz: "America/Los_Angeles", start: "08:00", end: "16:00", type: "client" }
  ];

  // ---------------------------------------------------------------- utilities

  const $ = (id) => document.getElementById(id);

  function esc(s) {
    return String(s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function pad2(n) { return String(n).padStart(2, "0"); }

  function hmToMin(hm) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(hm || "");
    if (!m) return 0;
    return Math.min(23, +m[1]) * 60 + Math.min(59, +m[2]);
  }

  function minToHm(min) {
    const m = ((min % DAY_MIN) + DAY_MIN) % DAY_MIN;
    return pad2(Math.floor(m / 60)) + ":" + pad2(m % 60);
  }

  function cityOf(tz) {
    return tz.split("/").pop().replace(/_/g, " ");
  }

  // -------------------------------------------------------------- time zone math

  // UTC offset (minutes) of an IANA zone at a given instant. DST-correct:
  // formats the instant in the target zone and diffs against real UTC.
  const offsetCache = new Map();
  function offsetMinutes(tz, date) {
    const bucket = Math.floor(date.getTime() / 900000); // 15-min cache buckets
    const key = tz + "@" + bucket;
    if (offsetCache.has(key)) return offsetCache.get(key);
    const dtf = new Intl.DateTimeFormat("en-US", {
      timeZone: tz, hour12: false,
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit"
    });
    const p = {};
    for (const part of dtf.formatToParts(date)) p[part.type] = part.value;
    const asUTC = Date.UTC(+p.year, +p.month - 1, +p.day,
      (+p.hour) % 24, +p.minute, +p.second);
    const off = Math.round((asUTC - date.getTime()) / 60000);
    offsetCache.set(key, off);
    return off;
  }

  // Instant (ms) of wall-clock minute `min` on wall date y/mo/d in zone tz.
  function wallToUtc(tz, y, mo, d, min) {
    const guess = Date.UTC(y, mo - 1, d, 0, min);
    let off = offsetMinutes(tz, new Date(guess - 0));
    let ms = guess - off * 60000;
    off = offsetMinutes(tz, new Date(ms)); // second pass fixes DST edges
    return guess - off * 60000;
  }

  // Wall-clock calendar parts of instant `date` in zone tz.
  function wallParts(tz, date) {
    const dtf = new Intl.DateTimeFormat("en-US", {
      timeZone: tz, hour12: false,
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", weekday: "short"
    });
    const p = {};
    for (const part of dtf.formatToParts(date)) p[part.type] = part.value;
    return {
      y: +p.year, mo: +p.month, d: +p.day,
      min: ((+p.hour) % 24) * 60 + (+p.minute),
      weekday: p.weekday
    };
  }

  function zoneAbbr(tz, date) {
    try {
      const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "short" })
        .formatToParts(date);
      const tzn = parts.find((p) => p.type === "timeZoneName");
      return tzn ? tzn.value : "";
    } catch (e) { return ""; }
  }

  function localTimeStr(tz, date) {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false
    }).format(date);
  }

  function dateKey(tz, date) {
    const w = wallParts(tz, date);
    return w.y * 10000 + w.mo * 100 + w.d;
  }

  // Working window of a member expressed in minutes-of-day of `viewTz`, "today".
  // Returns { start, len } where start is minutes in viewTz (may need mod 1440).
  function windowInZone(member, viewTz, now) {
    const offM = offsetMinutes(member.tz, now);
    const offV = offsetMinutes(viewTz, now);
    const s = hmToMin(member.start);
    const e = hmToMin(member.end);
    const len = ((e - s + DAY_MIN) % DAY_MIN) || 0; // 0 = empty window
    const start = ((s - offM + offV) % DAY_MIN + DAY_MIN) % DAY_MIN;
    return { start, len };
  }

  // Boolean 1440-minute availability array for a member in viewTz for "today".
  function minuteMask(member, viewTz, now) {
    const mask = new Uint8Array(DAY_MIN);
    const w = windowInZone(member, viewTz, now);
    for (let i = 0; i < w.len; i++) mask[(w.start + i) % DAY_MIN] = 1;
    return mask;
  }

  // Is member working for the whole slot [startUtcMs, startUtcMs + durMin)?
  function memberFree(member, startUtcMs, durMin) {
    const off = offsetMinutes(member.tz, new Date(startUtcMs));
    const localMin = ((Math.floor(startUtcMs / 60000) + off) % DAY_MIN + DAY_MIN) % DAY_MIN;
    const ws = hmToMin(member.start);
    const we = hmToMin(member.end);
    const winLen = ((we - ws + DAY_MIN) % DAY_MIN);
    const shifted = ((localMin - ws + DAY_MIN) % DAY_MIN);
    return winLen > 0 && shifted + durMin <= winLen;
  }

  // Local start minute-of-day of a slot for a member.
  function memberLocalStart(member, startUtcMs) {
    const off = offsetMinutes(member.tz, new Date(startUtcMs));
    return ((Math.floor(startUtcMs / 60000) + off) % DAY_MIN + DAY_MIN) % DAY_MIN;
  }

  // ---------------------------------------------------------------- state

  let members = [];
  let refZone = "Asia/Manila";
  let suggest = { duration: 60, required: new Set(), avoidEdges: true };
  let editingId = null;

  function loadState() {
    try {
      const ver = +localStorage.getItem(LS_SEEDVER);
      const raw = localStorage.getItem(LS_MEMBERS);
      if (ver !== SEED_VERSION || !raw) throw new Error("seed");
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed) || !parsed.length) throw new Error("seed");
      members = parsed.filter((m) => m && m.id && m.name && ZONES.includes(m.tz));
      if (!members.length) throw new Error("seed");
    } catch (e) {
      members = SEED_MEMBERS.map((m) => Object.assign({}, m));
      localStorage.setItem(LS_MEMBERS, JSON.stringify(members));
      localStorage.setItem(LS_SEEDVER, String(SEED_VERSION));
    }
    const rz = localStorage.getItem(LS_REFZONE);
    refZone = ZONES.includes(rz) ? rz : "Asia/Manila";
    suggest.required = new Set(members.map((m) => m.id));
  }

  function saveMembers() {
    localStorage.setItem(LS_MEMBERS, JSON.stringify(members));
  }

  // ---------------------------------------------------------------- grid render

  function coverageByHour(now) {
    // per-hour count of members working the FULL hour (in refZone)
    const masks = members.map((m) => minuteMask(m, refZone, now));
    const counts = new Array(24).fill(0);
    for (let h = 0; h < 24; h++) {
      for (const mask of masks) {
        let full = true;
        for (let i = h * 60; i < (h + 1) * 60; i++) {
          if (!mask[i]) { full = false; break; }
        }
        if (full) counts[h]++;
      }
    }
    return counts;
  }

  function washRanges(counts) {
    // merge contiguous hours of equal tier into ranges
    const n = members.length;
    const tier = counts.map((c) =>
      n > 0 && c === n ? "gold" : (n > 0 && c / n >= 0.7 ? "soft" : null));
    const ranges = [];
    let h = 0;
    while (h < 24) {
      if (!tier[h]) { h++; continue; }
      let end = h;
      while (end + 1 < 24 && tier[end + 1] === tier[h]) end++;
      ranges.push({ from: h, to: end + 1, tier: tier[h] });
      h = end + 1;
    }
    return ranges;
  }

  function goldenSummaryHtml(counts) {
    const n = members.length;
    if (!n) return "Add team members to see the shared window.";
    const city = cityOf(refZone);
    let best = null, h = 0;
    while (h < 24) {
      if (counts[h] === n) {
        let end = h;
        while (end + 1 < 24 && counts[end + 1] === n) end++;
        if (!best || end + 1 - h > best.len) best = { from: h, len: end + 1 - h };
        h = end + 1;
      } else h++;
    }
    if (best) {
      return "<strong>Golden window: " + minToHm(best.from * 60) + "–" +
        minToHm((best.from + best.len) * 60) + " " + esc(city) + " (" + best.len +
        "h)</strong> — all " + n + " available.";
    }
    // fall back: best partial hour
    let max = 0, at = 0;
    counts.forEach((c, i) => { if (c > max) { max = c; at = i; } });
    if (max === 0) return "No shared working hours today — this team is fully async.";
    return "No hour has everyone available today. Best overlap: <strong>" +
      minToHm(at * 60) + "–" + minToHm((at + 1) * 60) + " " + esc(city) +
      "</strong> with " + max + " of " + n + " working.";
  }

  function renderGrid() {
    const now = new Date();
    const counts = coverageByHour(now);
    $("goldenSummary").innerHTML = goldenSummaryHtml(counts);

    const washes = washRanges(counts);
    const washHtml = washes.map((r) =>
      '<div class="wash ' + r.tier + '" style="left:' + (r.from / 24 * 100) +
      "%;width:" + ((r.to - r.from) / 24 * 100) + '%"></div>').join("");

    let html = "";

    // header row: hour ticks
    let ticks = "";
    for (let h = 0; h < 24; h += 2) {
      ticks += '<span class="hour-tick' + (h === 0 ? " first" : "") +
        '" style="left:' + (h / 24 * 100) + '%">' + pad2(h) + ":00</span>";
    }
    html += '<div class="tz-row tz-head"><div class="tz-label"></div>' +
      '<div class="tz-track">' + ticks + "</div></div>";

    // member rows
    for (const m of members) {
      const w = windowInZone(m, refZone, now);
      let bands = "";
      if (w.len > 0) {
        const segs = [];
        if (w.start + w.len <= DAY_MIN) {
          segs.push({ from: w.start, to: w.start + w.len, cutL: false, cutR: false });
        } else {
          segs.push({ from: w.start, to: DAY_MIN, cutL: false, cutR: true });
          segs.push({ from: 0, to: (w.start + w.len) % DAY_MIN, cutL: true, cutR: false });
        }
        const localWin = m.start + "–" + m.end;
        const refWin = minToHm(w.start) + "–" + minToHm(w.start + w.len);
        for (const s of segs) {
          bands += '<div class="band ' + m.type + (s.cutL ? " cut-left" : "") +
            (s.cutR ? " cut-right" : "") +
            '" style="left:calc(' + (s.from / DAY_MIN * 100) + "% + 1px);width:calc(" +
            ((s.to - s.from) / DAY_MIN * 100) + '% - 2px)"' +
            ' data-name="' + esc(m.name) + '"' +
            ' data-local="' + esc(localWin + " " + cityOf(m.tz) + " time") + '"' +
            ' data-ref="' + esc(refWin + " " + cityOf(refZone) + " time") + '"></div>';
        }
      }
      const lt = localTimeStr(m.tz, now);
      const abbr = zoneAbbr(m.tz, now);
      html += '<div class="tz-row"><div class="tz-label">' +
        '<span class="tz-name"><span class="nm">' + esc(m.name) + "</span>" +
        '<span class="type-badge ' + m.type + '">' + m.type + "</span></span>" +
        '<span class="tz-meta">' + esc(cityOf(m.tz)) + " · " + lt +
        (abbr ? " " + esc(abbr) : "") + "</span></div>" +
        '<div class="tz-track">' + washHtml + bands + "</div></div>";
    }

    // now marker
    const nowMin = wallParts(refZone, now).min;
    html += '<div class="now-line" style="left:calc(var(--labelw) + (100% - var(--labelw)) * ' +
      (nowMin / DAY_MIN).toFixed(5) + ')"></div>';

    $("tzGrid").innerHTML = html;
  }

  // ---------------------------------------------------------------- roster

  function renderRoster() {
    const now = new Date();
    const rows = members.map((m) =>
      "<tr>" +
      "<td><strong>" + esc(m.name) + "</strong></td>" +
      "<td>" + esc(m.role || "—") + "</td>" +
      '<td><span class="type-badge ' + m.type + '">' + m.type + "</span></td>" +
      "<td>" + esc(cityOf(m.tz)) + ' <span class="attendee-zone">' +
        esc(zoneAbbr(m.tz, now)) + "</span></td>" +
      "<td>" + esc(m.start) + " – " + esc(m.end) +
        (hmToMin(m.end) <= hmToMin(m.start) ? ' <span class="day-badge">+1d</span>' : "") + "</td>" +
      '<td><div class="row-actions">' +
      '<button class="btn small" data-edit="' + esc(m.id) + '" type="button">Edit</button>' +
      '<button class="btn small danger" data-remove="' + esc(m.id) + '" type="button">Remove</button>' +
      "</div></td></tr>"
    ).join("");
    $("rosterBody").innerHTML = rows ||
      '<tr><td colspan="6" class="no-slots">No members yet — add one above.</td></tr>';
  }

  function openForm(member) {
    editingId = member ? member.id : null;
    $("mId").value = member ? member.id : "";
    $("mName").value = member ? member.name : "";
    $("mRole").value = member ? member.role : "";
    $("mTz").value = member ? member.tz : "Asia/Manila";
    $("mType").value = member ? member.type : "staff";
    $("mStart").value = member ? member.start : "09:00";
    $("mEnd").value = member ? member.end : "18:00";
    $("mSaveBtn").textContent = member ? "Update member" : "Save member";
    $("memberForm").hidden = false;
    $("mName").focus();
  }

  function closeForm() {
    editingId = null;
    $("memberForm").hidden = true;
    $("memberForm").reset();
  }

  function submitForm(ev) {
    ev.preventDefault();
    const name = $("mName").value.trim();
    if (!name) { $("mName").focus(); return; }
    const data = {
      name: name.slice(0, 60),
      role: $("mRole").value.trim().slice(0, 60),
      tz: ZONES.includes($("mTz").value) ? $("mTz").value : "Asia/Manila",
      type: $("mType").value === "client" ? "client" : "staff",
      start: /^\d{2}:\d{2}$/.test($("mStart").value) ? $("mStart").value : "09:00",
      end: /^\d{2}:\d{2}$/.test($("mEnd").value) ? $("mEnd").value : "18:00"
    };
    if (editingId) {
      const m = members.find((x) => x.id === editingId);
      if (m) Object.assign(m, data);
    } else {
      const id = "m" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      members.push(Object.assign({ id }, data));
      suggest.required.add(id);
    }
    saveMembers();
    closeForm();
    renderAll();
  }

  function removeMember(id) {
    const m = members.find((x) => x.id === id);
    if (!m) return;
    if (!confirm("Remove " + m.name + " from the roster?")) return;
    members = members.filter((x) => x.id !== id);
    suggest.required.delete(id);
    saveMembers();
    if (editingId === id) closeForm();
    renderAll();
  }

  // ---------------------------------------------------------------- suggester

  function renderAttendees() {
    $("sgAttendees").innerHTML = members.map((m) =>
      '<label><input type="checkbox" data-att="' + esc(m.id) + '"' +
      (suggest.required.has(m.id) ? " checked" : "") + "> " + esc(m.name) +
      ' <span class="attendee-zone">' + esc(cityOf(m.tz)) + "</span></label>"
    ).join("");
  }

  function nextWeekdays(count) {
    // next `count` weekdays in the reference zone, starting today
    const days = [];
    const now = new Date();
    let w = wallParts(refZone, now);
    let y = w.y, mo = w.mo, d = w.d;
    while (days.length < count) {
      const dow = new Date(Date.UTC(y, mo - 1, d)).getUTCDay();
      if (dow >= 1 && dow <= 5) days.push({ y, mo, d });
      const nxt = new Date(Date.UTC(y, mo - 1, d + 1));
      y = nxt.getUTCFullYear(); mo = nxt.getUTCMonth() + 1; d = nxt.getUTCDate();
    }
    return days;
  }

  function findSlots() {
    const dur = suggest.duration;
    const req = members.filter((m) => suggest.required.has(m.id));
    if (!req.length) return [];
    const nowMs = Date.now();
    const candidates = [];
    for (const day of nextWeekdays(5)) {
      for (let min = 0; min < DAY_MIN; min += 30) {
        const startMs = wallToUtc(refZone, day.y, day.mo, day.d, min);
        if (startMs < nowMs) continue; // no past slots
        let present = 0, outside = 0, edgeBad = false;
        for (const m of req) {
          if (!memberFree(m, startMs, dur)) continue;
          present++;
          const ls = memberLocalStart(m, startMs);
          if (ls < COMFORT_START || ls + dur > COMFORT_END) outside++;
          if (ls < EDGE_START || ls + dur > EDGE_END) edgeBad = true;
        }
        if (present === 0) continue;
        if (suggest.avoidEdges && edgeBad) continue;
        candidates.push({ startMs, dur, present, missing: req.length - present, outside });
      }
    }
    candidates.sort((a, b) =>
      a.missing - b.missing || a.outside - b.outside || a.startMs - b.startMs);
    // keep at most 2 per day so the list spans the week
    const picked = [];
    const perDay = {};
    for (const c of candidates) {
      const k = dateKey(refZone, new Date(c.startMs));
      perDay[k] = perDay[k] || 0;
      if (perDay[k] >= 2) continue;
      perDay[k]++;
      picked.push(c);
      if (picked.length >= 5) break;
    }
    return picked;
  }

  function slotMemberTimes(slot) {
    const req = members.filter((m) => suggest.required.has(m.id));
    const refDay = dateKey(refZone, new Date(slot.startMs));
    return req.map((m) => {
      const start = new Date(slot.startMs);
      const localDay = dateKey(m.tz, start);
      const dayDiff = localDay === refDay ? 0 :
        (localDay > refDay ? 1 : -1);
      return {
        member: m,
        time: localTimeStr(m.tz, start),
        endTime: localTimeStr(m.tz, new Date(slot.startMs + slot.dur * 60000)),
        weekday: wallParts(m.tz, start).weekday,
        dayDiff,
        free: memberFree(m, slot.startMs, slot.dur)
      };
    });
  }

  function slotDateLabel(slot) {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: refZone, weekday: "short", month: "short", day: "numeric"
    }).format(new Date(slot.startMs));
  }

  function renderSlots() {
    const list = $("slotList");
    if (!members.length || !suggest.required.size) {
      list.innerHTML = '<li class="no-slots">Select at least one required attendee.</li>';
      return;
    }
    const slots = findSlots();
    if (!slots.length) {
      list.innerHTML = '<li class="no-slots">No workable slots in the next 5 weekdays — ' +
        "try a shorter duration, fewer required attendees, or allow early/late hours.</li>";
      return;
    }
    list.innerHTML = slots.map((slot, i) => {
      const times = slotMemberTimes(slot);
      const timeHtml = times.map((t) =>
        '<span class="t">' + esc(cityOf(t.member.tz)) + " <strong>" + esc(t.time) +
        "</strong>" +
        (t.dayDiff ? '<span class="day-badge">' + (t.dayDiff > 0 ? "+1d" : "−1d") +
          " " + esc(t.weekday) + "</span>" : "") +
        (t.free ? "" : ' <span class="warn-dot">●</span> off-hours') +
        "</span>"
      ).join('<span aria-hidden="true">·</span> ');
      let flags = "";
      if (slot.missing > 0) {
        flags += '<span class="warn-dot">●</span> ' + slot.missing +
          " required attendee" + (slot.missing > 1 ? "s" : "") + " outside working hours. ";
      }
      if (slot.outside > 0) {
        flags += slot.outside + " attendee" + (slot.outside > 1 ? "s" : "") +
          " outside 09:00–18:00 comfort hours.";
      } else if (slot.missing === 0) {
        flags += "Everyone inside comfort hours.";
      }
      return '<li class="slot">' +
        '<span class="slot-rank">' + (i + 1) + "</span>" +
        '<div class="slot-body">' +
        '<div class="slot-date">' + esc(slotDateLabel(slot)) + " — " + slot.dur + " min</div>" +
        '<div class="slot-times">' + timeHtml + "</div>" +
        '<div class="slot-flags">' + flags + "</div></div>" +
        '<button class="btn small slot-copy" data-copy="' + slot.startMs + ":" + slot.dur +
        '" type="button">Copy invite text</button></li>';
    }).join("");
  }

  function inviteText(startMs, dur) {
    const slot = { startMs, dur };
    const times = slotMemberTimes(slot);
    const head = new Intl.DateTimeFormat("en-US", {
      timeZone: refZone, weekday: "long", year: "numeric", month: "long", day: "numeric"
    }).format(new Date(startMs));
    let txt = "Meeting proposal — " + dur + " minutes\n";
    txt += head + " (" + cityOf(refZone) + " reference)\n\nLocal times:\n";
    for (const t of times) {
      txt += "  • " + t.member.name + " (" + cityOf(t.member.tz) + "): " +
        t.time + "–" + t.endTime +
        (t.dayDiff ? " (" + t.weekday + ", " + (t.dayDiff > 0 ? "+1 day" : "−1 day") + ")" : "") +
        (t.free ? "" : "  [outside working hours]") + "\n";
    }
    txt += "\nSuggested by GoldenHours — NVT Ops Suite concept demo.";
    return txt;
  }

  function copyText(text, btn) {
    const done = () => {
      const prev = btn.textContent;
      btn.textContent = "Copied ✓";
      btn.classList.add("copied");
      setTimeout(() => { btn.textContent = prev; btn.classList.remove("copied"); }, 1600);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, () => fallbackCopy(text, done));
    } else {
      fallbackCopy(text, done);
    }
  }

  function fallbackCopy(text, done) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); done(); } catch (e) { /* no-op */ }
    document.body.removeChild(ta);
  }

  // ---------------------------------------------------------------- handoff

  function overlapHours(a, b, now) {
    // overlap of two members' daily windows, in hours (UTC minute masks)
    const maskA = new Uint8Array(DAY_MIN);
    const maskB = new Uint8Array(DAY_MIN);
    for (const [m, mask] of [[a, maskA], [b, maskB]]) {
      const off = offsetMinutes(m.tz, now);
      const s = hmToMin(m.start), e = hmToMin(m.end);
      const len = (e - s + DAY_MIN) % DAY_MIN;
      for (let i = 0; i < len; i++) {
        mask[(((s + i - off) % DAY_MIN) + DAY_MIN) % DAY_MIN] = 1;
      }
    }
    let mins = 0;
    for (let i = 0; i < DAY_MIN; i++) if (maskA[i] && maskB[i]) mins++;
    return mins / 60;
  }

  function renderHandoff() {
    const now = new Date();
    const staff = members.filter((m) => m.type === "staff");
    const clients = members.filter((m) => m.type === "client");
    if (!staff.length || !clients.length) {
      $("handoffGrid").innerHTML =
        '<p class="no-slots">Add at least one staff member and one client to see handoff pairs.</p>';
      return;
    }
    let html = "";
    for (const s of staff) {
      for (const c of clients) {
        const h = overlapHours(s, c, now);
        const low = h < 2;
        const hStr = (Math.round(h * 10) / 10).toFixed(1).replace(/\.0$/, "");
        html += '<div class="handoff-pair">' +
          '<span class="pair-dot ' + (low ? "low" : "ok") + '"></span>' +
          '<span class="pair-names"><span class="who">' + esc(s.name) + " → " +
          esc(c.name) + '</span><span class="attendee-zone">' + esc(cityOf(s.tz)) +
          " → " + esc(cityOf(c.tz)) + "</span></span>" +
          '<span class="pair-overlap">' + hStr + "h overlap" +
          (low ? '<span class="async-label">async-first</span>' : "") + "</span></div>";
      }
    }
    $("handoffGrid").innerHTML = html;
  }

  // ---------------------------------------------------------------- tooltip

  function initTooltip() {
    const tip = $("tooltip");
    const grid = $("tzGrid");
    grid.addEventListener("mouseover", (ev) => {
      const band = ev.target.closest(".band");
      if (!band) return;
      tip.innerHTML = '<div class="tt-title">' + band.dataset.name + "</div>" +
        '<div class="tt-line">Local: ' + band.dataset.local + "</div>" +
        '<div class="tt-line">Shown: ' + band.dataset.ref + "</div>";
      tip.hidden = false;
    });
    grid.addEventListener("mousemove", (ev) => {
      if (tip.hidden) return;
      const pad = 14;
      let x = ev.clientX + pad, y = ev.clientY + pad;
      const r = tip.getBoundingClientRect();
      if (x + r.width > innerWidth - 8) x = ev.clientX - r.width - pad;
      if (y + r.height > innerHeight - 8) y = ev.clientY - r.height - pad;
      tip.style.left = x + "px";
      tip.style.top = y + "px";
    });
    grid.addEventListener("mouseout", (ev) => {
      if (!ev.relatedTarget || !ev.relatedTarget.closest(".band")) tip.hidden = true;
    });
  }

  // ---------------------------------------------------------------- render all

  function renderAll() {
    renderGrid();
    renderRoster();
    renderAttendees();
    renderSlots();
    renderHandoff();
  }

  // ---------------------------------------------------------------- init

  function fillZoneSelects() {
    const opts = ZONES.map((z) =>
      '<option value="' + z + '">' + esc(cityOf(z)) + " — " + z + "</option>").join("");
    $("refZone").innerHTML = opts;
    $("mTz").innerHTML = opts;
    $("refZone").value = refZone;
  }

  function initEvents() {
    $("themeToggle").addEventListener("click", () => {
      const root = document.documentElement;
      const next = root.dataset.theme === "dark" ? "light" : "dark";
      root.dataset.theme = next;
      localStorage.setItem(LS_THEME, next);
    });

    $("refZone").addEventListener("change", () => {
      refZone = $("refZone").value;
      localStorage.setItem(LS_REFZONE, refZone);
      renderAll();
    });

    $("addMemberBtn").addEventListener("click", () => openForm(null));
    $("mCancelBtn").addEventListener("click", closeForm);
    $("memberForm").addEventListener("submit", submitForm);

    $("rosterBody").addEventListener("click", (ev) => {
      const editBtn = ev.target.closest("[data-edit]");
      const removeBtn = ev.target.closest("[data-remove]");
      if (editBtn) {
        const m = members.find((x) => x.id === editBtn.dataset.edit);
        if (m) openForm(m);
      } else if (removeBtn) {
        removeMember(removeBtn.dataset.remove);
      }
    });

    $("sgDuration").addEventListener("change", () => {
      suggest.duration = +$("sgDuration").value || 60;
      renderSlots();
    });
    $("sgAvoid").addEventListener("change", () => {
      suggest.avoidEdges = $("sgAvoid").checked;
      renderSlots();
    });
    $("sgAttendees").addEventListener("change", (ev) => {
      const cb = ev.target.closest("[data-att]");
      if (!cb) return;
      if (cb.checked) suggest.required.add(cb.dataset.att);
      else suggest.required.delete(cb.dataset.att);
      renderSlots();
    });
    $("slotList").addEventListener("click", (ev) => {
      const btn = ev.target.closest("[data-copy]");
      if (!btn) return;
      const [ms, dur] = btn.dataset.copy.split(":").map(Number);
      copyText(inviteText(ms, dur), btn);
    });

    $("resetBtn").addEventListener("click", () => {
      if (!confirm("Reset GoldenHours to the demo roster?")) return;
      for (const k of Object.keys(localStorage)) {
        if (k.indexOf("nvt.goldenhours.") === 0) localStorage.removeItem(k);
      }
      location.reload();
    });
  }

  function tick() {
    // refresh live clocks + now marker each minute; slots shift as time passes
    renderGrid();
    renderRoster();
  }

  loadState();
  fillZoneSelects();
  initEvents();
  initTooltip();
  renderAll();
  setInterval(tick, 60000);

})();
