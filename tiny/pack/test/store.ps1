# The package for the Store on a Windows of GitHub: signed with a certificate made on the spot, installed, opened, asked as Claude asks it, removed, and put through Microsoft's own check.
#   powershell -File tiny/pack/test/store.ps1 -Arch x64|arm64
param([Parameter(Mandatory)][ValidateSet('x64', 'arm64')][string]$Arch, [string]$From = 'dist-tiny')
$ErrorActionPreference = 'Stop'; if ($env:CI -ne 'true') { throw 'This installs a certificate and an app. It is only for the machines of GitHub.' }
$pkg = (Get-ChildItem "$From\*-store-$Arch.msix").FullName; if (-not $pkg) { throw 'there is no package' }
[xml]$m = Get-Content "$From\store-$Arch\box\AppxManifest.xml" -Encoding UTF8; $name = $m.Package.Identity.Name; $who = $m.Package.Identity.Publisher
if ($m.Package.Identity.Version -notmatch '^[1-9]\d*\.\d+\.\d+\.0$') { throw "the Store does not take the number $($m.Package.Identity.Version)" }

'--- signed'; $c = New-SelfSignedCertificate -Type Custom -Subject $who -KeyUsage DigitalSignature -CertStoreLocation Cert:\CurrentUser\My -TextExtension @('2.5.29.37={text}1.3.6.1.5.5.7.3.3', '2.5.29.19={text}')
Export-Certificate -Cert $c -FilePath "$env:RUNNER_TEMP\test.cer" | Out-Null; Import-Certificate "$env:RUNNER_TEMP\test.cer" -CertStoreLocation Cert:\LocalMachine\TrustedPeople | Out-Null
$tool = Get-ChildItem 'C:\Program Files (x86)\Windows Kits\10\bin' -Recurse -Filter signtool.exe | Where-Object FullName -match '\\(x64|arm64)\\' | Sort-Object FullName -Descending | Select-Object -First 1
$mine = "$env:RUNNER_TEMP\signed.msix"; Copy-Item $pkg $mine; & $tool.FullName sign /fd SHA256 /sha1 $c.Thumbprint $mine; if ($LASTEXITCODE) { throw 'signtool did not sign it' }

'--- installed'; Add-AppxPackage $mine; $p = Get-AppxPackage $name; if (-not $p) { throw 'it is not installed' }; $p | Format-List Name, Version, Architecture, PackageFamilyName, InstallLocation; $failed = @()
$app = Join-Path $p.InstallLocation 'app'; $exe = Join-Path $app 'SwoopDive.exe'; $kept = Join-Path $env:LOCALAPPDATA "Packages\$($p.PackageFamilyName)"

'--- opened'; Start-Process "shell:AppsFolder\$($p.PackageFamilyName)!SwoopDive"; $end = (Get-Date).AddSeconds(60); $w = $null
# its windows and what stands in them: a box that says why it could not start is a window too
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes; $any = [System.Windows.Automation.Condition]::TrueCondition
function Windows-Of { foreach ($x in @(Get-Process SwoopDive -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "$($p.InstallLocation)*" })) { $c = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ProcessIdProperty, [int]$x.Id); [System.Windows.Automation.AutomationElement]::RootElement.FindAll('Children', $c) } }
function Say-Windows { foreach ($x in @(Windows-Of)) { "window: $($x.Current.Name)"; $x.FindAll('Descendants', $any) | ForEach-Object { $_.Current.Name } | Where-Object { $_ } | Select-Object -First 12 | ForEach-Object { "   $_" } } }
do { Start-Sleep 2; $w = @(Windows-Of | Where-Object { $_.Current.Name -eq 'SwoopDive' -or $_.Current.Name -like '*could not start*' }) } until ($w -or (Get-Date) -gt $end)
Start-Sleep 5; Say-Windows; if (-not $w) { $failed += 'no window came within a minute' } elseif ($w | Where-Object { $_.Current.Name -like '*could not start*' }) { $failed += 'it could not start' }
if (-not @(Windows-Of | Where-Object { $_.Current.Name -eq 'SwoopDive' })) { $failed += 'its window did not stay open' }

