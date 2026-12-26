#!/usr/bin/env node
'use strict';
/**
 * Opens the packed Mac app as macOS does it for a user, and measures it: how long until the window is there, and what all of its processes hold after a minute.
 *   node tiny/pack/test/open.js <SwoopDive-trial-….dmg> [--seen] [--starts 3] [--after 60] [--out <folder>] [--most-mb <n>] [--most-s <n>] [--electron]
 * How the memory is counted: memory.py says it. All processes that belong to the app count, those that macOS runs for its pages too (there are at least two pages, the hidden one of the engine and the
 * window); every start has to show the same ones; nothing of WebKit that came with the app may be left over; and all of them have to be gone when the app is. If one of these does not hold there is no number.
 * --electron: the same with the last version with Electron, all its processes, for comparison. It works with the real data folder, so only on the machines of GitHub.
 * Only the build for tests (tiny/pack/build.sh apart, pack.js mac --apart) is taken: it has an id and a data folder of its own, so it can run on a Mac where somebody uses SwoopDive.
 * Without --seen nothing of it shows on the screen. Afterwards it is gone, with everything that it and macOS wrote for it.
 */
const fs = require('fs'); const os = require('os'); const path = require('path'); const { execFileSync, spawnSync } = require('child_process'); const { ID, NAME, said, run, forTests } = require('../lib');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const lives = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } }; const mb = (n) => Math.round(n / 1e5) / 10; const LIB = path.join(os.homedir(), 'Library');
const until = async (f, ms) => { const end = Date.now() + ms; while (Date.now() < end) { const v = f(); if (v) return v; await sleep(50); } return null; }; const read = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { return null; } };
/** What macOS keeps for an app, by its id. */
const kept = (id) => [['WebKit', id], ['Caches', id], ['HTTPStorages', id], ['HTTPStorages', `${id}.binarycookies`], ['Preferences', `${id}.plist`], ['Saved Application State', `${id}.savedState`]].map((p) => path.join(LIB, ...p));
/** The places of the real app, which must look the same afterwards. The folder of the version with Electron is left out: that one may be running and writing. */
const users = () => [path.join(LIB, 'Application Support', 'SwoopDive App'), ...kept(ID)].map((p) => { try { return `${p} ${fs.statSync(p).mtimeMs}`; } catch (_) { return `${p} not there`; } });

const belongs = (pid) => JSON.parse(run('/usr/bin/python3', ['-I', path.join(__dirname, 'memory.py'), String(pid)])); const kinds = (all) => all.map((p) => p.name).sort().join(', ');
/** The version with Electron that is out, opened in the same way on the same computer: all its processes after the same time. */
async function electron(tmp, after) {
  if (process.env.SWOOPDIVE_LIVE !== 'this-computer-is-for-tests' || !process.env.CI) throw said('--electron works with the real data folder: only for the machines of GitHub'); const crypto = require('crypto'); const v = '0.12.4'; const name = `SwoopDive-${v}-mac-${process.arch}.dmg`; const base = `https://github.com/faysaliteng/swoopdive/releases/download/v${v}/`;
  const get = async (n) => { const r = await fetch(base + n); if (!r.ok) throw said(`${n}: ${r.status}`); return Buffer.from(await r.arrayBuffer()); }; const sums = (await get('SHA256SUMS.txt')).toString('utf8'); const b = await get(name); if (!sums.includes(`${crypto.createHash('sha256').update(b).digest('hex')}  ${name}`)) throw said(`${name} is not what the release says`);
  const dmg = path.join(tmp, name); fs.writeFileSync(dmg, b); const dir = path.join(tmp, 'electron'); fs.mkdirSync(dir); const app = path.join(dir, `${NAME}.app`); unpack(dmg, path.join(tmp, 'disk'), app); execFileSync('/usr/bin/open', ['-n', '-g', app]); await sleep(after * 1000);
  const main = run('/bin/ps', ['-axo', 'pid=,comm=']).split('\n').map((l) => l.trim()).find((l) => l.endsWith(`${dir.replace(/^\/private/, '')}/${NAME}.app/Contents/MacOS/${NAME}`)); if (!main) throw said(`${v} is not running after ${after} s`); const pid = Number(main.split(' ')[0]); const { own } = belongs(pid); process.kill(pid, 'SIGTERM'); if (!await until(() => !lives(pid), 20000)) process.kill(pid, 'SIGKILL'); return { version: v, all: own };
}
function unpack(dmg, at, app) { fs.mkdirSync(at, { recursive: true }); run('/usr/bin/hdiutil', ['attach', dmg, '-readonly', '-nobrowse', '-noautoopen', '-mountpoint', at]); try { run('/usr/bin/ditto', [path.join(at, `${NAME}.app`), app]); } finally { run('/usr/bin/hdiutil', ['detach', at]); } }

