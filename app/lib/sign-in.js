'use strict';
/**
 * Signing in to a plan, from the page AI: the maker's own program is started with its own command for that, in a terminal window that the user sees. It opens the maker's page in the browser, and the user signs in
 * there themselves. SwoopDive types nothing into it, reads nothing of it and keeps nothing: it only learns that the program has ended. With `setUp` the maker's own line that installs it runs before, in the same
 * window; the page shows that line first. Whether somebody is signed in is asked of those programs that can say so, by their own command; only their yes or no is looked at.
 */
const fs = require('fs'); const os = require('os'); const path = require('path');
/** The makers' commands for it. */
const LOGIN = { claude: ['auth', 'login'], codex: ['login'], grok: ['login'], kimi: ['login'], cursor: ['login'], copilot: ['login'], opencode: ['auth', 'login'] };
const STATUS = { claude: ['auth', 'status'], codex: ['login', 'status'], cursor: ['status', '--format', 'json'] };
/** Cursor ends well in any case and says it in words, among others about the person. Only its yes or no is taken out of them; null when neither stands there. */
const SAYS = { cursor: (t) => { const m = /"isAuthenticated"\s*:\s*(true|false)/.exec(t); return m ? m[1] === 'true' : null; } };
/** The makers' own lines that install them: on Windows, and elsewhere. */
const SETS = {
  claude: ['irm https://claude.ai/install.ps1 | iex', 'curl -fsSL https://claude.ai/install.sh | bash'], codex: ['irm https://chatgpt.com/codex/install.ps1 | iex', 'curl -fsSL https://chatgpt.com/codex/install.sh | sh'], grok: ['irm https://x.ai/cli/unified/install.ps1 | iex', 'curl -fsSL https://x.ai/cli/unified/install.sh | bash'],
  kimi: ['irm https://code.kimi.com/kimi-code/install.ps1 | iex', 'curl -fsSL https://code.kimi.com/kimi-code/install.sh | bash'], cursor: ["irm 'https://cursor.com/install?win32=true' | iex", 'curl https://cursor.com/install -fsS | bash'], copilot: ['winget install GitHub.Copilot', 'curl -fsSL https://gh.io/copilot-install | bash'],
};
const lineOf = (id, platform) => (SETS[id] || [])[platform === 'win32' ? 0 : 1] || '';
const LONGEST = 20 * 60000; const q = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`; const inCmd = (s) => String(s).replace(/%/g, '%%'); const shown = (s) => inCmd(s).replace(/[&|<>^()]/g, '^$&');
const FIRST = (name) => `This is ${name}, the program of its maker. Sign in on the page that opens in your browser.`; const LAST = 'You can close this window now and go back to SwoopDive.';

/** What stands in the file that the terminal runs. `command`: where the program is, '' when it is to be installed first; then it is looked for in the places where the makers put it. */
function script({ id, name, command, platform, done, setUp = false }) {
  const args = LOGIN[id]; const line = setUp ? lineOf(id, platform) : ''; const cmd = command || { cursor: 'cursor-agent' }[id] || id; if (!args || (!command && !line)) return '';
  if (platform === 'win32') {
    const has = ['%USERPROFILE%\\.local\\bin', '%USERPROFILE%\\.grok\\bin', '%USERPROFILE%\\.kimi-code\\bin', '%LOCALAPPDATA%\\cursor-agent', '%LOCALAPPDATA%\\Programs\\OpenAI\\Codex\\bin', '%LOCALAPPDATA%\\GitHubCopilotCLI', '%LOCALAPPDATA%\\Microsoft\\WinGet\\Links'].join(';');
    return ['@echo off', 'chcp 65001 >nul', `echo ${shown(FIRST(name))}`, ...(line ? [`echo First it is installed, with its maker's own line: ${shown(line)}`, /^winget /.test(line) ? `call ${line}` : `powershell -NoProfile -ExecutionPolicy Bypass -Command "${inCmd(line)}"`, `set "PATH=%PATH%;${has}"`] : []), 'echo.', `call "${inCmd(cmd)}" ${args.join(' ')}`, `>"${inCmd(done)}" echo %errorlevel%`, 'echo.', `echo ${LAST}`, ''].join('\r\n');
  }
  return ['#!/bin/bash', `clear; echo ${q(FIRST(name))}`, ...(line ? [`echo ${q(`First it is installed, with its maker's own line: ${line}`)}`, line, 'export PATH="$HOME/.local/bin:$HOME/.grok/bin:$HOME/.kimi-code/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"'] : []), 'echo', `${q(cmd)} ${args.join(' ')}`, `echo $? > ${q(done)}`, `echo; echo ${q(LAST)}`, ''].join('\n');
}
/** What opens it in a terminal: Terminal on a Mac, the command window on Windows, the terminal of the desktop on Linux. The folder is where it is started, so that no path has to go through a second shell. */
function openers(platform, file, name) {
  if (platform === 'darwin') return [['/usr/bin/open', ['-a', 'Terminal', file]]]; if (platform === 'win32') return [['cmd.exe', ['/d', '/c', 'start', `Sign in to ${name}`, 'cmd.exe', '/d', '/k', path.win32.basename(file)]]];
  return [['x-terminal-emulator', ['-e', '/bin/bash', file]], ['gnome-terminal', ['--', '/bin/bash', file]], ['konsole', ['-e', '/bin/bash', file]], ['xterm', ['-e', '/bin/bash', file]]];
}
function createSignIn({ platform = process.platform, spawn = (...a) => require('child_process').spawn(...a), every = 1000, tmp = os.tmpdir(), longest = LONGEST } = {}) {
  let turn = 0; const later = (ms) => new Promise((r) => { setTimeout(r, ms); });
  /** '' when it runs, otherwise why not. A terminal may stay open as long as the window does, so its end is not waited for. */
  const starts = (exe, args, dir) => new Promise((r) => { let c; const t = setTimeout(() => r(''), 2500); const end = (why) => { clearTimeout(t); r(why); }; try { c = spawn(exe, args, { cwd: dir, stdio: 'ignore', windowsHide: true }); } catch (e) { end(String(e.message || e)); return; } c.on('error', (e) => end(String(e.message || e))); c.on('exit', (n) => end(n ? `it ended with ${n}` : '')); });
  /** → { ok, error, over }: ok when the program ended well. A newer sign-in ends the waiting for an older one, and so does `stop()`; then `over` is true. */
  async function begin({ id, name, command = '', setUp = false }) {
    const mine = ++turn; const dir = fs.mkdtempSync(path.join(tmp, 'swoopdive-sign-in-')); const done = path.join(dir, 'done'); const text = script({ id, name, command, platform, done, setUp }); if (!text) return { ok: false, error: `${name} has no sign-in that SwoopDive can open.` };
    const file = path.join(dir, platform === 'win32' ? 'sign-in.cmd' : 'sign-in.command'); fs.writeFileSync(file, text, { mode: 0o700 }); let why = ''; for (const [exe, args] of openers(platform, file, name)) { why = await starts(exe, args, dir); if (!why) break; }
    if (why) return { ok: false, error: `No terminal could be opened (${why.slice(0, 120)}). Open one yourself, type ${path.basename(command || id).replace(/\.\w+$/, '')} and sign in. Then press “Use”.` };
    for (const t0 = Date.now(); Date.now() - t0 < longest;) { if (mine !== turn) return { ok: false, over: true, error: 'SwoopDive does not wait for the sign-in any more.' }; let r = ''; try { r = fs.readFileSync(done, 'utf8').replace(/[^\d-]/g, ''); } catch (_) { /* not yet */ } if (r) return r === '0' ? { ok: true } : { ok: false, error: `${name} did not finish the sign-in. Its window says why.` }; await later(every); }
    return { ok: false, error: `Nobody signed in to ${name} within 20 minutes.` };
  }
  /** true, false, or null when it cannot say so. */
  const signedIn = ({ id, command, ms = 9000 }) => new Promise((r) => {
    if (!STATUS[id] || !command) { r(null); return; } let c; const cmd = platform === 'win32' && /\.(?:cmd|bat)$/i.test(command); const t = setTimeout(() => { try { c.kill(); } catch (_) { /* gone */ } r(null); }, ms);
    try { c = spawn(cmd ? `"${command}"` : command, STATUS[id], { stdio: SAYS[id] ? ['ignore', 'pipe', 'ignore'] : 'ignore', windowsHide: true, ...(cmd ? { shell: true } : {}) }); } catch (_) { clearTimeout(t); r(null); return; } let out = ''; if (SAYS[id] && c.stdout) c.stdout.on('data', (b) => { if (out.length < 20000) out += b; });
    c.on('error', () => { clearTimeout(t); r(null); }); c.on(SAYS[id] ? 'close' : 'exit', (n) => { clearTimeout(t); r(SAYS[id] ? SAYS[id](out) : n === 0 ? true : n === 1 ? false : null); });
  });
  return { begin, signedIn, stop: () => { turn++; } };
}
module.exports = { createSignIn, script, openers, lineOf, LOGIN, SETS };
