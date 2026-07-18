"use strict";
/* SecureDesk — remote workstation compliance dashboard.
   Concept demo for Neta Virtual Team. Vanilla JS, no dependencies, no network. */

/* ================= Constants ================= */

const LS_KEY = "nvt.securedesk.data";
const SEED_VERSION = 1;
const DAY = 86400000;

/* The 10-control SecureDesk baseline. Machine score = sum of passed weights (0–100). */
const CONTROLS = [
  { id: "FW", name: "Windows Firewall", short: "Firewall", category: "Network", weight: 15,
    description: "Firewall enabled on Domain, Private and Public profiles.",
    tip: "Open Windows Security > Firewall & network protection and switch all three profiles On." },
  { id: "AV", name: "Antivirus", short: "Antivirus", category: "Endpoint", weight: 15,
    description: "Real-time protection on and signatures under 7 days old.",
    tip: "Open Windows Security > Virus & threat protection: turn real-time protection On and run 'Check for updates' under protection updates." },
  { id: "ENC", name: "Disk encryption", short: "Encryption", category: "Data", weight: 15,
    description: "BitLocker enabled on the system drive.",
    tip: "Turn on device encryption (Settings > Privacy & security > Device encryption, or Control Panel > BitLocker Drive Encryption) for drive C:." },
  { id: "OS", name: "OS version", short: "OS version", category: "Patching", weight: 10,
    description: "Supported Windows 10/11 release on a recent build.",
    tip: "Upgrade to a supported Windows release via Settings > Windows Update." },
  { id: "UPD", name: "Automatic updates", short: "Updates", category: "Patching", weight: 10,
    description: "Most recent security patch installed within the last 30 days.",
    tip: "Open Settings > Windows Update, click 'Check for updates' and leave automatic updates enabled." },
  { id: "LOCK", name: "Screen lock", short: "Screen lock", category: "Access", weight: 10,
    description: "Screen locks within 10 minutes and requires a password on resume.",
    tip: "Set the screen saver timeout to 10 minutes or less with 'On resume, display logon screen' ticked (Settings > Personalization > Lock screen > Screen saver)." },
  { id: "USB", name: "USB storage", short: "USB storage", category: "Data", weight: 10,
    description: "No removable-storage device history on the machine (proxy for recent USB use).",
    tip: "Avoid personal USB drives on work machines; ask IT to review what was copied and clear the device history." },
  { id: "VPN", name: "Company VPN", short: "VPN profile", category: "Network", weight: 5,
    description: "At least one company VPN profile configured.",
    tip: "Install the company VPN profile from the IT onboarding pack before handling client data." },
  { id: "ADM", name: "Local admins", short: "Local admins", category: "Access", weight: 5,
    description: "No more than 2 local administrator accounts.",
    tip: "Remove extra accounts from the local Administrators group — keep your account plus one IT break-glass account." },
  { id: "PWD", name: "Password on wake", short: "Wake password", category: "Access", weight: 5,
    description: "Auto-login disabled; a password is required to use the machine.",
    tip: "Disable automatic logon: run netplwiz and tick 'Users must enter a user name and password to use this computer'." }
];

const BANDS = {
  good: { label: "Compliant", cls: "good" },
  warning: { label: "Needs attention", cls: "warning" },
  critical: { label: "At risk", cls: "critical" }
};

function bandFor(score) {
  return score >= 90 ? "good" : score >= 70 ? "warning" : "critical";
}

/* Small inline SVG icons (currentColor so they inherit status colors). */
const ICONS = {
  pass: '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="currentColor" opacity=".16"/><path d="m4.9 8.3 2.1 2.2 4.1-4.8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  fail: '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="currentColor" opacity=".16"/><path d="M5.4 5.4l5.2 5.2M10.6 5.4l-5.2 5.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  warn: '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M8 1.6 15.1 14H.9z" fill="currentColor" opacity=".16"/><path d="M8 1.6 15.1 14H.9z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><path d="M8 6v3.3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="8" cy="11.7" r=".9" fill="currentColor"/></svg>',
  clock: '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 4.5V8l2.4 1.6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>'
};

/* ================= audit.ps1 (embedded for the download button) =================
   This string is byte-for-byte the same as the audit.ps1 file shipped next to
   the app. It is read-only, makes no network calls and modifies nothing. */
