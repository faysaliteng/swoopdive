'use strict';
require('./helpers/by-hand');
/**
 * "Show me once" on a real desktop of Linux or Windows: a made-up person writes in the editor, reckons with the calculator and types a password, the recorder of the helper listens (`--record`),
 * and the steps it wrote down are then done again without anybody. It takes over the mouse and the keyboard, so it is no unit test:
 *   sh scripts/linux-desk.sh node test/record-live.js [folder for the pictures]        (Linux; sudo apt install mousepad gnome-calculator zenity)
 *   node test/record-live.js [folder for the pictures]                                 (Windows)
 */
const fs = require('fs'); const os = require('os'); const path = require('path'); const { spawn } = require('child_process'); const win = process.platform === 'win32';
if (!win && (process.platform !== 'linux' || !process.env.DISPLAY)) { console.error('This check needs Windows, or Linux with an X server.'); process.exit(2); }
const dd = require('..'); const { createNativeFor } = require('../src/native'); const { buildSnapshot } = require('../src/ax-snapshot'); const { createSwoopDiveTools } = require('../src/mcp'); const { createOwnJobs } = require('../src/own/jobs'); const { ear, recordHelper } = require('../src/own/record');
const OUT = path.resolve(process.argv[2] || 'record-pictures'); fs.mkdirSync(OUT, { recursive: true }); if (!win) process.env.XDG_DATA_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'record-live-')); // Mousepad would offer what another test has left there
const native = createNativeFor(); const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); }); let bad = 0; const SECRET = 'made-up-hunter2';
async function check(name, fn) { const t = Date.now(); try { const note = await fn(); console.log(`ok   ${name} (${Date.now() - t} ms)${note ? `: ${note}` : ''}`); } catch (e) { bad++; console.log(`FAIL ${name} (${Date.now() - t} ms): ${(e && e.message) || e}`); try { await native.watchStart({}); fs.writeFileSync(path.join(OUT, `failed-${name.replace(/\W+/g, '-').slice(0, 40)}.jpg`), Buffer.from((await native.frame({ quality: 0.7 })).jpeg, 'base64')); await native.watchStop(); } catch (_) { /* no picture then */ } } }
const must = (ok, why) => { if (!ok) throw new Error(why); }; async function until(fn, ms, why) { const t = Date.now(); while (Date.now() - t < ms) { let r = null; try { r = await fn(); } catch (_) { /* not there yet */ } if (r) return r; await sleep(120); } throw new Error(why); }
const EDITOR = win ? 'Notepad' : 'Mousepad'; const view = async (app) => buildSnapshot(await native.tree({ app }), {}); const field = (s) => s.nodes.find((n) => /AXText(Field|Area)/.test(n.role) && n.w > 100); async function textOf(app) { const s = await native.tree({ app }); const e = field(s); return e ? (await native.node({ snap: s.snap, index: e.i, action: 'text' })).text : ''; }

/**
 * The hands of the made-up person. On Linux the helper's own: they come through the X server like every other device. On Windows its input carries a mark by which the recorder leaves it out,
 * so a few lines of PowerShell press the keys there, without the mark.
 */
