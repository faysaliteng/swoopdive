'use strict';
require('./helpers/by-hand');
/**
 * Letters stay in the window they were meant for: on a real Mac or a real Windows, in windows of our own (helpers/type-window.swift, helpers/TypeWindow.cs). While a text is being typed a question comes up, another window opens, a part
 * of the page takes the keyboard, another program comes to the front, or the job is stopped. What must never happen: a letter in the other place, a letter twice, a wrong count.
 *   node test/typing-live.js            all of it        node test/typing-live.js speed [another helper]      how long 200 and 2,000 letters take, side by side (on Windows the other helper is its script)
 */
const fs = require('fs'); const os = require('os'); const path = require('path'); const { spawn, spawnSync } = require('child_process');
const { createHelperClient } = require('../src/helper-client'); const { createMacNative } = require('../src/native-mac'); const { createWinNative } = require('../src/native'); const { scriptPath } = require('../src/win-helper'); const { createTyping } = require('../src/typing'); const { chunksOf } = require('../src/loop');
const WIN = process.platform === 'win32'; const NAME = 'SwoopDive typing test'; if (!WIN && process.platform !== 'darwin') { console.error('This check needs a Mac or Windows.'); process.exit(2); }
const HELPER = WIN ? scriptPath() : path.join(__dirname, '..', 'build', 'computer-helper', 'akron-computer-helper'); const sleep = (ms) => new Promise((f) => { setTimeout(f, ms); });
const WORDS = 'the quick brown fox jumps over a lazy dog while seven boxes of jam wait near the old harbour gate '; const text = (n) => WORDS.repeat(Math.ceil(n / WORDS.length)).slice(0, n - 1) + '.';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'typing-live-')); const open = [];

/** A window of our own: `ask` gives an order and gets the answer. */
async function desk(name) {
  const bin = path.join(dir, WIN ? 'type-window.exe' : 'type-window');
  if (!fs.existsSync(bin)) { const b = WIN ? spawnSync('C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe', ['/nologo', `/out:${bin}`, '/r:System.Windows.Forms.dll', '/r:System.Drawing.dll', '/r:System.Web.Extensions.dll', path.join(__dirname, 'helpers', 'TypeWindow.cs')], { encoding: 'utf8' }) : spawnSync('swiftc', ['-O', path.join(__dirname, 'helpers', 'type-window.swift'), '-o', bin], { encoding: 'utf8' }); if (b.status !== 0) throw new Error(`${b.stdout || ''}${b.stderr || ''}${b.error || ''}`); }
  const c = spawn(bin, [name], { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true }); open.push(c); const waits = []; const seen = []; let buf = ''; let hears = () => {};
  c.stdout.on('data', (d) => { buf += d; for (let i; (i = buf.indexOf('\n')) >= 0; buf = buf.slice(i + 1)) { const o = JSON.parse(buf.slice(0, i)); if (o.now) { seen.push(o.now); hears(o.now); } else (waits.shift() || (() => {}))(o); } });
  const next = () => new Promise((f, no) => { const t = setTimeout(() => no(new Error(`${name} does not answer`)), 8000); waits.push((o) => { clearTimeout(t); f(o); }); }); const ready = await next();
  return { pid: ready.ready, ask: (o) => { const a = next(); c.stdin.write(`${JSON.stringify(o)}\n`); return a; }, on: (f) => { hears = f; }, close: () => c.stdin.end() };
}
const native = (bin) => { if (WIN) { const n = createWinNative({ scriptPath: bin }); open.push({ kill: () => n.stop() }); return Object.assign(n, { beside: () => {} }); } const h = createHelperClient({ platform: 'darwin', binPath: bin }); open.push({ kill: () => h.stop() }); return createMacNative({ helper: h }); };

/** Empties the window and puts the keyboard there. On Windows no program may come to the front by itself, so the helper brings it. */
const fresh = async (w, n, o) => { await w.ask(o); if (WIN) await n.activate(NAME).catch(() => {}); };

