<#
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