const PS = `Add-Type -Namespace P -Name H -MemberDefinition '[DllImport("user32.dll")] public static extern void keybd_event(byte k, byte s, uint f, UIntPtr e); [DllImport("user32.dll")] public static extern void mouse_event(uint f, int x, int y, uint d, UIntPtr e); [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y); [DllImport("user32.dll")] public static extern short VkKeyScan(char c); [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();'
[void][P.H]::SetProcessDPIAware(); $z = [UIntPtr]::Zero
function Tap([int[]]$v) { foreach ($k in $v) { [P.H]::keybd_event($k, 0, 0, $z); Start-Sleep -Milliseconds 15 }; for ($i = $v.Length - 1; $i -ge 0; $i--) { [P.H]::keybd_event($v[$i], 0, 2, $z) }; Start-Sleep -Milliseconds 35 }
while ($null -ne ($l = [Console]::In.ReadLine())) { $o = $l | ConvertFrom-Json; if ($o.do -eq 'click') { [void][P.H]::SetCursorPos($o.x - 6, $o.y - 3); Start-Sleep -Milliseconds 120; [void][P.H]::SetCursorPos($o.x, $o.y); [P.H]::mouse_event(1, 1, 0, 0, $z); Start-Sleep -Milliseconds 450; [P.H]::mouse_event(2, 0, 0, 0, $z); Start-Sleep -Milliseconds 40; [P.H]::mouse_event(4, 0, 0, 0, $z) }
elseif ($o.do -eq 'type') { foreach ($c in $o.text.ToCharArray()) { $s = [P.H]::VkKeyScan($c); if ($s -band 256) { Tap @(16, ($s -band 255)) } else { Tap @($s -band 255) } } } else { Tap $o.keys }; [Console]::Out.WriteLine('done') }`;
const VK = { ctrl: 17, alt: 18, shift: 16, return: 13, tab: 9, escape: 27, a: 65, n: 78, c: 67 };
function hands() {
  if (!win) return { click: async (p) => { await native.move({ x: p.x - 6, y: p.y - 3 }); await sleep(150); await native.move({ x: p.x, y: p.y }); await sleep(450); await native.clickAt({ x: p.x, y: p.y }); }, type: (text) => native.type({ text, keyDelayMs: 25 }), key: (combo) => native.key({ combo }), end() {} };
  const c = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', PS], { stdio: ['pipe', 'pipe', 'inherit'] }); const wait = []; let b = ''; c.stdout.setEncoding('utf8'); c.stdout.on('data', (d) => { b += d; for (let i = b.indexOf('\n'); i >= 0; i = b.indexOf('\n')) { b = b.slice(i + 1); const f = wait.shift(); if (f) f(); } });
  const say = (o) => new Promise((r) => { wait.push(r); c.stdin.write(`${JSON.stringify(o)}\n`); }); return { click: (p) => say({ do: 'click', x: Math.round(p.x), y: Math.round(p.y) }), type: (text) => say({ do: 'type', text }), key: (combo) => say({ do: 'key', keys: combo.split('+').map((k) => VK[k]) }), end: () => c.kill() };
}
const button = async (app, re) => { const s = await view(app); const e = s.elements.find((x) => x.kind === 'button' && re.test(x.label)); must(e, `no button ${re} in ${s.elements.map((x) => x.label).join(' | ').slice(0, 400)}`); return e.center; };