const AUDIT_PS1 = String.raw`<#
==============================================================================
 SecureDesk workstation audit - v1
 Concept demo for Neta Virtual Team - not an official NVT product.
 Built by Jeric Rulete.  Compatible with Windows PowerShell 5.1 and later.

 READ-ONLY BY DESIGN
 -------------------
 * This script only READS system state. It changes NO settings, installs
   NOTHING, starts NO services and creates NO scheduled tasks.
 * It makes NO network calls and uploads NOTHING. The only thing it writes
   is one JSON report file in the folder you run it from.
 * It collects NO file contents, NO document names, NO screenshots and NO
   browsing data. The report contains only: computer name, Windows user
   name, a timestamp, and the boolean / numeric results of 10 checks.

 THE 10 CHECKS (SecureDesk baseline)
   1. Windows Firewall enabled on Domain / Private / Public profiles
   2. Antivirus real-time protection and signature age (Windows Defender)
   3. BitLocker protection on the system drive
   4. OS caption and build number
   5. Most recently installed update (hotfix)
   6. Screen saver lock timeout and password-on-resume flag
   7. USB mass-storage device history (a COUNT only - no device details)
   8. VPN profiles configured for this user
   9. Number of members in the local Administrators group
  10. Auto-login (AutoAdminLogon) disabled

 HOW TO RUN
   powershell -ExecutionPolicy Bypass -File .\audit.ps1

   Administrator rights are OPTIONAL. Without them some checks cannot be
   read (e.g. BitLocker) and are reported as "unknown" rather than failing.
   When it finishes, send the generated file
   securedesk-report-<COMPUTERNAME>.json to your NVT compliance contact.
   The script never sends anything anywhere by itself.
==============================================================================
#>

# Format a DateTime as an ISO-8601 UTC string, e.g. 2026-07-18T09:30:00Z
function Get-IsoUtc([datetime]$d) {
    return $d.ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
}

Write-Host "SecureDesk audit starting (read-only, nothing will be modified)..."

# --- 1. Windows Firewall -----------------------------------------------------
# One entry per profile; $null means the state could not be read.
$firewall = [ordered]@{ domain = $null; private = $null; public = $null }
try {
    foreach ($fwProfile in (Get-NetFirewallProfile -ErrorAction Stop)) {
        $key = ("" + $fwProfile.Name).ToLower()
        if ($firewall.Contains($key)) { $firewall[$key] = [bool]$fwProfile.Enabled }
    }
} catch {
    Write-Warning ("Firewall state could not be read: " + $_.Exception.Message)
}

# --- 2. Antivirus (Windows Defender) ----------------------------------------
# Get-MpComputerStatus fails on machines running a third-party AV or where
# the Defender module is unavailable - report "unknown" in that case.
$antivirus = [ordered]@{ realTimeProtection = "unknown"; signatureAgeDays = $null }
try {
    $mp = Get-MpComputerStatus -ErrorAction Stop
    $antivirus.realTimeProtection = [bool]$mp.RealTimeProtectionEnabled
    if ($mp.AntivirusSignatureLastUpdated) {
        $sigAge = (Get-Date) - $mp.AntivirusSignatureLastUpdated
        $antivirus.signatureAgeDays = [int][math]::Floor($sigAge.TotalDays)
    }
} catch {
    Write-Warning "Defender status unavailable (third-party AV?). Reporting 'unknown'."
}

# --- 3. BitLocker on the system drive ----------------------------------------
# Usually requires administrator rights; report "Unknown" if unreadable.
$encryption = [ordered]@{ systemDrive = "Unknown" }
try {
    $blv = Get-BitLockerVolume -MountPoint $env:SystemDrive -ErrorAction Stop
    $encryption.systemDrive = "" + $blv.ProtectionStatus   # "On" or "Off"
} catch {
    Write-Warning "BitLocker status unavailable (run as administrator to include it)."
}

# --- 4. Operating system ------------------------------------------------------
$osInfo = [ordered]@{ caption = $null; build = $null; lastBootUpTime = $null }
try {
    $os = Get-CimInstance Win32_OperatingSystem -ErrorAction Stop
    $osInfo.caption = ("" + $os.Caption).Trim()
    $osInfo.build = [int]$os.BuildNumber
    $osInfo.lastBootUpTime = Get-IsoUtc $os.LastBootUpTime
} catch {
    Write-Warning "Operating system details could not be read."
}

# --- 5. Most recent installed update -----------------------------------------
$updates = [ordered]@{ lastHotfixId = $null; lastHotfixDate = $null }
try {
    $fix = Get-HotFix -ErrorAction Stop |
        Where-Object { $_.InstalledOn } |
        Sort-Object InstalledOn -Descending |
        Select-Object -First 1
    if ($fix) {
        $updates.lastHotfixId = "" + $fix.HotFixID
        $updates.lastHotfixDate = $fix.InstalledOn.ToString("yyyy-MM-dd")
    }
} catch {
    Write-Warning "Update (hotfix) history could not be read."
}

# --- 6. Screen lock -----------------------------------------------------------
# ScreenSaveTimeOut is in seconds; ScreenSaverIsSecure "1" means the logon
# screen is shown on resume (password required).
$screenLock = [ordered]@{ timeoutSeconds = $null; secure = $null }
try {
    $desk = Get-ItemProperty -Path "HKCU:\Control Panel\Desktop" -ErrorAction Stop
    if ($desk.PSObject.Properties["ScreenSaveTimeOut"]) {
        $screenLock.timeoutSeconds = [int]$desk.ScreenSaveTimeOut
    }
    if ($desk.PSObject.Properties["ScreenSaverIsSecure"]) {
        $screenLock.secure = (("" + $desk.ScreenSaverIsSecure) -eq "1")
    }
} catch {
    Write-Warning "Screen lock settings could not be read."
}

# --- 7. USB mass-storage history ----------------------------------------------
# Only the NUMBER of device classes ever enumerated under USBSTOR is
# reported - no serial numbers, vendor names or timestamps leave the machine.
$usbStorage = [ordered]@{ deviceHistoryCount = 0 }
$usbPath = "HKLM:\SYSTEM\CurrentControlSet\Enum\USBSTOR"
if (Test-Path $usbPath) {
    $usbStorage.deviceHistoryCount = @(Get-ChildItem -Path $usbPath -ErrorAction SilentlyContinue).Count
}

# --- 8. VPN profiles ----------------------------------------------------------
$vpn = [ordered]@{ profileCount = $null }
try {
    $vpn.profileCount = @(Get-VpnConnection -ErrorAction Stop).Count
} catch {
    Write-Warning "VPN profiles could not be enumerated."
}

# --- 9. Local administrators --------------------------------------------------
# The group is addressed by its well-known SID (S-1-5-32-544) so this also
# works on non-English installs of Windows.
$admins = [ordered]@{ count = $null }
try {
    $admins.count = @(Get-LocalGroupMember -SID "S-1-5-32-544" -ErrorAction Stop).Count
} catch {
    Write-Warning "Local Administrators group could not be enumerated. Reporting 'unknown'."
}

# --- 10. Auto-login -----------------------------------------------------------
$autoLogin = [ordered]@{ enabled = $false }
try {
    $winlogon = Get-ItemProperty -Path "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon" -ErrorAction Stop
    if ($winlogon.PSObject.Properties["AutoAdminLogon"]) {
        $autoLogin.enabled = (("" + $winlogon.AutoAdminLogon) -eq "1")
    }
} catch {
    Write-Warning "Winlogon settings could not be read."
}

# --- Assemble and write the report -------------------------------------------
$report = [ordered]@{
    schema      = "securedesk/1"
    machineName = $env:COMPUTERNAME
    userName    = $env:USERNAME
    collectedAt = Get-IsoUtc (Get-Date)
    checks      = [ordered]@{
        firewall   = $firewall
        antivirus  = $antivirus
        encryption = $encryption
        os         = $osInfo
        updates    = $updates
        screenLock = $screenLock
        usbStorage = $usbStorage
        vpn        = $vpn
        admins     = $admins
        autoLogin  = $autoLogin
    }
}

$outFile = "securedesk-report-$env:COMPUTERNAME.json"
$report | ConvertTo-Json -Depth 4 | Out-File -Encoding utf8 $outFile

# --- Console summary ----------------------------------------------------------
Write-Host ""
Write-Host "SecureDesk audit complete. Nothing was modified." -ForegroundColor Green
Write-Host ("Report written to: " + (Join-Path (Get-Location) $outFile))
Write-Host ""
Write-Host ("  Firewall (dom/priv/pub) : " + $firewall.domain + " / " + $firewall.private + " / " + $firewall.public)
Write-Host ("  AV real-time / sig age  : " + $antivirus.realTimeProtection + " / " + $antivirus.signatureAgeDays + " day(s)")
Write-Host ("  BitLocker (system)      : " + $encryption.systemDrive)
Write-Host ("  OS                      : " + $osInfo.caption + " build " + $osInfo.build)
Write-Host ("  Last hotfix             : " + $updates.lastHotfixId + " on " + $updates.lastHotfixDate)
Write-Host ("  Screen lock             : " + $screenLock.timeoutSeconds + " s, secure = " + $screenLock.secure)
Write-Host ("  USB storage history     : " + $usbStorage.deviceHistoryCount + " device class(es)")
Write-Host ("  VPN profiles            : " + $vpn.profileCount)
Write-Host ("  Local admins            : " + $admins.count)
Write-Host ("  Auto-login enabled      : " + $autoLogin.enabled)
Write-Host ""
Write-Host "Open the SecureDesk dashboard and use 'Import report' to load the JSON."
`;

