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
if (Select-String -Path (Join-Path $app 'resources\app\engine.js') -Pattern 'argv\.includes\(.--allow-captcha' -Quiet) { $failed += 'the Store copy has the switch for robot checks' }

'--- opened'; Start-Process "shell:AppsFolder\$($p.PackageFamilyName)!SwoopDive"; $end = (Get-Date).AddSeconds(60); $w = $null
# its windows and what stands in them: a box that says why it could not start is a window too
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes; $any = [System.Windows.Automation.Condition]::TrueCondition
function Windows-Of { foreach ($x in @(Get-Process SwoopDive -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "$($p.InstallLocation)*" })) { $c = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ProcessIdProperty, [int]$x.Id); [System.Windows.Automation.AutomationElement]::RootElement.FindAll('Children', $c) } }
function Say-Windows { foreach ($x in @(Windows-Of)) { "window: $($x.Current.Name)"; $x.FindAll('Descendants', $any) | ForEach-Object { $_.Current.Name } | Where-Object { $_ } | Select-Object -First 12 | ForEach-Object { "   $_" } } }
do { Start-Sleep 2; $w = @(Windows-Of | Where-Object { $_.Current.Name -eq 'SwoopDive' -or $_.Current.Name -like '*could not start*' }) } until ($w -or (Get-Date) -gt $end)
Start-Sleep 5; Say-Windows; if (-not $w) { $failed += 'no window came within a minute' } elseif ($w | Where-Object { $_.Current.Name -like '*could not start*' }) { $failed += 'it could not start' }
if (-not @(Windows-Of | Where-Object { $_.Current.Name -eq 'SwoopDive' })) { $failed += 'its window did not stay open' }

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