'--- it knows that it is the copy from the Store: it asks for the yes first, that yes can be taken back, the tick for robot checks is there and off, and the start at login is not offered'
# Read and pressed through the tree for screen readers, in which nothing hidden stands. Each page is known by a row that every copy has, so that an empty page is not taken for a right one.
function Row([string]$like, [int]$seconds = 30) { $to = (Get-Date).AddSeconds($seconds); do { foreach ($x in @(Windows-Of | Where-Object { $_.Current.Name -eq 'SwoopDive' })) { foreach ($d in $x.FindAll('Descendants', $any)) { if ($d.Current.Name -like $like) { return $d } } }; Start-Sleep 1 } until ((Get-Date) -gt $to) }
function Press([string]$like) { $r = Row $like; if (-not $r) { return "`"$like`" is not there" }; $o = $null; foreach ($k in [System.Windows.Automation.InvokePattern]::Pattern, [System.Windows.Automation.SelectionItemPattern]::Pattern) { if ($r.TryGetCurrentPattern($k, [ref]$o)) { if ($o -is [System.Windows.Automation.InvokePattern]) { $o.Invoke() } else { $o.Select() }; Start-Sleep 2; return } }; "`"$like`" cannot be pressed" }
function Ticked([string]$like) { foreach ($x in @(Windows-Of | Where-Object { $_.Current.Name -eq 'SwoopDive' })) { foreach ($d in $x.FindAll('Descendants', $any)) { $o = $null; if ($d.Current.Name -like $like -and $d.TryGetCurrentPattern([System.Windows.Automation.TogglePattern]::Pattern, [ref]$o)) { return [string]$o.Current.ToggleState } } }; 'no tick that can be read' }
foreach ($step in @(
  @{ press = 'Start without voices*' },
  @{ press = 'Yes, my AI may see my screen*' },
  @{ press = 'Permissions'; there = 'Let SwoopDive answer what the computer itself asks*', 'Take it back*', 'Allow SwoopDive to solve CAPTCHAs*'; off = 'Allow SwoopDive to solve CAPTCHAs*' },
  @{ press = 'General'; there = 'Keep this computer awake*', 'Factory settings*'; gone = '*when I sign in*' })) {
  $e = Press $step.press; if ($e) { $failed += "the Store copy: $e"; Say-Windows; break }
  foreach ($x in $step.there) { if (Row $x) { "right  $($step.press): $x is there" } else { $failed += "the Store copy, after $($step.press): `"$x`" is not there" } }
  foreach ($x in $step.off) { $s = Ticked $x; if ($s -eq 'Off') { "right  $($step.press): $x is off" } else { $failed += "the Store copy, after $($step.press): `"$x`" should be off, it is $s" } }
  foreach ($x in $step.gone) { if (Row $x 1) { $failed += "the Store copy, after $($step.press): `"$x`" is there, and it must not be" } else { "right  $($step.press): $x is not there" } }
}

'--- asked as Claude asks it: with the program and the words that a version with Electron has written into its settings'
Set-Content in.txt '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"test","version":"1"}}}' -Encoding ascii
Set-Content try.cmd "@set ELECTRON_RUN_AS_NODE=1`r`n@`"$exe`" `"$app\resources\app\core\bin\swoopdive.js`" mcp < `"$PWD\in.txt`" > `"$PWD\out.txt`" 2>&1" -Encoding ascii
Invoke-CommandInDesktopPackage -PackageFamilyName $p.PackageFamilyName -AppId SwoopDive -Command cmd.exe -Args "/c `"$PWD\try.cmd`""; $end = (Get-Date).AddSeconds(40)
do { Start-Sleep 2; $said = Get-Content out.txt -Raw -ErrorAction SilentlyContinue } until ($said -match 'serverInfo' -or (Get-Date) -gt $end)
if ($said) { $said.Substring(0, [Math]::Min(400, $said.Length)) }; if ($said -notmatch 'serverInfo') { $failed += 'it does not answer as the program for Claude' }

'--- removed'; Get-Process SwoopDive -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "$($p.InstallLocation)*" } | Stop-Process -Force; Start-Sleep 2; Remove-AppxPackage $p.PackageFullName; Start-Sleep 3
if (Get-AppxPackage $name) { $failed += 'it is still installed' }; if (Test-Path $kept) { $failed += "$kept is still there" }

"--- Microsoft's own check"; $kit = 'C:\Program Files (x86)\Windows Kits\10\App Certification Kit\appcert.exe'
if (Test-Path $kit) {
  $report = "$env:RUNNER_TEMP\certification.xml"; $ErrorActionPreference = 'Continue'; & $kit reset | Out-Null; & $kit test -appxpackagepath $mine -reportoutputpath $report | Out-Null
  if (Test-Path $report) {
    [xml]$r = Get-Content $report; "OVERALL: $($r.REPORT.OVERALL_RESULT)"
    $r.REPORT.REQUIREMENTS.REQUIREMENT | ForEach-Object { $_.TEST } | Where-Object { $_.RESULT.InnerText -notmatch 'PASS' } | ForEach-Object { "$($_.RESULT.InnerText.Trim())  $($_.NAME)$(if ($_.OPTIONAL -eq 'TRUE') { ' (optional)' })"; $_.MESSAGES.MESSAGE | Select-Object -First 8 | ForEach-Object { "    $($_.TEXT)" } }
  } else { 'it gave no report' }
} else { 'the kit is not on this machine' }
if ($failed) { $failed | ForEach-Object { "FAILED  $_" }; exit 1 }; 'all of it is as it should be'; exit 0