/* ================= Helpers ================= */

function $(sel) { return document.querySelector(sel); }

function esc(s) {
  return String(s).replace(/[&<>"']/g, function (ch) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
  });
}

function obj(x) { return (x && typeof x === "object") ? x : {}; }
function num(x) { return (typeof x === "number" && isFinite(x)) ? x : null; }

function fmtAge(ms) {
  if (!isFinite(ms)) return "unknown";
  const h = Math.floor(ms / 3600000);
  if (h < 1) return "just now";
  if (h < 24) return h + "h ago";
  return Math.floor(h / 24) + "d ago";
}

function fmtDateTime(iso) {
  const t = Date.parse(iso);
  if (isNaN(t)) return "unknown time";
  return new Date(t).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function dateStr(ms) { return new Date(ms).toISOString().slice(0, 10); }

function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }

/* ================= Control evaluation ================= */
/* Each evaluator maps the raw values reported by audit.ps1 to a pass/fail
   plus a human-readable reported value. Missing or "unknown" data fails
   closed (unverified is not compliant). */

const EVAL = {
  FW: function (c) {
    const f = obj(c.firewall);
    const states = [["Domain", f.domain], ["Private", f.private], ["Public", f.public]];
    if (states.every(function (s) { return s[1] === true; })) {
      return { pass: true, value: "All three profiles on" };
    }
    if (states.every(function (s) { return s[1] !== true && s[1] !== false; })) {
      return { pass: false, value: "Not reported" };
    }
    const off = states.filter(function (s) { return s[1] !== true; }).map(function (s) { return s[0]; });
    return { pass: false, value: "Off on: " + off.join(", ") };
  },
  AV: function (c) {
    const a = obj(c.antivirus);
    const age = num(a.signatureAgeDays);
    if (a.realTimeProtection === false) return { pass: false, value: "Real-time protection off" };
    if (a.realTimeProtection === true) {
      if (age === null) return { pass: false, value: "On, signature age unknown" };
      const label = "Signatures " + plural(age, "day", "days") + " old";
      return { pass: age <= 7, value: label };
    }
    return { pass: false, value: "Unknown (Defender status unavailable)" };
  },
  ENC: function (c) {
    const e = obj(c.encryption);
    if (e.systemDrive === "On") return { pass: true, value: "BitLocker: On" };
    if (e.systemDrive === "Off") return { pass: false, value: "BitLocker: Off" };
    return { pass: false, value: "BitLocker: Unknown (script not run as admin)" };
  },
  OS: function (c) {
    const o = obj(c.os);
    const build = num(o.build);
    const cap = (typeof o.caption === "string" && o.caption)
      ? o.caption.replace(/^Microsoft\s+/, "") : "Unknown OS";
    const label = cap + (build !== null ? " (build " + build + ")" : "");
    return { pass: build !== null && build >= 19045, value: label };
  },
  UPD: function (c, rep) {
    const u = obj(c.updates);
    const t = Date.parse(u.lastHotfixDate || "");
    if (isNaN(t)) return { pass: false, value: "No update history found" };
    const ref = Date.parse(obj(rep).collectedAt || "") || Date.now();
    const days = Math.max(0, Math.round((ref - t) / DAY));
    const id = (typeof u.lastHotfixId === "string" && u.lastHotfixId) ? u.lastHotfixId : "Last patch";
    return { pass: days <= 30, value: id + " installed " + plural(days, "day", "days") + " before report" };
  },
  LOCK: function (c) {
    const l = obj(c.screenLock);
    const t = num(l.timeoutSeconds);
    if (t === null || t <= 0) return { pass: false, value: "No screen lock timeout set" };
    const mins = Math.round(t / 60);
    if (l.secure !== true) return { pass: false, value: mins + " min timeout, no password on resume" };
    return { pass: t <= 600, value: mins + " min timeout, password required" };
  },
  USB: function (c) {
    const n = num(obj(c.usbStorage).deviceHistoryCount);
    if (n === null) return { pass: false, value: "Not reported" };
    if (n === 0) return { pass: true, value: "No USB storage history" };
    return { pass: false, value: plural(n, "storage device", "storage devices") + " in history" };
  },
  VPN: function (c) {
    const n = num(obj(c.vpn).profileCount);
    if (n === null) return { pass: false, value: "Unknown (could not enumerate)" };
    if (n >= 1) return { pass: true, value: plural(n, "profile", "profiles") + " configured" };
    return { pass: false, value: "No VPN profile found" };
  },
  ADM: function (c) {
    const n = num(obj(c.admins).count);
    if (n === null) return { pass: false, value: "Unknown (script not run as admin)" };
    return { pass: n >= 1 && n <= 2, value: plural(n, "local administrator", "local administrators") };
  },
  PWD: function (c) {
    const a = obj(c.autoLogin);
    if (a.enabled === false) return { pass: true, value: "Auto-login off, password required" };
    if (a.enabled === true) return { pass: false, value: "Auto-login enabled" };
    return { pass: false, value: "Not reported" };
  }
};

