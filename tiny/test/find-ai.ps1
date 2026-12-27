# find-ai.ps1 <makers|npm|winget|editor>: puts the AI programs on this Windows as their makers say, each in a shell of its own, and writes down what Windows itself finds afterwards. Only for a machine that is thrown away.
param([string]$How)
$ErrorActionPreference = 'Continue'; $ProgressPreference = 'SilentlyContinue'; $before = $env:Path
function Do-It($name, $line) { Write-Host "== $name"; $p = Start-Process powershell -ArgumentList '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', $line -PassThru -NoNewWindow; if (-not $p.WaitForExit(240000)) { Write-Host "$name did not end in four minutes"; & taskkill /PID $p.Id /T /F | Out-Null } }
$winget = 'winget install --exact --accept-source-agreements --accept-package-agreements --disable-interactivity --id '
if ($How -eq 'makers') {
  Do-It 'Claude Code' 'irm https://claude.ai/install.ps1 | iex'
  Do-It 'Codex' 'irm https://chatgpt.com/codex/install.ps1 | iex'
  Do-It 'Grok' 'irm https://x.ai/cli/unified/install.ps1 | iex'
  Do-It 'Kimi' 'irm https://code.kimi.com/kimi-code/install.ps1 | iex'
  Do-It 'Cursor' "irm 'https://cursor.com/install?win32=true' | iex"
}
if ($How -eq 'npm') {
  # where npm puts them for somebody who changed nothing
  Do-It 'npm' 'npm config set prefix "$env:APPDATA\npm"; npm i -g @anthropic-ai/claude-code @openai/codex @github/copilot @opencode/cli@latest'
}
if ($How -eq 'winget') { Do-It 'Claude Code' ($winget + 'Anthropic.ClaudeCode'); Do-It 'Codex' ($winget + 'OpenAI.Codex'); Do-It 'Copilot' ($winget + 'GitHub.Copilot') }
if ($How -eq 'editor') {
  Do-It 'VS Code' ($winget + 'Microsoft.VisualStudioCode --scope user')
  $code = "$env:LOCALAPPDATA\Programs\Microsoft VS Code\bin\code.cmd"; Do-It 'its extensions' "& '$code' --install-extension anthropic.claude-code --force; & '$code' --install-extension openai.chatgpt --force"
}
$env:Path = (@([Environment]::GetEnvironmentVariable('Path', 'User'), [Environment]::GetEnvironmentVariable('Path', 'Machine'), "$env:USERPROFILE\.local\bin", "$env:APPDATA\npm") -join ';')
$there = @(); foreach ($n in 'claude', 'codex', 'grok', 'kimi', 'cursor-agent', 'copilot', 'opencode') {
  $c = Get-Command $n -CommandType Application -ErrorAction SilentlyContinue | Where-Object { $_.Source -notmatch 'WindowsApps' } | Select-Object -First 1; if ($c) { Write-Host "Windows finds $n at $($c.Source)"; $there += $n -replace '-agent', '' }
}
if ($How -eq 'editor') {
  foreach ($x in @('claude', 'anthropic.claude-code-*', 'claude.exe'), @('codex', 'openai.chatgpt-*', 'codex.exe')) { $f = Get-ChildItem "$env:USERPROFILE\.vscode\extensions\$($x[1])" -Recurse -Filter $x[2] -ErrorAction SilentlyContinue | Select-Object -First 1; if ($f) { Write-Host "The extension brings $($x[0]) at $($f.FullName)"; $there += $x[0] } }
}
Write-Host "to be found: $there"; "EXPECT=$($there -join ' ')" | Out-File $env:GITHUB_ENV -Append -Encoding utf8
$new = ($env:Path -split ';' | Where-Object { $_ -and ($before -split ';') -notcontains $_ }); Write-Host "new in PATH, and not known to an app that runs already: $($new -join ' ; ')"
if (-not $there.Count) { Write-Host '::error::nothing was installed'; exit 1 }
exit 0
