'use strict';
require('./helpers/by-hand');
/**
 * SwoopDive on a real Linux desktop with X11: the parts of the Linux helper against real apps (Mousepad, Calculator), then whole jobs through the MCP
 * tools. It takes over the mouse and keyboard, so it is no unit test. On a desktop of its own, which is also what CI does (.github/workflows/linux.yml):
 *   sh scripts/linux-desk.sh node test/linux-live.js [folder for the pictures]      (sudo apt install mousepad gnome-calculator zenity)
 */
const fs = require('fs'); const path = require('path'); const { spawn } = require('child_process');
const { createLinuxNative } = require('../src/native'); const { createMonitor } = require('../src/monitor'); const { createBadge } = require('../src/badge');
const { askWithDialog } = require('../src/dialog'); const { buildSnapshot } = require('../src/ax-snapshot'); const { createSwoopDiveTools } = require('../src/mcp');

if (process.platform !== 'linux' || !process.env.DISPLAY) { console.error('This check needs Linux with an X server.'); process.exit(2); }
const OUT = path.resolve(process.argv[2] || 'linux-pictures'); fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const results = []; let shot = 0; let tools = null; const native = createLinuxNative();
const save = (name, f) => { if (f && f.jpeg) fs.writeFileSync(path.join(OUT, `${String(++shot).padStart(2, '0')}-${name}.jpg`), Buffer.from(f.jpeg, 'base64')); };
/** ONLY=<words> runs only the checks with these words in their name. */
const only = process.env.ONLY ? new RegExp(process.env.ONLY, 'i') : null;
async function check(name, fn) {
  if (only && !only.test(name)) return; const t = Date.now();
  try { const note = await fn(); results.push([true, name]); console.log(`ok   ${name} (${Date.now() - t} ms)${note ? `: ${note}` : ''}`); }
  catch (e) { results.push([false, name]); console.log(`FAIL ${name} (${Date.now() - t} ms): ${(e && e.message) || e}`); try { await native.watchStart({}); save(`failed-${name.replace(/\W+/g, '-').slice(0, 40)}`, await native.frame({ quality: 0.6 })); } catch (_) {} if (tools) { try { await tools.call('swoopdive_stop', {}); } catch (_) {} } }
}
const must = (ok, why) => { if (!ok) throw new Error(why); };
async function until(fn, ms, why) { const t = Date.now(); let last; while (Date.now() - t < ms) { last = await fn(); if (last) return last; await sleep(80); } throw new Error(why); }
const view = async (app) => buildSnapshot(await native.tree({ app }), {}); const words = (s) => s.elements.map((e) => `${e.label} ${e.value}`).join(' | ');
const field = (s) => s.nodes.find((n) => /AXText(Field|Area)/.test(n.role) && n.w > 100);
async function textOf(app) { const s = await native.tree({ app }); const e = field(s); return e ? (await native.node({ snap: s.snap, index: e.i, action: 'text' })).text : ''; }
const button = (s, re) => { const e = s.elements.find((x) => x.kind === 'button' && re.test(x.label)); must(e, `no button ${re} in ${words(s).slice(0, 500)}`); return e; };