async function once(app, { seen, after, tmp, n, shot }) {
  const out = path.join(tmp, `run-${n}`); const data = path.join(tmp, `data-${n}`); fs.mkdirSync(out); fs.mkdirSync(data); const env = { SWOOPDIVE_APP_DATA: data, SWOOPDIVE_APP_TEST: path.join(__dirname, 'open-inside.js'), OPEN_OUT: out, ...(seen ? {} : { SWOOPDIVE_UNSEEN: '1' }) };
  const words = () => ['out.txt', 'err.txt'].map((f) => { try { return fs.readFileSync(path.join(out, f), 'utf8').trim(); } catch (_) { return ''; } }).filter(Boolean).join('\n').slice(-3000);
  const t0 = Date.now(); execFileSync('/usr/bin/open', ['-n', '-g', ...Object.entries(env).flatMap(([k, v]) => ['--env', `${k}=${v}`]), '--stdout', path.join(out, 'out.txt'), '--stderr', path.join(out, 'err.txt'), app]);
  const up = await until(() => read(path.join(out, 'up.json')), 90000); if (!up) { const pid = Number((new RegExp(`^\\s*(\\d+)\\s+${app.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/Contents/MacOS/${NAME}$`, 'm').exec(run('/bin/ps', ['-axo', 'pid=,comm='])) || [])[1]); if (pid) process.kill(pid, 'SIGKILL'); throw said(`the window did not come within 90 s; the app ${pid ? 'was running' : 'was not running any more'}. It said: ${words() || 'nothing'}`); }
  const bad = []; if (up.packaged || up.data !== data || !up.home.startsWith(data) || !up.claude.startsWith(data)) bad.push(`it is not apart: ${JSON.stringify(up)}`); if (!up.resources.startsWith(fs.realpathSync(app))) bad.push(`it took its files from ${up.resources}`); if (!(up.text > 100)) bad.push(`the window is empty: ${up.text}`); if (up.visible !== seen && seen) bad.push('the window is not on the screen');
  let all = [];
  const look = () => { const r = belongs(up.pid); if (r.stray.length) bad.push(`processes of WebKit that nobody answers for: ${r.stray.map((p) => `${p.name} ${p.pid}`).join(', ')}`); const pages = r.own.filter((p) => /WebKit\.WebContent/.test(p.name)).length; if (pages < 2) bad.push(`${pages} processes of pages were found, and the engine and the window need two`); if (r.own.some((p) => p.bytes === null)) bad.push('macOS did not say what every process holds'); return r.own; };
  if (after && !bad.length) { await sleep(Math.max(0, t0 + after * 1000 - Date.now())); if (!lives(up.pid)) bad.push(`it ended by itself. It said: ${words() || 'nothing'}`); else { all = look(); if (shot) spawnSync('/usr/sbin/screencapture', ['-x', shot]); } } else { await sleep(5000); if (lives(up.pid)) all = look(); else bad.push('it ended by itself'); }
  fs.writeFileSync(path.join(out, 'end'), ''); if (!await until(() => !lives(up.pid), 20000)) { bad.push('it did not end when it was told to'); process.kill(up.pid, 'SIGKILL'); } const over = read(path.join(out, 'over.json')); if (!over) bad.push('it did not get to its end'); else if (over.errors.length) bad.push(`errors: ${over.errors.join(' | ')}`);
  const left = await until(() => all.every((p) => !lives(p.pid)), 15000) ? [] : all.filter((p) => lives(p.pid)); if (left.length) bad.push(`still there after its end: ${left.map((p) => `${p.name} ${p.pid}`).join(', ')}`); return { upMs: up.at - t0, all, bad, words: words() };
}