async function speed(bins) {
  const w = await desk(NAME); const rows = [];
  const ways = { 'long text': [160, { keyDelayMs: 5, chunks: true }, 'page'], 'a field': [24, { keyDelayMs: 1, holdMs: 0, prose: true }, 'page'], 'word by word': [24, { keyDelayMs: 4, holdMs: 4, prose: true }, 'page'], ...(WIN ? {} : { 'a web page': [160, { keyDelayMs: 5, chunks: true }, 'web'] }) };
  const all = bins.map((b) => ({ name: b === HELPER ? 'this one' : 'the other', n: native(b) })); for (const { n } of all) await n.ping();
  for (const beside of WIN ? [false] : [true, false]) for (const [way, [size, how, where]] of Object.entries(ways)) for (const count of [200, 2000]) {
    const got = all.map(() => []); for (let round = 0; round < (count > 1000 ? 2 : 5); round++) for (const [i, { n }] of all.entries()) {
      await fresh(w, n, { do: where }); await sleep(150); n.beside(beside); const t = text(count); const t0 = process.hrtime.bigint(); const put = createTyping({ native: n, halt: () => '' }); let typed = 0; for (const part of [...chunksOf(t, size), '']) typed += (await put({ text: part, ...how })).typed;
      const ms = Number(process.hrtime.bigint() - t0) / 1e6; let r = await w.ask({ do: 'read' }); for (let k = 0; k < 60 && r[where].length < count; k++) { await sleep(50); r = await w.ask({ do: 'read' }); } got[i].push([ms, r.ms]); if (r[where] !== t || typed !== count) rows.push(`WRONG ${way} ${count}: ${typed} counted, ${r[where].length} there`);
    }
    const mid = (l, k) => l.map((x) => x[k]).sort((a, b) => a - b)[Math.floor(l.length / 2)].toFixed(0); rows.push(`${beside ? 'beside' : 'in front'}  ${way.padEnd(12)} ${String(count).padStart(4)} letters: ${got.map((l, i) => `${all[i].name} ${mid(l, 0)} ms, from the first letter in the window to the last ${mid(l, 1)} ms`).join(', ')}`);
  }
  console.log(rows.join('\n'));
}