/* Map a raw audit.ps1 report to per-control results + weighted score. */
function evaluate(report) {
  const checks = obj(obj(report).checks);
  const results = CONTROLS.map(function (ctrl) {
    let r;
    try { r = EVAL[ctrl.id](checks, report); }
    catch (e) { r = { pass: false, value: "Not reported" }; }
    return { control: ctrl, pass: !!r.pass, value: String(r.value) };
  });
  const score = results.reduce(function (s, r) { return s + (r.pass ? r.control.weight : 0); }, 0);
  return { results: results, score: score, band: bandFor(score) };
}

/* ================= Seed data ================= */

function mkReport(name, user, hoursAgo) {
  const collected = Date.now() - hoursAgo * 3600000;
  return {
    schema: "securedesk/1",
    machineName: name,
    userName: user,
    collectedAt: new Date(collected).toISOString(),
    checks: {
      firewall: { domain: true, private: true, public: true },
      antivirus: { realTimeProtection: true, signatureAgeDays: 1 },
      encryption: { systemDrive: "On" },
      os: { caption: "Microsoft Windows 11 Pro", build: 26100, lastBootUpTime: new Date(collected - 2 * DAY).toISOString() },
      updates: { lastHotfixId: "KB5062553", lastHotfixDate: dateStr(collected - 9 * DAY) },
      screenLock: { timeoutSeconds: 600, secure: true },
      usbStorage: { deviceHistoryCount: 0 },
      vpn: { profileCount: 1 },
      admins: { count: 1 },
      autoLogin: { enabled: false }
    }
  };
}