(async () => {
  const me = hands(); const raw = []; const listen = (own, line, end) => ear(recordHelper(process.platform))(own, (e) => { raw.push(e); if (process.env.RAW) console.log(`   ${JSON.stringify(e).slice(0, 260)}`); line(e); }, end);
  const rec = dd.createRecorder({ listen, own: () => [process.pid], platform: process.platform, home: os.homedir() }); let lines = [];
  await native.open(EDITOR); await until(async () => field(await native.tree({ app: EDITOR })), 30000, 'no editor').catch(async (e) => { const s = await native.tree({ app: EDITOR }).catch((x) => ({ note: x.message })); throw new Error(`${e.message}: ${s.note || ''} ${(s.nodes || []).length} controls, ${JSON.stringify((s.nodes || []).slice(0, 12).map((n) => [n.role, n.title, n.w]))}`); }); await sleep(800);
  await check('it listens', async () => { const t = Date.now(); const r = await rec.start(); must(r.ok, JSON.stringify(r)); return `after ${Date.now() - t} ms`; });
  await check('the person writes', async () => { const f = field(await native.tree({ app: EDITOR })); must(f, 'no place to write in'); await me.click({ x: f.x + f.w / 2, y: f.y + f.h / 2 }); await sleep(200); await me.key('ctrl+a'); await me.type('Dear Mina,'); await me.key('return'); await me.type('the chairs are here.'); await sleep(700); });
  await check('the person reckons', async () => { await native.open('Calculator'); await until(async () => (await view('Calculator')).elements.length > 10, 30000, 'no calculator'); await sleep(900); for (const re of [/^(?:7|seven)$/i, /^(?:\u00d7|multiply.*|\*)$/i, /^(?:8|eight)$/i, /^(?:=|solve|equals|calculate)/i]) { await me.click(await button('Calculator', re)); await sleep(350); } });
  if (!win) await check('the person types a password', async () => { const c = spawn('zenity', ['--password', '--title=Sign in test'], { stdio: 'ignore' }); try { await until(async () => { await native.activate('Sign in test'); return true; }, 15000, 'no window'); await sleep(700); await me.type(SECRET); await sleep(300); await me.key('return'); await sleep(700); } finally { c.kill(); } });
  await check('the steps', async () => {
    const r = await rec.stop(); must(r.ok, JSON.stringify(r)); lines = r.lines; const t = lines.join('\n'); console.log(t.replace(/^/gm, '     ')); fs.writeFileSync(path.join(OUT, 'steps.txt'), t);
    must(!JSON.stringify(raw).includes(SECRET) && !t.includes(SECRET), `the password left the recorder: ${JSON.stringify(raw.slice(-4)).slice(0, 900)}`); must(/Dear Mina,/.test(t) && /the chairs are here\./.test(t), 'the text is missing'); must(lines.filter((l) => /^Click /.test(l)).length >= 4 && /Click [“"](?:7|Seven)[”"]/i.test(t), 'the keys of the calculator are missing'); if (!win) must(/password/i.test(t), 'no step for the password');
    const all = require('../src/own/steps').read(lines, { platform: process.platform }); must(all.ok, 'the list does not understand its own steps'); return `${lines.length} steps from ${raw.length} events`; });
  me.end();
  await check('the steps, done again without anybody', async () => {
    await native.activate(EDITOR); await native.key({ combo: 'ctrl+a' }); await native.type({ text: 'something else', keyDelayMs: 0 }); await sleep(300); let agent = null; const tools = createSwoopDiveTools({ createAgent: (x) => (agent = dd.createAgent({ ...x, native, ownPid: process.pid })) }); const keep = { v: null, read() { return this.v; }, write(x) { this.v = x; } }; const did = [];
    const own = createOwnJobs({ keep, tools: () => tools, agent: () => agent, allow: () => {}, clipboard: { read: async () => '', write: async () => {} }, say: async () => true, tell: async () => {}, me: async () => 'go', isBrowser: (f) => dd.gate.isBrowser(f), installed: async () => true, home: os.homedir(), emit: () => {}, trash: null, locale: () => 'en', turn: (x, work) => ({ ok: true, done: work({ stopped: () => false, step: (e) => did.push(e), ai: async () => ({ ok: false, why: 'no AI here' }) }) }) });
    const t = Date.now(); const r = own.begin({ id: '', name: 'Shown once', lines: lines.filter((l) => !/password|Zenity/i.test(l)) }, { values: {} }); must(r.ok, JSON.stringify(r)); const x = await r.done; const ms = Date.now() - t; await sleep(300); must(x && (x.ok || x.status === 'done'), `${JSON.stringify(x)} after ${JSON.stringify(did.slice(-3))}`);
    const got = (await textOf(EDITOR)).replace(/\r\n?/g, '\n').trim(); must(got === 'Dear Mina,\nthe chairs are here.', `the editor has ${JSON.stringify(got.slice(0, 200))}`); await until(async () => /\b56\b/.test((await view('Calculator')).elements.map((e) => `${e.label} ${e.value}`).join(' ')), 3000, 'no 56'); await tools.close(); return `${did.length} steps in ${ms} ms`; });
  console.log(bad ? `${bad} FAILED` : 'all of it works'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