(async () => {
  console.log(`node ${process.version} ${process.arch}, ${require('os').release()}, ${(/PRETTY_NAME="?([^"\n]+)/.exec(fs.readFileSync('/etc/os-release', 'utf8')) || [])[1]}, desktop ${process.env.XDG_CURRENT_DESKTOP || '?'}`);
  await check('the helper starts', async () => { const t = Date.now(); const r = await native.ping(); must(r, 'no answer'); return `${JSON.stringify(r)} after ${Date.now() - t} ms`; });
  await check('the live picture starts', async () => { const w = await native.watchStart({ fps: 15 }); must(w.width > 300, JSON.stringify(w)); const t = Date.now(); const f = await native.frame({ quality: 0.7 }); const first = Date.now() - t; save('desktop', f); const t2 = Date.now(); for (let i = 0; i < 5; i++) await native.frame({ quality: 0.7, shortSide: 768 }); return `${w.width}x${w.height}, first picture ${first} ms, then ${Math.round((Date.now() - t2) / 5)} ms each at 768`; });

  const TEXT = 'SwoopDive on Linux: 12 + 30 = 42 \u20ac, \u00e4\u00f6\u00fc \u4f60\u597d "quotes" {x} @#%\nsecond line';
  await check('Mousepad opens by its name', async () => { const r = await native.open('Mousepad'); must(r.app && /mousepad/i.test(r.app.name), JSON.stringify(r)); await until(async () => { try { return field(await native.tree({ app: 'Mousepad' })); } catch (_) { return null; } }, 20000, 'no window with a text field'); const f = await native.front(); must(/mousepad/i.test(f.front.name) && f.front.pid > 0, JSON.stringify(f)); return JSON.stringify(r); });
  await check('typing arrives letter by letter', async () => {
    const before = (await native.watchStatus()).frameId; const t = Date.now(); await native.type({ text: TEXT, keyDelayMs: 8 }); const ms = Date.now() - t; await sleep(300); const got = await textOf('Mousepad'); must(got.trim() === TEXT, `read back: ${JSON.stringify(got)}`);
    must((await native.watchStatus()).frameId > before, 'the picture did not notice'); save('mousepad', await native.frame({ quality: 0.7 })); return `${TEXT.length} characters in ${ms} ms`; });
  await check('the control under a point', async () => { const s = await view('Mousepad'); const w = s.windowFrame; must(w, 'no window frame'); const h = await native.hit({ x: Math.round(w.x + w.w / 2), y: Math.round(w.y + w.h / 2) }); must(h.hit && /AXText/.test(h.node.role), JSON.stringify(h)); return `${h.node.role}`; });
  await check('shortcuts: select all, type over it, take it back', async () => { await native.key({ combo: 'cmd+a' }); await native.type({ text: 'gone and new', keyDelayMs: 8 }); await sleep(200); const got = await textOf('Mousepad'); must(got.trim() === 'gone and new', got); await native.key({ combo: 'ctrl+z' }); });
  await check('a long text goes in as one piece, and the clipboard is given back', async () => {
    await native.key({ combo: 'ctrl+a' }); await native.type({ text: 'mine', keyDelayMs: 0 }); await native.key({ combo: 'ctrl+a' }); await native.key({ combo: 'ctrl+c' }); await sleep(200);
    const long = Array.from({ length: 40 }, (_, i) => `Line ${i + 1}: the quick brown fox jumps over the lazy dog \u2013 \u00e9.`).join('\n'); const t = Date.now(); await native.paste({ text: long }); const ms = Date.now() - t; await sleep(400); must((await textOf('Mousepad')).trim() === long, 'not all of it is there');
    await native.key({ combo: 'ctrl+a' }); await native.key({ combo: 'ctrl+v' }); await sleep(300); const back = (await textOf('Mousepad')).trim(); must(back === 'mine', `the clipboard now has ${JSON.stringify(back.slice(0, 80))}`); return `${long.length} characters in ${ms} ms`; });
  await check('a line is marked by dragging', async () => { await native.key({ combo: 'ctrl+a' }); await native.type({ text: 'first line of three\nsecond\nthird', keyDelayMs: 0 }); await sleep(200); const s = await native.tree({ app: 'Mousepad' }); const e = field(s); await native.drag({ x: e.x + 2, y: e.y + 9, x2: e.x + e.w - 30, y2: e.y + 9 }); await native.type({ text: 'X', keyDelayMs: 0 }); await sleep(200); const got = (await textOf('Mousepad')).trim(); must(/^X\nsecond\nthird$/.test(got), JSON.stringify(got)); });
  await check('scrolling', async () => { await native.key({ combo: 'ctrl+a' }); await native.type({ text: Array.from({ length: 120 }, (_, i) => `line ${i + 1}`).join('\n'), chunks: true }); const w = (await view('Mousepad')).windowFrame; await native.move({ x: Math.round(w.x + w.w / 2), y: Math.round(w.y + w.h / 2) }); await sleep(300); const c0 = (await native.watchStatus()).frameId; await native.scroll({ dy: 30 }); await sleep(400); must((await native.watchStatus()).frameId > c0, 'nothing moved'); save('scrolled-up', await native.frame({ quality: 0.7 })); });
  await check('pictures: mask, region, grid', async () => {
    const w = await native.watchStatus(); const m = await native.frame({ quality: 0.7, mask: [{ x: 100, y: 100, w: 300, h: 200 }] }); save('masked', m);
    const r = await native.frame({ quality: 0.7, region: { x: 200, y: 150, w: 240, h: 240 }, shortSide: 768 }); must(r.width === 768 && r.originX === 200 && r.originY === 150 && Math.abs(r.scale - 3.2) < 0.01, JSON.stringify({ ...r, jpeg: 0 })); save('region', r);
    const g = await native.frame({ quality: 0.7, shortSide: 768, grid: 100 }); must(Math.min(g.width, g.height) === 768, 'size'); save('grid', g); return `${w.width}x${w.height} -> ${g.width}x${g.height}`; });

  await check('Calculator: keys', async () => { await native.open('Calculator'); await until(async () => { try { return (await view('Calculator')).elements.length > 10; } catch (_) { return false; } }, 20000, 'no window'); await sleep(500); await native.type({ text: '12*34=', keyDelayMs: 25 }); await until(async () => /\b408\b/.test(words(await view('Calculator'))), 4000, `no 408: ${words(await view('Calculator')).slice(0, 400)}`); save('calculator', await native.frame({ quality: 0.7 })); });
  await check('Calculator: clicks on its keys', async () => {
    await native.key({ combo: 'escape' }); const s = await view('Calculator'); const t = Date.now(); for (const re of [/^7$/, /^(\u00d7|multiply|\*)$/i, /^8$/, /^(=|solve|equals|calculate)/i]) { const e = button(s, re); const h = await native.hit(e.center); must(h.hit, `nothing at ${re}`); await native.clickAt(e.center); }
    const ms = Date.now() - t; await until(async () => /\b56\b/.test(words(await view('Calculator'))), 3000, 'no 56'); return `4 clicks in ${ms} ms`; });

  await check('a password field: known, never read', async () => {
    const c = spawn('zenity', ['--password', '--title=Sign in test'], { stdio: 'ignore' });
    try {
      await until(async () => { try { await native.activate('Sign in test'); return true; } catch (_) { return false; } }, 15000, 'no window'); await sleep(400); await native.type({ text: 'hunter2', keyDelayMs: 5 });
      const s = await until(async () => { try { const v = await view('Sign in test'); return v.focus && v.focus.secure ? v : null; } catch (_) { return null; } }, 8000, 'the field was not seen as secure'); must(s.secureFrames.length >= 1, 'no place to black out'); save('password-masked', await native.frame({ quality: 0.7, mask: s.secureFrames }));
      const raw = await native.tree({ app: 'Sign in test' }); must(!/hunter2/.test(JSON.stringify(raw)), 'the text of the field left the helper'); const i = raw.nodes.find((n) => n.role === 'AXSecureTextField').i; let no = ''; try { await native.node({ snap: raw.snap, index: i, action: 'text' }); } catch (e) { no = e.code; } must(no === 'secure', `text was given: ${no}`);
    } finally { c.kill(); } });
  await check('the window of a password manager is black in the pictures', async () => {
    const c = spawn('xmessage', ['-name', 'keepassxc', '-geometry', '420x240+500+320', 'nobody may read this'], { stdio: 'ignore' }); let gone = ''; c.on('error', (e) => { gone = e.message; });
    try {
      await native.watchStop(); await native.watchStart({ fps: 15, hide: ['keepassxc'] }); let f = null; await until(async () => { must(!gone, `xmessage: ${gone}`); f = await native.frame({ quality: 0.6 }); return (f.hidden || []).length; }, 8000, 'it is not hidden'); save('password-manager', f); return JSON.stringify(f.hidden);
    } finally { c.kill(); await native.watchStop(); await native.watchStart({ fps: 15 }); } });
  await check('SwoopDive does not take its own keys and clicks for the person\u2019s', async () => {
    const m = createMonitor({ binPath: native.monitorBin(), spawnFn: native.monitorSpawn }); const ev = []; m.on((e) => ev.push(e)); m.start(); await until(() => m.status().ready, 10000, `monitor: ${m.status().error}`); await sleep(200); ev.length = 0;
    await native.open('Calculator'); await native.move({ x: 300, y: 300 }); await native.key({ combo: 'escape' }); await native.key({ combo: 'escape' }); await native.type({ text: '1' }); await sleep(300); m.stop(); must(!ev.length, `own input was reported: ${JSON.stringify(ev)}`); });
  await check('the sign on the screen stays out of the pictures', async () => {
    const strip = async () => (await native.frame({ quality: 0.95, region: { x: 300, y: 0, w: 840, h: 60 } })).jpeg.length; const before = await strip(); const b = createBadge(); b.show('Press Esc twice to stop'); await sleep(2500); b.pointer(); b.click(420, 330); await sleep(600); const during = await strip(); const seen = b.seen(); b.done(200); await sleep(900); b.hide();
    must(Math.abs(before - during) < before * 0.03, `the strip where it stands went from ${before} to ${during}`); must(JSON.stringify(seen) === '[[420,330]]', `the click was not shown: ${JSON.stringify(seen)}`); });
  await check('it draws on the screen, over whatever is there', async () => { const d = await require('./helpers/draws')({ native, save, must }); must(d.kept, `the drawing is in its own pictures: ${d.told}`); return d.told; });
  await check('a picture and a film for the user, put into a page', async () => {
    const bin = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/snap/bin/chromium'].find((f) => fs.existsSync(f)); if (!bin) return 'no Chrome on this machine: not tried';
    const note = []; for (const path0 of [process.env.PATH, '']) { /* with ffmpeg where there is one, and without */ const was = process.env.PATH; process.env.PATH = path0; try { note.push(await require('./helpers/shoots')({ native, must, out: path.join(OUT, path0 ? 'with' : 'without'), browse: async (url) => {
      const c = spawn(bin, ['--no-sandbox', `--user-data-dir=${fs.mkdtempSync(path.join(require('os').tmpdir(), 'chrome-'))}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--window-position=40,40', '--window-size=900,720', url], { stdio: 'ignore', env: { ...process.env, PATH: was } }); return async () => { c.kill(); await sleep(800); };
    } })); } finally { process.env.PATH = was; } } return note.join(' | '); });
  await check('it scrolls by itself, writes what is said, and knows own commands', async () => {
    const bin = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/snap/bin/chromium'].find((f) => fs.existsSync(f)); if (!bin) return 'no Chrome on this machine: not tried';
    return require('./helpers/by-itself')({ must, browse: async (url) => { const c = spawn(bin, ['--no-sandbox', `--user-data-dir=${fs.mkdtempSync(path.join(require('os').tmpdir(), 'chrome-'))}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--window-position=40,40', '--window-size=900,720', url], { stdio: 'ignore' }); return async () => { c.kill(); await sleep(800); }; } }); });
  await check('the approval window', async () => {
    const press = async (re) => { const s = await until(async () => { try { const v = await view('SwoopDive test question'); return v.elements.some((e) => re.test(e.label)) ? v : null; } catch (_) { return null; } }, 15000, 'no window'); save('question', await native.frame({ quality: 0.8 })); await native.clickAt(button(s, re).center); };
    let a = askWithDialog({ title: 'SwoopDive test question', lines: ['Send this message?', 'To: "nobody" & <none>'] }); await press(/^Allow$/); must((await a) === true, 'Allow was not a yes'); a = askWithDialog({ title: 'SwoopDive test question', lines: ['Delete it?'] }); await press(/^No$/); must((await a) === false, 'No was not a no'); });
  await check('its voice is a microphone while a call goes on, and nothing of that stays', async () => {
    const run = (b, a) => new Promise((r) => require('child_process').execFile(b, a, { timeout: 8000, encoding: 'buffer', maxBuffer: 1e7 }, (e, o) => r(o || Buffer.alloc(0)))); if (!(await run('pactl', ['info'])).length) { await run('pulseaudio', ['--start', '--exit-idle-time=-1']); await sleep(1500); } if (!(await run('pactl', ['info'])).length) { must(!process.env.GITHUB_ACTIONS, 'no sound server on this machine'); return 'no sound server on this machine: not tried'; }
    await run('pactl', ['load-module', 'module-null-sink', 'sink_name=room']); const { createLinuxLine } = require('../src/linux-line'); const { line } = createLinuxLine(); const was = String(await run('pactl', ['get-default-source'])).trim(); const o = await line({ do: 'open' }); must(o.ok, `not opened: ${o.error}`); must(String(await run('pactl', ['get-default-source'])).trim() === 'swoopdive_mic', 'it is not the microphone of the computer');
    const c = spawn('parec', ['--rate=16000', '--channels=1', '--format=s16le', '--latency-msec=40']); const got = []; c.stdout.on('data', (d) => got.push(d)); await sleep(900); const pcm = Buffer.alloc(24000 * 2); for (let i = 0; i < 24000; i++) pcm.writeInt16LE(Math.round(Math.sin(i / 24000 * 2 * Math.PI * 440) * 12000), i * 2); const s = await line({ do: 'say', pcm: pcm.toString('base64'), rate: 24000 }); must(s.ok, `not said: ${s.error}`); await sleep(1700); const uses = (await line({ do: 'state', pid: c.pid })).uses; c.kill();
    const b = Buffer.concat(got); let loud = 0; for (let i = 0; i + 1 < b.length; i += 2) if (Math.abs(b.readInt16LE(i)) > 6000) loud++; must(loud > 5000, `only ${loud} loud samples of ${b.length / 2} arrived`); must(uses && uses[0] === 'SwoopDive Voice', `the program uses ${uses}`); await line({ do: 'close' }); const now2 = String(await run('pactl', ['get-default-source'])).trim(); must(now2 === was, `the microphone is ${now2} and was ${was}`); must(!/swoopdive/.test(String(await run('pactl', ['list', 'short', 'modules']))), 'something stayed'); return `${(loud / 16000).toFixed(2)} s of sound arrived, handed over in ${s.ms} ms`; });
  await check('what is not there is said so', async () => { const code = async (p) => { try { await p; return 'ok'; } catch (e) { return e.code; } }; const got = [await code(native.open('No Such App 123')), await code(native.open('/usr/bin/xterm')), await code(native.activate('No Such App 123')), await code(native.key({ combo: 'cmd+nokey' })), await code(native.tree({ app: 'No Such App 123' }))]; must(got.join() === 'not_found,bad_target,not_running,bad_key,no_app', got.join()); });
  await native.watchStop(); native.stop();

  // Whole jobs, the way Claude does them: MCP tools, the real loop, the safety rules, the pictures.
  tools = createSwoopDiveTools({ createAgent: require('..').createAgent }); const say = (r) => r.content.filter((c) => c.type === 'text').map((c) => c.text).join(' '); const pic = (n, r) => { const i = r.content.find((c) => c.type === 'image'); if (i) save(n, { jpeg: i.data }); }; const done = (r) => must(!r.isError && /Job ended \(done\)/.test(say(r)), say(r));
  await check('job: a sum in Calculator, one call', async () => { const r = await tools.call('swoopdive_start', { task: 'compute 125*8 in Calculator', app: 'Calculator', steps: [{ action: 'key', combo: 'escape' }, { action: 'type', text: '125*8=' }], expect: '1000' }); pic('job-calculator', r); done(r); return say(r); });
  await check('job: clicks by name, one after the other', async () => {
    const r = await tools.call('swoopdive_start', { task: 'press 4 + 5 = in Calculator', app: 'Calculator', steps: [{ action: 'key', combo: 'escape' }, { action: 'click', name: '4' }, { action: 'click', name: '+' }, { action: 'click', name: '5' }, { action: 'key', combo: 'return' }, { action: 'wait', text: '9', ms: 3000 }] }); must(!r.isError, say(r)); const no = await tools.call('swoopdive_step', { action: 'click', name: 'No such key' }); must(no.isError && /no control named/.test(say(no)), say(no));
    const one = []; for (let i = 0; i < 12; i++) { const t1 = Date.now(); const q = await tools.call('swoopdive_step', { action: 'click', name: '4' }); must(!q.isError, say(q)); one.push(Date.now() - t1); } one.sort((a, b) => a - b); await tools.call('swoopdive_stop'); return `12 single clicks: median ${one[6]} ms, fastest ${one[0]}, slowest ${one[11]}`; });
  await check('job: a note in Mousepad', async () => { const h = createLinuxNative(); await h.open('Mousepad'); await h.key({ combo: 'cmd+a' }); await h.key({ combo: 'delete' }); await sleep(300); h.stop(); /* what an earlier check left there would be somebody's text, and is not typed over */ const r = await tools.call('swoopdive_start', { task: 'write a note in Mousepad', app: 'Mousepad', steps: [{ action: 'type', text: 'Shopping: milk, 6 eggs, bread.\nTotal 11.40' }], expect: 'Total 11.40' }); pic('job-mousepad', r); done(r); return say(r); });

  const bad = results.filter((r) => !r[0]); console.log(`\n${results.length - bad.length} of ${results.length} checks passed${bad.length ? `; not: ${bad.map((b) => b[1]).join('; ')}` : ''}`); process.exit(bad.length ? 1 : 0);
})();