function seedMachines() {
  const out = [];
  function add(name, staff, client, user, hoursAgo, mutate) {
    const report = mkReport(name, user, hoursAgo);
    if (mutate) mutate(report.checks, Date.parse(report.collectedAt));
    out.push({ staff: staff, client: client, report: report });
  }
  // Compliant (>= 90)
  add("NVT-MNL-01", "Alyssa Reyes", "US fintech", "a.reyes", 6, function (c) {
    c.screenLock.timeoutSeconds = 300; c.antivirus.signatureAgeDays = 0;
  });
  add("NVT-MNL-02", "Joshua Dela Cruz", "US fintech", "j.delacruz", 26, function (c) {
    c.admins.count = 3; c.antivirus.signatureAgeDays = 2; c.vpn.profileCount = 2; // ADM fail -> 95
  });
  add("NVT-CEB-03", "Kristine Bautista", "AU healthcare", "k.bautista", 49, function (c) {
    c.os = { caption: "Microsoft Windows 10 Pro", build: 19045, lastBootUpTime: c.os.lastBootUpTime };
    c.screenLock.timeoutSeconds = 1800; // LOCK fail -> 90
  });
  // Needs attention (70–89)
  add("NVT-MNL-04", "Miguel Santos", "AU healthcare", "m.santos", 5, function (c) {
    c.antivirus.signatureAgeDays = 12; // AV fail -> 85
  });
  add("NVT-DVO-05", "Angelica Villanueva", "US healthcare", "a.villanueva", 74, function (c, t) {
    c.encryption.systemDrive = "Off";
    c.updates = { lastHotfixId: "KB5058379", lastHotfixDate: dateStr(t - 52 * DAY) }; // ENC+UPD -> 75
  });
  add("NVT-MNL-06", "Rafael Aquino", "AU accounting", "r.aquino", 30, function (c) {
    c.usbStorage.deviceHistoryCount = 2; c.screenLock.secure = false;
    c.antivirus.signatureAgeDays = 3; // USB+LOCK -> 80
  });
  // At risk (< 70) — two different failure patterns
  add("NVT-CEB-07", "Danica Mercado", "US fintech", "d.mercado", 8, function (c, t) {
    // Pattern A: network & protection failures
    c.firewall.public = false;
    c.antivirus = { realTimeProtection: false, signatureAgeDays: 21 };
    c.updates = { lastHotfixId: "KB5055528", lastHotfixDate: dateStr(t - 63 * DAY) };
    c.admins.count = 4; c.vpn.profileCount = 0; // FW+AV+UPD+ADM+VPN -> 50
  });
  add("NVT-MNL-08", "Carlo Gutierrez", "US healthcare", "c.gutierrez", 45, function (c) {
    // Pattern B: data-at-rest & physical-access failures
    c.encryption.systemDrive = "Off";
    c.usbStorage.deviceHistoryCount = 3;
    c.screenLock.timeoutSeconds = 3600;
    c.autoLogin.enabled = true; // ENC+USB+LOCK+PWD -> 60
  });
  // Stale report (12 days old -> flagged overdue)
  add("NVT-CEB-09", "Patricia Lim", "AU accounting", "p.lim", 293, function (c, t) {
    c.updates = { lastHotfixId: "KB5058379", lastHotfixDate: dateStr(t - 41 * DAY) };
    c.usbStorage.deviceHistoryCount = 1; c.antivirus.signatureAgeDays = 4; // UPD+USB -> 80
  });
  return out;
}

/* Bundled sample report so the import flow is demoable without PowerShell. */
function sampleReport() {
  const r = mkReport("NVT-MNL-10", "jm.torres", 0);
  r.checks.screenLock.timeoutSeconds = 1800; // LOCK fail
  r.checks.usbStorage.deviceHistoryCount = 1; // USB fail
  r.checks.antivirus.signatureAgeDays = 5;
  return r; // -> 80, Needs attention
}

/* ================= Persistence ================= */

function loadMachines() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) {
      const data = JSON.parse(raw);
      if (data && data.version === SEED_VERSION && Array.isArray(data.machines) && data.machines.length) {
        return data.machines;
      }
    }
  } catch (e) { /* fall through to reseed */ }
  const machines = seedMachines();
  saveMachines(machines);
  return machines;
}

function saveMachines(machines) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify({ version: SEED_VERSION, machines: machines }));
  } catch (e) { /* storage unavailable — app still works for the session */ }
}

/* ================= State ================= */

const state = {
  machines: [],
  rows: [],
  sort: { key: "score", dir: "asc" },
  drawer: null,       // machineName currently open in the drawer
  lastFocus: null
};

function computeRows() {
  state.rows = state.machines.map(function (m) {
    const t = Date.parse(obj(m.report).collectedAt || "");
    return {
      staff: String(m.staff || "Unassigned"),
      client: String(m.client || "Unassigned"),
      report: m.report,
      ev: evaluate(m.report),
      ageMs: isNaN(t) ? Infinity : Math.max(0, Date.now() - t)
    };
  });
}

/* ================= Rendering ================= */

function badge(band) {
  const b = BANDS[band];
  const icon = band === "good" ? ICONS.pass : band === "warning" ? ICONS.warn : ICONS.fail;
  return '<span class="badge b-' + b.cls + '">' + icon + b.label + "</span>";
}

function render() {
  computeRows();
  renderTiles();
  renderChart();
  renderTable();
  if (state.drawer) renderDrawer();
}

function tile(label, value, sub) {
  return '<div class="tile"><div class="tile-label">' + label + '</div>' +
    '<div class="tile-value">' + value + '</div>' +
    '<div class="tile-sub">' + sub + "</div></div>";
}

function renderTiles() {
  const rows = state.rows;
  const n = rows.length;
  const avg = n ? Math.round(rows.reduce(function (s, r) { return s + r.ev.score; }, 0) / n) : 0;
  const counts = { good: 0, warning: 0, critical: 0 };
  rows.forEach(function (r) { counts[r.ev.band]++; });
  const recent = rows.filter(function (r) { return r.ageMs <= 7 * DAY; }).length;
  const pct = n ? Math.round(100 * recent / n) : 0;
  $("#tiles").innerHTML =
    tile("Fleet average", avg + '<span class="tile-unit">/100</span>', "weighted score across " + plural(n, "machine", "machines")) +
    tile('<span class="t-good">' + ICONS.pass + "</span>Compliant", counts.good, "score 90 or higher") +
    tile('<span class="t-warning">' + ICONS.warn + "</span>Needs attention", counts.warning, "score 70–89") +
    tile('<span class="t-critical">' + ICONS.fail + "</span>At risk", counts.critical, "score below 70") +
    tile("Reporting", pct + '<span class="tile-unit">%</span>', recent + " of " + n + " reported in last 7 days");
}