async function main(argv) {
  if (process.platform !== 'darwin') throw said('a Mac only'); const o = { starts: 3, after: 60 }; let from = ''; for (let i = 0; i < argv.length; i++) { const k = argv[i]; if (k === '--seen' || k === '--electron') o[k.slice(2)] = true; else if (/^--(?:starts|after|out|most-mb|most-s)$/.test(k)) o[k.slice(2)] = k === '--out' ? argv[++i] : Number(argv[++i]); else if (k.startsWith('--') || from) throw said(`unknown: ${k}`); else from = path.resolve(k); } if (!from || !fs.existsSync(from)) throw said('which .dmg?');
  const out = path.resolve(o.out || path.dirname(from)); fs.mkdirSync(out, { recursive: true }); const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'swoopdive-open-'))); const app = path.join(tmp, `${NAME}.app`); const before = users(); const mine = kept(`${ID}.trial`); const runs = []; const bad = []; let was = null;
  try {
    unpack(from, path.join(tmp, 'disk'), app);
    const id = run('/usr/bin/plutil', ['-extract', 'CFBundleIdentifier', 'raw', '-o', '-', path.join(app, 'Contents', 'Info.plist')]).trim(); if (id !== `${ID}.trial` || !forTests(path.join(app, 'Contents', 'MacOS', NAME))) throw said('This is not the build for tests, and would work with the data of the user of this Mac. Make it with tiny/pack/build.sh apart and pack.js mac --apart.');
    for (let n = 1; n <= o.starts; n++) { const last = n === o.starts; const r = await once(app, { seen: !!o.seen, after: last ? o.after : 0, tmp, n, shot: last && o.seen ? path.join(out, 'open.png') : '' }); runs.push(r); bad.push(...r.bad.map((b) => `start ${n}: ${b}`)); if (r.words) console.log(`start ${n} said:\n${r.words}`); if (r.bad.length) break; }
    const seen = [...new Set(runs.map((r) => kinds(r.all)))]; if (seen.length > 1 && !bad.length) bad.push(`not every start had the same processes: ${seen.join(' | ')}`); if (o.electron && !bad.length) was = await electron(tmp, o.after);
  } finally {
    spawnSync('/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister', ['-u', app]); fs.rmSync(tmp, { recursive: true, force: true }); await sleep(500); for (const p of mine) fs.rmSync(p, { recursive: true, force: true });
  }
  const now = users(); now.forEach((l, i) => { if (l !== before[i]) bad.push(`this place of the real app has changed: ${before[i]} -> ${l}`); }); const { all } = runs[runs.length - 1]; const sum = all.reduce((a, p) => a + (p.bytes || 0), 0); const ms = runs.map((r) => r.upMs);
  console.log(`window there after ${ms.map((x) => (x / 1000).toFixed(2)).join(', ')} s (from the call of "open"; the first time macOS looks through a new app)`); if (all.length) { console.log(`${mb(sum)} MB in ${all.length} processes after ${o.after} s`); for (const p of [...all].sort((a, b) => b.bytes - a.bytes)) console.log(`${String(mb(p.bytes || 0)).padStart(10)}  ${p.name}`); console.log('counted: the footprint of the app, of what it started, and of the processes that macOS runs for its pages; the same ones at every start, and all gone with the app'); }
  if (was) { console.log(`for comparison ${was.version} with Electron, counted in the same way on the same computer: ${mb(was.all.reduce((a, p) => a + (p.bytes || 0), 0))} MB in ${was.all.length} processes after ${o.after} s`); for (const p of was.all) console.log(`${String(mb(p.bytes || 0)).padStart(10)}  ${p.name}`); }
  if (o['most-mb'] && mb(sum) > o['most-mb']) bad.push(`${mb(sum)} MB is more than ${o['most-mb']}`); if (o['most-s'] && Math.min(...ms) > o['most-s'] * 1000) bad.push(`no start was faster than ${o['most-s']} s`);
  fs.writeFileSync(path.join(out, 'open.json'), `${JSON.stringify({ system: `macOS ${os.release()} ${os.arch()}`, seen: !!o.seen, startMs: ms, afterS: o.after, bytes: sum, processes: all.map(({ name, bytes }) => ({ name, bytes })), electron: was && was.all.map(({ name, bytes }) => ({ name, bytes })), bad }, null, 1)}\n`); if (bad.length) throw said(bad.join('\n')); console.log('in order');
}
main(process.argv.slice(2)).catch((e) => { console.error(e.said ? e.message : e.stack); process.exitCode = 1; });