async function stays() {
  const w = await desk(NAME); const two = await desk('Another program'); const n = native(HELPER); await n.ping(); let bad = 0; const say = (ok, name, more) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${more}`); };
  const LONG = { keyDelayMs: 5, chunks: true }; const FIELD = { keyDelayMs: 1, holdMs: 0, prose: true }; const SLOW = { keyDelayMs: 4, holdMs: 4 };
  for (const beside of WIN ? [false] : [true, false]) {
    const at = beside ? 'beside' : 'in front';
    // The helper alone: how much went out, how much is there, and nothing in the other place.
    for (const [where, how, count, cut, what] of [['page', LONG, 400, 150, 'sheet'], ['page', LONG, 400, 150, 'window'], ['page', FIELD, 200, 60, 'sheet'], ['page', FIELD, 200, 60, 'window'], ['page', SLOW, 200, 60, 'window'], ['page', LONG, 400, 150, 'front'], ['page', FIELD, 200, 60, 'front'], ['page', FIELD, 200, 60, 'stop'],
      ['secret', { ...SLOW, secret: true }, 30, 9, 'window'], ['secret', { ...SLOW, secret: true }, 30, 9, 'sheet'], ['secret', { ...SLOW, secret: true }, 30, 9, 'front'], ['web', FIELD, 200, 60, 'web'], ['web', LONG, 400, 150, 'web'], ['web', LONG, 400, 150, 'window']].filter((x) => !WIN || x[0] !== 'web')) {
      await two.ask({ do: 'page' }); await fresh(w, n, { do: where, n: what === 'web' ? cut : undefined }); if (what !== 'web') await w.ask({ do: 'at', n: cut, what }); await sleep(where === 'web' ? 500 : 250); n.beside(beside); let off = null;
      w.on((x) => { if (x === 'front') two.ask({ do: 'come' }); if (x === 'stop') off = setInterval(() => n.letGo(), 10); });
      const t = text(count); const r = await n.type({ text: t, ...how }).catch((e) => ({ left: e.code, sent: -1, error: e.message })); clearInterval(off); w.on(() => {}); await sleep(300); const s = await w.ask({ do: 'read' }); const o = await two.ask({ do: 'read' });
      const there = s[where]; const other = `${s.other}${s.asked}${o.page}`; const own = what === 'front' && (beside || (there === t && !other)); // beside the person the letters go on to the own window; or the other program was too slow
      const ok = own ? there === t && !other : t.startsWith(there) && r.left === (what === 'stop' ? 'stop' : what === 'web' ? 'field' : 'window') && there.length === r.sent - (r.stray || 0) && other.length <= (where === 'secret' ? 0 : how.chunks ? 18 : 24);
      say(ok, `${at}, ${where}, ${how.chunks ? 'long text' : how.keyDelayMs === 1 ? 'fast' : 'slow'}, ${what}`, `${r.left || 'whole'}${r.by ? ` (${r.by})` : ''}, ${r.sent} went out${r.stray ? `, the last ${r.stray} astray` : ''}, ${there.length} stand there, ${other.length} in the other place${r.error ? ` ${r.error}` : ''}`);
    }
    // And back: the rest is typed where it belongs, no letter twice.
    for (const [where, how, count, cut, what, size] of [['page', LONG, 400, 150, 'window', 160], ['page', FIELD, 200, 60, 'window', 24], ['secret', { ...SLOW, secret: true }, 30, 9, 'window', 24], ['page', FIELD, 200, 60, 'front', 24], ['page', FIELD, 200, 60, 'sheet', 24], ['web', FIELD, 200, 60, 'web', 24]].filter((x) => !WIN || x[0] !== 'web')) {
      await two.ask({ do: 'page' }); await fresh(w, n, { do: where, n: what === 'web' ? cut : undefined }); if (what !== 'web') await w.ask({ do: 'at', n: cut, what }); await sleep(where === 'web' ? 500 : 250); n.beside(beside); w.on((x) => { if (x === 'front') two.ask({ do: 'come' }); });
      const put = createTyping({ native: n, halt: () => '', reads: async () => { const s = await w.ask({ do: 'read' }); return where === 'secret' ? { dots: s.secret.length } : { value: s[where] }; } }); const t = text(count); let typed = 0; let why = '';
      for (const part of [...chunksOf(t, size), '']) { const s = await put({ text: part, ...how }); typed += s.typed; if (s.why) { why = s.why; break; } } await sleep(300); const s = await w.ask({ do: 'read' }); w.on(() => {});
      say(what === 'sheet' || what === 'web' ? !!why && s[where] === t.slice(0, typed) : s[where] === t && typed === count && !why, `${at}, and back, ${where}, ${what}`, `${typed} counted, ${s[where].length} of ${count} there${why ? `, ended: ${why}` : ''}`);
    }
    await fresh(w, n, { do: 'boxes' }); await sleep(200); n.beside(beside); const c = await n.type({ text: '482913', ...SLOW, careful: true }); await sleep(200); const b = await w.ask({ do: 'read' }); say(b.boxes === '482913' && !c.left, `${at}, a code in six boxes`, `${b.boxes} ${c.left || ''}`);
    await fresh(w, n, { do: 'field' }); await sleep(200); const p = await n.type({ text: 'hunter22', ...SLOW, secret: true }); await sleep(100); const f = await w.ask({ do: 'read' }); say(p.left === 'field' && p.sent === 0 && !f.field, `${at}, a password for a field that is none`, `${p.left}, ${p.sent} went out`);
  }
  console.log(bad ? `${bad} wrong` : 'all as it should be'); process.exitCode = bad ? 1 : 0;
}

(async () => { try { if (process.argv[2] === 'speed') await speed([HELPER, ...process.argv.slice(3)]); else await stays(); } catch (e) { console.log('FAIL', e.message); process.exitCode = 1; } finally { for (const c of open) { try { c.kill(); } catch (_) {} } fs.rmSync(dir, { recursive: true, force: true }); setTimeout(() => process.exit(), 200); } })();