/* --- Chart: horizontal pass-rate bars, one per control, worst first --- */

function barPath(x, y, w, h, r) {
  r = Math.min(r, w, h / 2);
  return "M" + x + " " + y +
    "h" + (w - r) +
    "a" + r + " " + r + " 0 0 1 " + r + " " + r +
    "v" + (h - 2 * r) +
    "a" + r + " " + r + " 0 0 1 -" + r + " " + r +
    "h-" + (w - r) + "z";
}

function renderChart() {
  const box = $("#chart");
  const rows = state.rows;
  const total = rows.length;
  const stats = CONTROLS.map(function (ctrl, i) {
    return { ctrl: ctrl, passed: rows.filter(function (r) { return r.ev.results[i].pass; }).length };
  });
  stats.sort(function (a, b) { return (a.passed - b.passed) || (b.ctrl.weight - a.ctrl.weight); });

  const w = Math.max(300, box.clientWidth || 300);
  const labelW = w < 460 ? 92 : 128;
  const rightW = 46, top = 6, rowH = 30, bottom = 26;
  const innerW = w - labelW - rightW;
  const plotH = rowH * stats.length;
  const h = top + plotH + bottom;

  let s = '<svg width="' + w + '" height="' + h + '" role="img" aria-label="Pass rate per baseline control">';
  [0, 25, 50, 75, 100].forEach(function (t) {
    const x = labelW + innerW * t / 100;
    const stroke = t === 0 ? "var(--baseline)" : "var(--grid)";
    s += '<line x1="' + x + '" y1="' + top + '" x2="' + x + '" y2="' + (top + plotH) + '" stroke="' + stroke + '" stroke-width="1"/>';
    s += '<text x="' + x + '" y="' + (h - 8) + '" text-anchor="middle" font-size="11" fill="var(--muted)" style="font-variant-numeric:tabular-nums">' + t + "%</text>";
  });
  stats.forEach(function (st, i) {
    const y = top + i * rowH;
    const cy = y + rowH / 2;
    const frac = total ? st.passed / total : 0;
    const bw = innerW * frac;
    const pct = total ? Math.round(100 * frac) : 0;
    s += '<text x="' + (labelW - 10) + '" y="' + cy + '" text-anchor="end" dominant-baseline="central" font-size="12" fill="var(--ink-2)">' + esc(st.ctrl.short) + "</text>";
    if (bw > 0) s += '<path d="' + barPath(labelW, cy - 5, bw, 10, 4) + '" fill="var(--accent)"/>';
    s += '<text x="' + (labelW + bw + 8) + '" y="' + cy + '" dominant-baseline="central" font-size="11.5" fill="var(--ink-2)" style="font-variant-numeric:tabular-nums">' + pct + "%</text>";
    s += '<rect x="0" y="' + y + '" width="' + w + '" height="' + rowH + '" fill="transparent" data-tip="' +
      esc(st.ctrl.name + " — " + st.passed + "/" + total + " machines pass") + '"/>';
  });
  s += "</svg>";
  box.innerHTML = s;
}

function bindChartTooltip() {
  const box = $("#chart");
  const card = box.closest(".chart-card");
  const tip = $("#chart-tip");
  box.addEventListener("mousemove", function (e) {
    const target = e.target.closest ? e.target.closest("[data-tip]") : null;
    if (!target) { tip.hidden = true; return; }
    tip.textContent = target.getAttribute("data-tip");
    tip.hidden = false;
    const rect = card.getBoundingClientRect();
    let x = e.clientX - rect.left + 14;
    let y = e.clientY - rect.top + 14;
    const maxX = rect.width - tip.offsetWidth - 8;
    if (x > maxX) x = Math.max(8, maxX);
    tip.style.left = x + "px";
    tip.style.top = y + "px";
  });
  box.addEventListener("mouseleave", function () { tip.hidden = true; });
}

/* --- Fleet table --- */

function comparator() {
  const key = state.sort.key;
  const m = state.sort.dir === "asc" ? 1 : -1;
  if (key === "name") {
    return function (a, b) { return m * a.report.machineName.localeCompare(b.report.machineName); };
  }
  if (key === "age") {
    return function (a, b) { return m * (a.ageMs - b.ageMs); };
  }
  return function (a, b) {
    return m * (a.ev.score - b.ev.score) || a.report.machineName.localeCompare(b.report.machineName);
  };
}

function topFailing(ev) {
  const fails = ev.results.filter(function (r) { return !r.pass; });
  if (!fails.length) return null;
  fails.sort(function (a, b) { return b.control.weight - a.control.weight; });
  return fails[0].control;
}

