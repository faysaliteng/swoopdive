# who.ps1 on|say: who starts the window of wsl.exe that takes the keyboard on GitHub's ARM machine? Windows writes down every start of a program itself, with its parent and its line, so nobody has to be quick enough to see it.
# Only for the machines of GitHub, which are thrown away afterwards.
param([string]$what)
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted') { 'only on a machine of GitHub'; exit 1 }
if ($what -eq 'on') {
  auditpol /set /subcategory:"{0CCE922B-69AE-11D9-BED3-505054503030}" /success:enable
  reg add 'HKLM\Software\Microsoft\Windows\CurrentVersion\Policies\System\Audit' /v ProcessCreationIncludeCmdLine_Enabled /t REG_DWORD /d 1 /f
  wevtutil sl Security /ms:268435456
  exit 0
}
$all = @(Get-WinEvent -FilterHashtable @{ LogName = 'Security'; Id = 4688 } -Oldest | ForEach-Object { $p = $_.Properties; [pscustomobject]@{ t = $_.TimeCreated; id = [uint64]$p[4].Value; name = [string]$p[5].Value; by = [uint64]$p[7].Value; line = [string]$p[8].Value; parent = [string]$p[13].Value } })
"who: $($all.Count) starts written down, from $($all[0].t.ToString('HH:mm:ss')) to $($all[-1].t.ToString('HH:mm:ss'))"
function Short($e) { $l = $e.line; if ($l.Length -gt 230) { $l = $l.Substring(0, 230) + ' ...' }; "$($e.t.ToString('HH:mm:ss.fff')) $($e.id) $($e.name.Split('\')[-1]) [$l]" }
$at = @{}; $n = 0
for ($i = 0; $i -lt $all.Count; $i++) {
  $e = $all[$i]
  if ($e.name -match '\\(wsl|wslg|wslhost|wslinstall|wslinstaller|WindowsTerminal)\.exe$' -or $e.name -match '(System32|SysWOW64|WindowsApps)\\bash\.exe$') {
    $n++; if ($n -le 40) {
      "who: === $(Short $e)"; $x = $e; $j = $i
      for ($k = 0; $k -lt 10; $k++) { $up = $null; for ($m = $j - 1; $m -ge 0; $m--) { if ($all[$m].id -eq $x.by) { $up = $all[$m]; $j = $m; break } }; if (-not $up) { "who:     <- $($x.by) $($x.parent) (was there before)"; break }; "who:     <- $(Short $up)"; $x = $up }
    }
  }
}
"who: $n starts of wsl, Terminal or the system's bash"
'who: what SwoopDive itself has started, each line once'
$all | Where-Object { $_.parent -match 'swoopdive' } | Group-Object { ($_.name.Split('\')[-1]) + ' ' + ($_.line -replace '\d{3,}', '#').Substring(0, [Math]::Min(170, ($_.line -replace '\d{3,}', '#').Length)) } | ForEach-Object { "who:   $($_.Count) x $($_.Name)" }
exit 0
