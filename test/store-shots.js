'use strict';
require('./helpers/by-hand');
/**
 * Pictures for the listing, 1920×1080, with made-up text. After store-live.js, on a machine that is thrown away: it changes the size of the screen.
 *   SHOTS=<folder> node test/store-shots.js     the window of the installed Store package
 *   with SWOOPDIVE_APP_TEST=<this file>, SWOOPDIVE_STORE=1 and SWOOPDIVE_APP_DATA=<folder>, Electron and app/: the floating box at work. It keeps
 *   itself out of every picture of the screen, so it is taken from the source, where that can be switched off.
 */
const fs = require('fs'); const path = require('path'); const { spawn } = require('child_process'); 
const out = path.resolve(process.env.SHOTS || '.'); fs.mkdirSync(out, { recursive: true }); const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); let n = process.env.SWOOPDIVE_APP_TEST ? 6 : 0;
const NATIVE = `Add-Type -AssemblyName System.Drawing, System.Windows.Forms
Add-Type @'
using System; using System.Runtime.InteropServices;
public static class W {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] public struct M { [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string a; public short b, c, size, d; public int fields, x, y, o, p; public short e, f, g, h, i; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string j; public short k; public int bits, w, hgt, l, hz, q, r, s, t, u, v, z; }
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int EnumDisplaySettingsW(string d, int n, ref M m);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int ChangeDisplaySettingsW(ref M m, int f);
  [DllImport("user32.dll")] public static extern bool SystemParametersInfoW(int a, int b, IntPtr c, int d);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool MoveWindow(IntPtr h, int x, int y, int w, int hh, bool r);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
  delegate bool Each(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(Each e, IntPtr l);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int i);
  [DllImport("user32.dll")] static extern int GetWindowThreadProcessId(IntPtr h, out int pid);
  /// The windows with a title bar: the floating bar has none and stays where it is.
  public static int Place(int pid, int x, int y, int w, int hh) { int n = 0; EnumWindows((h, l) => { int p; GetWindowThreadProcessId(h, out p); if (p == pid && IsWindowVisible(h) && (GetWindowLong(h, -16) & 0xC00000) == 0xC00000) { ShowWindow(h, 9); MoveWindow(h, x, y, w, hh, true); n++; } return true; }, IntPtr.Zero); return n; }
}
'@
[W]::SetProcessDPIAware() | Out-Null
`;
function ps(text) { const f = path.join(require('os').tmpdir(), `shot-${process.pid}-${Math.random().toString(36).slice(2)}.ps1`); fs.writeFileSync(f, `\ufeff${NATIVE}${text}`); return new Promise((done) => { let t = ''; const c = spawn('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', f], { windowsHide: true, timeout: 60000 }); for (const o of [c.stdout, c.stderr]) o.on('data', (d) => { t += d; }); c.on('error', done); c.on('close', () => { if (t.trim()) console.log(t.trim().slice(0, 600)); done(); }); }); }
const shot = (name) => ps(`$b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $i = New-Object System.Drawing.Bitmap $b.Width, $b.Height; $g = [System.Drawing.Graphics]::FromImage($i); $g.CopyFromScreen($b.X, $b.Y, 0, 0, $b.Size); $i.Save('${path.join(out, `listing-${String(++n).padStart(2, '0')}-${name}.png`).replace(/'/g, "''")}'); "${name} $($b.Width)x$($b.Height)"`);
const place = (name, x, y, w, h) => ps(`$n = 0; Get-Process ${name} -ErrorAction SilentlyContinue | ForEach-Object { $n += [W]::Place($_.Id, ${x}, ${y}, ${w}, ${h}) }; "${name}: $n placed"`);
/** A plain surface behind the windows, so that nothing of the machine itself is in the pictures; every other window goes down. */
async function backdrop() {
  const back = path.join(require('os').tmpdir(), 'backdrop.ps1');
  fs.writeFileSync(back, `\ufeffAdd-Type -AssemblyName System.Windows.Forms, System.Drawing
$f = New-Object System.Windows.Forms.Form; $f.FormBorderStyle = 'None'; $f.ShowInTaskbar = $false; $f.StartPosition = 'Manual'; $f.Bounds = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea; $f.Text = 'Backdrop'
$f.Add_Paint({ param($o, $e) $r = $o.ClientRectangle; $b = New-Object System.Drawing.Drawing2D.LinearGradientBrush $r, ([System.Drawing.Color]::FromArgb(26, 142, 140)), ([System.Drawing.Color]::FromArgb(8, 46, 107)), 60; $e.Graphics.FillRectangle($b, $r) })
[System.Windows.Forms.Application]::Run($f)`);
  await ps("Get-Process | Where-Object { $_.MainWindowHandle -ne 0 -and $_.ProcessName -notin 'SwoopDive', 'electron', 'explorer' } | ForEach-Object { [W]::ShowWindow($_.MainWindowHandle, 6) | Out-Null }");
  const cover = spawn('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', back], { stdio: 'ignore', windowsHide: true }); await sleep(4000); return cover;
}