function renderTable() {
  const rows = state.rows.slice().sort(comparator());
  $("#fleet-body").innerHTML = rows.map(function (r) {
    const overdue = r.ageMs > 7 * DAY;
    const top = topFailing(r.ev);
    return '<tr tabindex="0" data-name="' + esc(r.report.machineName) + '" aria-label="View details for ' + esc(r.report.machineName) + '">' +
      '<td class="cell-machine">' + esc(r.report.machineName) + "</td>" +
      "<td>" + esc(r.staff) + "</td>" +
      "<td>" + esc(r.client) + "</td>" +
      '<td class="cell-age">' + fmtAge(r.ageMs) +
        (overdue ? ' <span class="badge b-warning">' + ICONS.clock + "Overdue</span>" : "") + "</td>" +
      '<td class="cell-score"><strong>' + r.ev.score + "</strong>" + badge(r.ev.band) + "</td>" +
      "<td>" + (top ? esc(top.name) : '<span class="muted">—</span>') + "</td>" +
      "</tr>";
  }).join("");
  $("#fleet-sub").textContent = plural(state.rows.length, "machine", "machines") + " · click a row for details";
  renderSortIndicators();
}

function renderSortIndicators() {
  document.querySelectorAll(".th-sort").forEach(function (btn) {
    const th = btn.closest("th");
    const active = btn.dataset.key === state.sort.key;
    btn.querySelector(".sort-ind").textContent = active ? (state.sort.dir === "asc" ? "▲" : "▼") : "";
    th.setAttribute("aria-sort", active ? (state.sort.dir === "asc" ? "ascending" : "descending") : "none");
  });
}

/* --- Machine detail drawer --- */

function ctlRow(r) {
  return '<li class="ctl ' + (r.pass ? "pass" : "fail") + '">' +
    '<span class="ctl-icon">' + (r.pass ? ICONS.pass : ICONS.fail) +
      '<span class="sr-only">' + (r.pass ? "Pass" : "Fail") + "</span></span>" +
    '<div class="ctl-body">' +
      '<div class="ctl-head"><span class="ctl-name">' + esc(r.control.name) + "</span>" +
      '<span class="ctl-meta">' + esc(r.control.category) + " · " + r.control.weight + " pts</span></div>" +
      '<div class="ctl-value">' + esc(r.value) + "</div>" +
      (r.pass ? "" : '<div class="ctl-tip"><strong>Fix:</strong> ' + esc(r.control.tip) + "</div>") +
    "</div></li>";
}

function checklistText(row) {
  const fails = row.ev.results.filter(function (r) { return !r.pass; });
  const lines = [];
  lines.push("SecureDesk remediation checklist - " + row.report.machineName);
  lines.push("Staff: " + row.staff + " | Client: " + row.client);
  lines.push("Report: " + fmtDateTime(row.report.collectedAt) +
    " | Score: " + row.ev.score + "/100 (" + BANDS[row.ev.band].label + ")");
  lines.push("");
  fails.forEach(function (r, i) {
    lines.push((i + 1) + ". " + r.control.name + " (" + r.control.weight + " pts) - reported: " + r.value);
    lines.push("   Fix: " + r.control.tip);
  });
  lines.push("");
  lines.push("Generated by SecureDesk (concept demo for Neta Virtual Team).");
  return lines.join("\n");
}

function copyText(text) {
  function legacy() {
    return new Promise(function (resolve, reject) {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      ta.remove();
      if (ok) resolve(); else reject(new Error("copy failed"));
    });
  }
  if (navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard.writeText(text).catch(legacy);
  }
  return legacy();
}

function renderDrawer() {
  const row = state.rows.find(function (r) { return r.report.machineName === state.drawer; });
  const drawer = $("#drawer");
  if (!row) { closeDrawer(); return; }
  const fails = row.ev.results.filter(function (r) { return !r.pass; });
  const overdue = row.ageMs > 7 * DAY;
  drawer.setAttribute("aria-label", "Details for " + row.report.machineName);
  drawer.innerHTML =
    '<div class="drawer-head"><div>' +
      "<h2>" + esc(row.report.machineName) + "</h2>" +
      '<p class="drawer-meta">' + esc(row.staff) + " · " + esc(row.client) + "</p>" +
    "</div>" +
    '<button class="icon-btn" id="drawer-close" type="button" aria-label="Close details">✕</button></div>' +
    '<div class="drawer-score"><span class="score-big">' + row.ev.score + "<span>/100</span></span>" + badge(row.ev.band) + "</div>" +
    '<p class="drawer-meta">Report collected ' + esc(fmtDateTime(row.report.collectedAt)) +
      " (" + fmtAge(row.ageMs) + ")" +
      (overdue ? ' · <span class="badge b-warning">' + ICONS.clock + "Overdue</span>" : "") + "</p>" +
    (fails.length
      ? '<div class="drawer-actions"><button class="btn btn-primary" id="btn-copy" type="button">Email remediation checklist</button>' +
        '<p class="hint">Copies a plain-text checklist of the ' + plural(fails.length, "failing control", "failing controls") + " to paste into an email.</p></div>"
      : '<p class="all-pass">' + ICONS.pass + "All 10 controls passing</p>") +
    '<ul class="ctl-list">' + row.ev.results.map(ctlRow).join("") + "</ul>";

  $("#drawer-close").addEventListener("click", closeDrawer);
  const copyBtn = $("#btn-copy");
  if (copyBtn) {
    copyBtn.addEventListener("click", function () {
      copyText(checklistText(row)).then(function () {
        copyBtn.textContent = "Copied ✓";
        setTimeout(function () { copyBtn.textContent = "Email remediation checklist"; }, 1800);
      }).catch(function () {
        showToast("Copy failed — your browser blocked clipboard access");
      });
    });
  }
}

function openDrawer(name) {
  state.drawer = name;
  state.lastFocus = document.activeElement;
  renderDrawer();
  $("#drawer").classList.add("open");
  $("#drawer-backdrop").hidden = false;
  const close = $("#drawer-close");
  if (close) close.focus();
}

function closeDrawer() {
  state.drawer = null;
  $("#drawer").classList.remove("open");
  $("#drawer-backdrop").hidden = true;
  if (state.lastFocus && typeof state.lastFocus.focus === "function") state.lastFocus.focus();
  state.lastFocus = null;
}

/* ================= Toast & banner ================= */

let toastTimer = null;
function showToast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { t.hidden = true; }, 2600);
}

function showBanner(msg) {
  $("#banner-msg").textContent = msg;
  $("#banner").hidden = false;
}
function hideBanner() { $("#banner").hidden = true; }

/* ================= Import flow ================= */

function validateReport(d) {
  if (!d || typeof d !== "object" || Array.isArray(d)) {
    return "That JSON doesn't look like a SecureDesk report (expected an object).";
  }
  if (d.schema !== undefined && d.schema !== "securedesk/1") {
    return "Unsupported report version \"" + String(d.schema) + "\" — this dashboard reads securedesk/1 reports.";
  }
  if (typeof d.machineName !== "string" || !d.machineName.trim()) {
    return "The report is missing its machineName — was it generated by audit.ps1?";
  }
  if (!d.checks || typeof d.checks !== "object" || Array.isArray(d.checks)) {
    return "The report is missing its checks section — was it generated by audit.ps1?";
  }
  return null;
}

function upsertReport(rep) {
  rep.machineName = rep.machineName.trim();
  if (typeof rep.collectedAt !== "string" || isNaN(Date.parse(rep.collectedAt))) {
    rep.collectedAt = new Date().toISOString();
  }
  const i = state.machines.findIndex(function (m) {
    return String(obj(m.report).machineName).toLowerCase() === rep.machineName.toLowerCase();
  });
  let existed = false;
  if (i >= 0) {
    state.machines[i].report = rep;
    existed = true;
  } else {
    state.machines.push({
      staff: (typeof rep.userName === "string" && rep.userName.trim()) || "Unassigned",
      client: "Unassigned",
      report: rep
    });
  }
  saveMachines(state.machines);
  render();
  const ev = evaluate(rep);
  showToast((existed ? "Updated " : "Added ") + rep.machineName + " — score " + ev.score + "/100 (" + BANDS[ev.band].label + ")");
}

function importText(text) {
  hideBanner();
  let data;
  try {
    // Strip the UTF-8 BOM that PowerShell 5.1's Out-File -Encoding utf8 prepends.
    data = JSON.parse(String(text).replace(/^\uFEFF/, ""));
  } catch (e) {
    showBanner("That file isn't valid JSON — re-run audit.ps1 and import the generated report file.");
    return;
  }
  const err = validateReport(data);
  if (err) { showBanner(err); return; }
  upsertReport(data);
}

/* ================= Download audit script ================= */

function downloadScript() {
  const blob = new Blob([AUDIT_PS1], { type: "text/plain" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "audit.ps1";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  showToast("audit.ps1 downloaded — run it in PowerShell on the workstation");
}

/* ================= Init ================= */

function init() {
  state.machines = loadMachines();

  // Theme toggle
  $("#btn-theme").addEventListener("click", function () {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("nvt.theme", next); } catch (e) { /* ignore */ }
  });

  // Header actions
  $("#btn-download").addEventListener("click", downloadScript);
  $("#btn-import").addEventListener("click", function () { $("#file-input").click(); });
  $("#file-input").addEventListener("change", function () {
    const file = this.files && this.files[0];
    this.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function () { importText(reader.result); };
    reader.onerror = function () { showBanner("Could not read that file — try selecting it again."); };
    reader.readAsText(file);
  });
  $("#btn-sample").addEventListener("click", function () {
    hideBanner();
    upsertReport(sampleReport());
  });
  $("#banner-close").addEventListener("click", hideBanner);
  $("#btn-reset").addEventListener("click", function () {
    try { localStorage.removeItem(LS_KEY); } catch (e) { /* ignore */ }
    location.reload();
  });

  // Table sorting
  document.querySelectorAll(".th-sort").forEach(function (btn) {
    btn.addEventListener("click", function () {
      const key = btn.dataset.key;
      if (state.sort.key === key) {
        state.sort.dir = state.sort.dir === "asc" ? "desc" : "asc";
      } else {
        state.sort = { key: key, dir: key === "age" ? "desc" : "asc" };
      }
      renderTable();
    });
  });

  // Row click / keyboard -> drawer
  const body = $("#fleet-body");
  body.addEventListener("click", function (e) {
    const tr = e.target.closest("tr[data-name]");
    if (tr) openDrawer(tr.dataset.name);
  });
  body.addEventListener("keydown", function (e) {
    if (e.key !== "Enter" && e.key !== " ") return;
    const tr = e.target.closest("tr[data-name]");
    if (tr) { e.preventDefault(); openDrawer(tr.dataset.name); }
  });

  // Drawer dismissal
  $("#drawer-backdrop").addEventListener("click", closeDrawer);
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && state.drawer) closeDrawer();
  });

  // Re-render the chart on resize (width-dependent layout)
  let resizeTimer = null;
  window.addEventListener("resize", function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(renderChart, 150);
  });

  bindChartTooltip();
  render();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}