/** The window of the installed package. */
async function installed() {
  const { createAgent } = require('..'); const { createSwoopDiveTools } = require('../src/mcp');
  await ps(`$m = New-Object W+M; $m.size = [Runtime.InteropServices.Marshal]::SizeOf($m); [W]::EnumDisplaySettingsW($null, -1, [ref]$m) | Out-Null; $m.w = 1920; $m.hgt = 1080; $m.fields = 0x180000; "screen: $([W]::ChangeDisplaySettingsW([ref]$m, 1))"
if (Get-Command Set-DisplayResolution -ErrorAction SilentlyContinue) { Set-DisplayResolution -Width 1920 -Height 1080 -Force | Out-Null }
[W]::SystemParametersInfoW(0x9F, 2, [IntPtr]::Zero, 1) | Out-Null
Get-Process CalculatorApp, Calculator, Notepad, ApplicationFrameHost -ErrorAction SilentlyContinue | Stop-Process -Force`);
  await sleep(5000); const cover = await backdrop();
  const tools = createSwoopDiveTools({ createAgent }); const say = (r) => r.content.filter((c) => c.type === 'text').map((c) => c.text).join(' ');
  const job = async (steps) => { const r = await tools.call('swoopdive_start', { task: 'use SwoopDive', app: 'SwoopDive', steps }); await tools.call('swoopdive_stop', {}); if (r.isError) console.log(say(r).slice(0, 300)); await sleep(1500); };
  await place('SwoopDive', 180, 40, 1560, 960); await sleep(1500);
  await job([{ action: 'click', name: 'Job' }]); await shot('asks');
  await job([{ action: 'click', name: 'Yes, my AI may see my screen while a job runs' }, { action: 'wait', ms: 6500 }, { action: 'click', name: 'The job' }, { action: 'key', combo: 'cmd+a' }, { action: 'type', text: 'Open the calendar and put the dentist on Friday at 10' }]); await shot('job');
  await job([{ action: 'click', name: 'AI' }]); await shot('ai');
  await job([{ action: 'click', name: 'Permissions' }]); await shot('permissions');
  await job([{ action: 'click', name: 'Look and voice' }]); await shot('look');
  await job([{ action: 'click', name: 'Schedule and away' }]); await shot('away');
  await tools.close(); cover.kill(); await ps('Get-Process SwoopDive -ErrorAction SilentlyContinue | Stop-Process -Force');
}

/**
 * The floating box at work, from the source. The job is a real one, done by the app in the real Notepad; only the AI is a small server on this
 * machine that writes the same lines each time, since no key belongs here.
 */
const LINES = ['open Notepad', 'wait 2500', 'type Packing list for Friday\\n', 'wait 1200', 'type Rain coat, boots, camera\\n', 'wait 2500', 'type Train at 9.40, platform 4\\n', 'wait 2500', 'type Hotel by the harbor, two nights\\n', 'wait 2500', 'done Packing list | The packing list, the train and the hotel are in Notepad.'];
function scripted() {
  let asked = 0;
  const server = require('http').createServer((req, res) => {
    let body = ''; req.on('data', (d) => { body += d; }); req.on('end', () => {
      if (req.method !== 'POST') { res.writeHead(404); res.end(); return; }
      const lines = asked++ ? LINES.slice(-1) : LINES; const part = (x) => `data: ${JSON.stringify(x)}\n\n`; console.log(`asked ${asked}: ${body.length} characters`);
      res.writeHead(200, { 'content-type': 'text/event-stream' }); for (const l of lines) res.write(part({ choices: [{ index: 0, delta: { content: `${l}\n` }, finish_reason: null }] })); res.write(part({ choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] })); res.end('data: [DONE]\n\n');
    });
  });
  return new Promise((r) => server.listen(0, '127.0.0.1', () => r(server)));
}
exports.unseen = true;
exports.start = async ({ app, box, service, store }) => {
  try {
    const cover = await backdrop(); const server = await scripted(); box.setContentProtection(false);
    store.setKey('service:demo', 'none'); store.set({ history: false, agreed: true, services: [{ id: 'demo', url: `http://127.0.0.1:${server.address().port}/v1`, model: 'demo', format: 'openai', sees: false }], service: 'demo', backend: 'service' }); await sleep(1500);
    console.log(JSON.stringify(await service.call('run', { task: 'Put my packing list into Notepad: rain coat, boots, camera. Then the train at 9.40 from platform 4, and the hotel by the harbor' })).slice(0, 300));
    for (let i = 0; i < 16 && (i < 3 || service.busy()); i++) { if (i === 1) await place('Notepad', 110, 70, 1180, 820); await shot('works'); console.log(JSON.stringify(box.getBounds()), box.isVisible()); }
    await sleep(1500); await shot('done'); server.close(); cover.kill(); await ps('Get-Process Notepad -ErrorAction SilentlyContinue | Stop-Process -Force');
  } catch (e) { console.log(`FAIL ${e.stack}`); }
  await Promise.race([service.close(), sleep(3000)]).catch(() => {}); app.exit(0);
};
if (!process.env.SWOOPDIVE_APP_TEST) installed().then(() => process.exit(0), (e) => { console.log(`FAIL ${e.message}`); process.exit(1); });
