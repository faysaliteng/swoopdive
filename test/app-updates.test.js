'use strict';
/** Looking for a new version and fetching it: what is asked, when, and everything that must not get through. No test goes on the internet. */
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const os = require('os'); const path = require('path'); const crypto = require('crypto'); const http = require('http');
const { createUpdates, newer, fileFor, plain, release, sumOf, SAYS, LATEST, FILES } = require('../app/lib/updates'); const { createStore, DEFAULTS } = require('../app/lib/store'); const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

const hex = (b) => crypto.createHash('sha256').update(b).digest('hex'); const DMG = crypto.randomBytes(300000); const NAME = 'SwoopDive-0.13.0-mac-arm64.dmg'; const AT = Date.UTC(2026, 11, 28, 9); const DAY = 86400000; const STORE = 'https://release-assets.githubusercontent.com/x/1?sig=2';
/** A release page as GitHub answers it, and a made-up connection to it. `web`: other answers for some addresses. */
function world(o = {}) {
  const tag = o.tag || 'v0.13.0'; const v = tag.replace(/^v/, ''); const name = NAME.replace('0.13.0', v); const body = o.file || DMG; const base = `${FILES}${tag}/`; const sums = o.sums === undefined ? `${hex(DMG)}  ${name}\n${'a'.repeat(64)}  SwoopDive-${v}-win-x64.exe\n` : o.sums;
  const json = { tag_name: tag, draft: false, prerelease: false, published_at: '2026-12-27T10:00:00Z', body: '**New.** It can be brought up to date.\n\n- One\n- Two', assets: [{ name: 'SHA256SUMS.txt', size: Buffer.byteLength(sums), browser_download_url: `${base}SHA256SUMS.txt`, digest: null }, { name, size: DMG.length, browser_download_url: `${base}${name}`, digest: `sha256:${hex(DMG)}`, ...(o.asset || {}) }], ...(o.json || {}) };
  const say = (status, b, headers = {}) => ({ status, body: Buffer.isBuffer(b) ? b : Buffer.from(b), headers }); const web = { [LATEST]: () => say(200, JSON.stringify(json)), [`${base}SHA256SUMS.txt`]: () => ({ status: 302, to: 'https://release-assets.githubusercontent.com/sums' }), 'https://release-assets.githubusercontent.com/sums': () => say(200, sums), [`${base}${name}`]: () => ({ status: 302, to: STORE }), [STORE]: () => say(200, body, { 'content-length': String(body.length) }), ...(o.web || {}) };
  const x = { asked: [], sent: [], notes: [], went: [], put: [], dropped: [], t: AT, busy: false, holds: '', on: true, online: true, name, dir: fs.mkdtempSync(path.join(os.tmpdir(), 'swoopdive-up-')) }; x.home = path.join(x.dir, 'update');
  const ask = async (url, { headers } = {}) => { x.asked.push([url, headers]); const f = web[url]; if (!f) throw new Error('net::ERR_NAME_NOT_RESOLVED'); const r = await f({ headers, x }); const b = r.body; return { status: r.status, to: r.to, header: (k) => (r.headers || {})[k] || '', drop: () => {}, body: b && (b[Symbol.asyncIterator] && !Buffer.isBuffer(b) ? b : (async function* bits() { for (let i = 0; i < b.length; i += 70000) yield b.subarray(i, i + 70000); }())) }; };
  const swap = { image: false, prepare: async (file, w) => { x.put.push({ ...w, bytes: fs.readFileSync(file) }); if (o.prepare) return o.prepare(file, w); return { fresh: 'new' }; }, go: async (m) => { x.went.push(m); }, drop: (m) => x.dropped.push(m) };
  x.make = (more = {}) => createUpdates({ dir: x.home, version: '0.12.3', platform: 'darwin', arch: 'arm64', ask, swap, now: () => x.t, on: () => x.on, busy: () => x.busy, holds: () => x.holds, online: () => x.online, emit: (e) => x.sent.push(e), note: (n) => x.notes.push(n), waits: [1, 1], silent: 400, pause: 0, ...more }); x.up = x.make(o.more); return x;
}
const left = (x) => (fs.existsSync(x.home) ? fs.readdirSync(x.home).filter((f) => f !== 'state.json') : []); const over = (x) => { x.up.close(); fs.rmSync(x.dir, { recursive: true, force: true }); };
/** The user has looked and presses Install. */
const press = async (x, version = '0.13.0') => { await x.up.look(true); return x.up.install({ version }); };
/** It went wrong: said to the user, nothing put in, nothing left on the disk. */
const kept = (x, r, says) => { assert.strictEqual(r.ok, false); assert.match(r.error, says); assert.match(x.up.state().error, says); assert.deepStrictEqual([x.put.length, x.went.length, left(x)], [0, 0, []]); assert.strictEqual(x.up.state().phase, ''); over(x); };

test('updates: only a later version is a new one; numbers are compared as numbers, and what is no version never is', () => {
  for (const [a, b] of [['0.12.4', '0.12.3'], ['0.13.0', '0.12.9'], ['1.0.0', '0.99.99'], ['0.12.10', '0.12.9'], ['v0.12.4', '0.12.3']]) { assert.strictEqual(newer(a, b), true, `${a} after ${b}`); assert.strictEqual(newer(b, a), false, `${b} after ${a}`); }
  for (const x of ['0.12.3', 'speech-models-1', '', null, '0.13', '0.13.0-beta', '9.9.9.9', '1e9.0.0', '../../9.9.9']) assert.strictEqual(newer(x, '0.12.3'), false, String(x));
});

test('updates: the file for this computer goes by system and processor, with the names the release really has', () => {
  const f = (platform, arch, image) => fileFor({ platform, arch, image, version: '0.12.3' }).replace('SwoopDive-0.12.3-', '');
  assert.deepStrictEqual([f('darwin', 'arm64'), f('darwin', 'x64'), f('win32', 'x64'), f('win32', 'arm64'), f('linux', 'x64'), f('linux', 'arm64'), f('linux', 'x64', true), f('linux', 'arm64', true)], ['mac-arm64.dmg', 'mac-x64.dmg', 'win-x64.exe', 'win-x64.exe', 'linux-amd64.deb', 'linux-arm64.deb', 'linux-x86_64.AppImage', 'linux-arm64.AppImage']);
  assert.deepStrictEqual([f('freebsd', 'x64'), f('linux', 'ia32')], ['', '']);
});

test('updates: a look finds the new version with its first lines, sends no word about the user or the computer, and keeps what it found', async () => {
  const x = world(); assert.deepStrictEqual(await x.up.look(true), { ok: true, newer: true }); const s = x.up.state(); assert.deepStrictEqual([s.version, s.newest.version, s.at, s.phase, s.error], ['0.12.3', '0.13.0', AT, '', '']); assert.deepStrictEqual(s.newest.notes, ['New. It can be brought up to date.', '• One', '• Two']);
  assert.strictEqual(s.newest.page, 'https://github.com/faysaliteng/swoopdive/releases/tag/v0.13.0'); assert.deepStrictEqual(x.asked, [[LATEST, { accept: 'application/vnd.github+json' }]]); const y = x.make(); assert.deepStrictEqual([y.state().newest.version, y.state().at], ['0.13.0', AT], 'after a new start it still stands there'); over(x);
});

test('updates: the connection says "SwoopDive" and nothing more, sends no cookie, and hands a redirect back instead of following it', async () => {
  const { overNet } = require('../app/lib/upkeep'); const made = []; const net = { request: (o) => { const r = { o, h: {}, on: {}, aborted: 0 }; made.push(r); return { setHeader: (k, v) => { r.h[k] = v; }, on: (k, f) => { r.on[k] = f; }, abort: () => { r.aborted++; }, end: () => setImmediate(() => r.on.redirect(302, 'GET', 'https://elsewhere.example/')) }; } };
  const a = await overNet(net)('https://api.github.com/x', { headers: { accept: 'y' } }); assert.deepStrictEqual([a.status, a.to, a.body], [302, 'https://elsewhere.example/', null]); const [r] = made; assert.deepStrictEqual(r.h, { 'User-Agent': 'SwoopDive', 'Accept-Language': 'en', accept: 'y' });
  assert.deepStrictEqual([r.o.redirect, r.o.credentials, r.o.useSessionCookies, r.aborted], ['manual', 'omit', false, 1]);
});

test('updates: the notes come as plain words: no HTML, no signs of Markdown, no letters that turn the line round, and not too much of them', () => {
  const p = (t, o) => plain(t, o).notes; assert.deepStrictEqual(p('<script>alert(1)</script><img src=x onerror="alert(2)">Hello <b>you</b><!-- secret -->'), ['Hello you']); assert.deepStrictEqual(p('<style>*{display:none}</style># **A** [link](javascript:alert(1)) and `code`'), ['A link and code']);
  assert.deepStrictEqual(p('## Head\r\n\r\n* one\n- two\n| a | b |\n|---|---|\n---\nlinux-x86_64.AppImage, 3 < 4 and 5 > 4'), ['Head', '• one', '• two', 'linux-x86_64.AppImage, 3 < 4 and 5 > 4']); assert.deepStrictEqual(p('safe\u202Eevil\u0007 <iframe'), ['safe evil <iframe']); assert.deepStrictEqual(p('<script>never closed'), []);
  const long = plain(Array.from({ length: 40 }, (_, i) => `line ${i} ${'word '.repeat(30)}`).join('\n')); assert.ok(long.more && long.notes.length <= 9 && long.notes.join('').length < 1000); assert.deepStrictEqual([plain(null).notes, plain('a').more], [[], false]);
  const ui = read('app/ui/updates.js'); assert.doesNotMatch(ui, /innerHTML|outerHTML|insertAdjacentHTML|document\.write/); assert.match(ui, /asWritten\(t, 'p'\)/);
});

test('updates: an install fetches the file for this computer, says how far it is, checks it, and only then gives it on', async () => {
  const x = world(); const r = await press(x); assert.deepStrictEqual(r, { ok: true, goes: true }); assert.strictEqual(x.put.length, 1); assert.ok(x.put[0].bytes.equals(DMG)); assert.deepStrictEqual([x.put[0].version, x.put[0].name, x.put[0].sha256], ['0.13.0', NAME, hex(DMG)]); assert.strictEqual(x.went.length, 1); assert.strictEqual(x.went[0].version, '0.13.0');
  const loads = x.sent.filter((e) => e.phase === 'loads').map((e) => e.part); assert.ok(loads.length > 3 && loads[loads.length - 1] === 1 && loads.every((p, i) => !i || p >= loads[i - 1])); assert.deepStrictEqual([...new Set(x.sent.map((e) => e.phase))].filter(Boolean), ['looks', 'loads', 'checks', 'goes']); assert.deepStrictEqual(left(x), [], 'the download is cleared away'); over(x);
});

test('updates: a file with another SHA-256 is deleted and never put in, also when it has the right size', async () => { const bad = Buffer.from(DMG); bad[1234] ^= 1; const x = world({ file: bad }); kept(x, await press(x), /not the file it should be, so it was deleted/); });
test('updates: a file that is longer or shorter than it should be is not put in', async () => {
  const long = Buffer.concat([DMG, Buffer.from('x')]); let x = world({ file: long }); kept(x, await press(x), /not the file it should be/); x = world({ web: { [STORE]: () => ({ status: 200, body: long, headers: {} }) } }); kept(x, await press(x), /not the file it should be/);
  x = world({ web: { [STORE]: () => ({ status: 200, body: DMG.subarray(0, 1000), headers: {} }) } }); kept(x, await press(x), /broke off/);
});
test('updates: without its number in SHA256SUMS.txt, or when that and GitHub’s own number differ, nothing is downloaded', async () => {
  for (const o of [{ sums: '' }, { sums: `${hex(DMG)}  SwoopDive-0.13.0-mac-x64.dmg\n` }, { sums: `${hex(DMG)}  ${NAME}\n${'b'.repeat(64)}  ${NAME}\n` }, { sums: `${'c'.repeat(64)}  ${NAME}\n` }, { asset: { digest: `sha256:${'d'.repeat(64)}` } }]) { const x = world(o); const r = await press(x); assert.ok(!x.asked.some(([u]) => u.endsWith(NAME) || u === STORE)); kept(x, r, /cannot be checked/); }
  const x = world({ asset: { digest: undefined } }); assert.ok((await press(x)).goes, 'SHA256SUMS.txt alone is enough'); over(x); assert.strictEqual(sumOf(`${'A'.repeat(64)} *x.dmg\r\n`, 'x.dmg'), 'a'.repeat(64)); assert.strictEqual(sumOf(`${'a'.repeat(64)}  evil-x.dmg`, 'x.dmg'), '');
});
test('updates: never the same version again and never an older one, whatever the page offers', async () => {
  for (const tag of ['v0.12.3', 'v0.12.2', 'v0.9.9']) { const x = world({ tag }); assert.deepStrictEqual(await x.up.look(true), { ok: true, newer: false }); assert.strictEqual(x.up.state().newest, null); kept(x, await x.up.install({ version: tag.slice(1) }), /newest version/); }
  for (const json of [{ tag_name: 'speech-models-1' }, { draft: true }, { prerelease: true }, { tag_name: 'v0.13.0/../../evil' }]) { const x = world({ json }); assert.deepStrictEqual(await x.up.look(true), { ok: true, newer: false }); kept(x, await x.up.install({ version: '0.13.0' }), /newest version/); }
});
test('updates: a file whose address is not that of this release is not there for it', async () => {
  for (const u of [`https://evil.example/${NAME}`, `http://github.com/faysaliteng/swoopdive/releases/download/v0.13.0/${NAME}`, `https://github.com/someone/swoopdive/releases/download/v0.13.0/${NAME}`, `https://github.com.evil.example/faysaliteng/swoopdive/releases/download/v0.13.0/${NAME}`, `https://github.com@evil.example/${NAME}`, `${FILES}v0.12.0/${NAME}`]) { const x = world({ asset: { browser_download_url: u } }); const r = await press(x); assert.ok(!x.asked.some(([a]) => a === u)); kept(x, r, /no file for this computer/); }
  assert.deepStrictEqual(release({ tag_name: 'v1.0.0', assets: [{ name: '../x.dmg', size: 1, browser_download_url: `${FILES}v1.0.0/../x.dmg` }, { name: 'a.dmg', size: 0, browser_download_url: `${FILES}v1.0.0/a.dmg` }, null] }).files, []);
});
test('updates: a redirect to another place ends it, for the file, for the sums and for the question itself', async () => {
  const to = (u) => () => ({ status: 302, to: u }); const file = `${FILES}v0.13.0/${NAME}`; const sums = `${FILES}v0.13.0/SHA256SUMS.txt`; const evil = { 'https://evil.example/f': () => ({ status: 200, body: DMG, headers: {} }) };
  for (const u of ['https://evil.example/f', 'http://release-assets.githubusercontent.com/f', 'https://release-assets.githubusercontent.com.evil.example/f', 'https://release-assets.githubusercontent.com:8443/f', 'https://a:b@release-assets.githubusercontent.com/f', 'https://raw.githubusercontent.com/f', 'file:///etc/hosts']) { const x = world({ web: { ...evil, [file]: to(u) } }); const r = await press(x); assert.ok(!x.asked.some(([a]) => a === u), u); kept(x, r, /not GitHub’s/); }
  let x = world({ web: { ...evil, [STORE]: to('https://evil.example/f') } }); kept(x, await press(x), /not GitHub’s/); x = world({ web: { ...evil, [sums]: to('https://evil.example/f') } }); kept(x, await press(x), /not GitHub’s/); x = world({ web: { [STORE]: to(STORE) } }); kept(x, await press(x), /not GitHub’s/);
  x = world({ web: { ...evil, [LATEST]: to('https://evil.example/f') } }); const r = await x.up.look(true); assert.strictEqual(r.ok, false); assert.match(r.error, /not GitHub’s/); assert.deepStrictEqual(x.asked.map(([a]) => a), [LATEST]); over(x);
});

test('updates: a connection that breaks goes on where it stopped; one that falls silent is given up after a few tries', async () => {
  const cut = () => { let n = 0; return ({ headers }) => { const from = Number((/bytes=(\d+)-/.exec(headers.range || '') || [])[1] || 0); n++; if (n > 2) return { status: 206, body: DMG.subarray(from), headers: { 'content-range': `bytes ${from}-${DMG.length - 1}/${DMG.length}` } }; const part = DMG.subarray(from, from + 90000); return { status: from ? 206 : 200, headers: { 'content-range': from ? `bytes ${from}-${DMG.length - 1}/${DMG.length}` : '' }, body: (async function* b() { yield part; throw new Error('gone'); }()) }; }; };
  let x = world({ web: { [STORE]: cut() } }); assert.ok((await press(x)).goes); assert.ok(x.put[0].bytes.equals(DMG)); assert.deepStrictEqual(x.asked.filter(([u]) => u === STORE).map(([, h]) => h.range || ''), ['', 'bytes=90000-', 'bytes=180000-']); over(x);
  x = world({ web: { [STORE]: () => ({ status: 200, headers: {}, body: (async function* b() { yield DMG.subarray(0, 10); await new Promise((r) => setTimeout(r, 5000).unref()); }()) }) }, more: { silent: 60 } }); kept(x, await press(x), /broke off/);
  let once = true; x = world({ web: { [STORE]: () => { const all = !once; once = false; return { status: 200, headers: {}, body: all ? DMG : (async function* b() { yield DMG.subarray(0, 50000); throw new Error('gone'); }()) }; } } }); assert.ok((await press(x)).goes, 'a server that sends all of it again'); assert.ok(x.put[0].bytes.equals(DMG)); over(x);
});

test('updates: without a connection the daily look is silent, and the button says it in a sentence', async () => {
  const x = world({ web: { [LATEST]: null } }); assert.strictEqual((await x.up.tick()).ok, false); assert.deepStrictEqual([x.up.state().error, x.up.state().at, x.notes], ['', 0, []]); assert.strictEqual((await x.up.look(true)).error, SAYS.off); assert.strictEqual(x.up.state().error, SAYS.off); x.online = false; assert.strictEqual(x.up.tick(), null); over(x);
  const y = world({ web: { [LATEST]: () => ({ status: 403, body: Buffer.from('{}'), headers: {} }) } }); assert.strictEqual((await y.up.look(true)).error, SAYS.many); over(y); const z = world({ web: { [LATEST]: () => ({ status: 200, body: Buffer.from('<html>sign in to this network</html>'), headers: {} }) } }); assert.strictEqual((await z.up.look(true)).error, SAYS.odd); assert.strictEqual(z.up.state().at, 0); over(z);
});

test('updates: the daily look comes once a day, never while a job runs, and not at all when it is switched off', async () => {
  const x = world(); x.busy = true; assert.strictEqual(x.up.tick(), null); x.busy = false; x.on = false; assert.strictEqual(x.up.tick(), null); assert.strictEqual(x.asked.length, 0); x.on = true; await x.up.tick(); assert.strictEqual(x.asked.length, 1); assert.deepStrictEqual(x.notes.map((n) => n.text), ['There is a newer version: 0.13.0']);
  x.t += DAY - 1000; assert.strictEqual(x.up.tick(), null); x.t += 2000; await x.up.tick(); assert.strictEqual(x.asked.length, 2); assert.strictEqual(x.notes.length, 1, 'the same version is noted once'); x.t -= 40 * DAY; assert.ok(x.up.tick(), 'a clock that was put back does not stop it for ever'); await x.up.look(); assert.deepStrictEqual([x.put.length, x.went.length], [0, 0], 'a look never installs'); over(x);
  const y = world({ more: { packed: false } }); assert.strictEqual(y.up.tick(), null, 'not from the source code'); assert.strictEqual((await press(y)).error, SAYS.source); assert.strictEqual(y.put.length, 0); over(y); assert.strictEqual(DEFAULTS.updates, true); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'swoopdive-st-')); const st = createStore({ dir }); st.set({ updates: false }); assert.strictEqual(createStore({ dir }).settings().updates, false); fs.rmSync(dir, { recursive: true });
});

test('updates: the start is not held up: the first look comes later, by a timer that keeps nothing alive', () => {
  const x = world(); const was = global.setTimeout; const set = []; global.setTimeout = (f, ms) => { set.push(ms); const t = was(() => {}, 1e6); const u = t.unref.bind(t); t.unref = () => { set.push('free'); return u(); }; return t; }; try { x.up.begin(); } finally { global.setTimeout = was; } assert.deepStrictEqual(set, [90000, 'free']); assert.strictEqual(x.asked.length, 0); over(x);
});

test('updates: a job that runs is never cut off: Install says so at once, and when one began during the download it waits for another press', async () => {
  const x = world(); await x.up.look(true); x.holds = 'SwoopDive is working.'; assert.deepStrictEqual(await x.up.install({ version: '0.13.0' }), { ok: false, error: 'SwoopDive is working.' }); assert.strictEqual(x.asked.length, 1); x.holds = ''; over(x);
  const y = world({ prepare: async () => { y.holds = 'SwoopDive is working.'; return { fresh: 'new' }; } }); const r = await press(y); assert.match(r.error, /is here and checked\. SwoopDive is working/); assert.deepStrictEqual([y.went.length, y.up.state().phase], [0, 'ready']); assert.ok(!y.sent.some((e) => e.phase === 'goes'), 'the window does not say that it closes'); assert.strictEqual((await y.up.install({ version: '0.13.0' })).ok, false); y.holds = ''; const n = y.asked.length; assert.ok((await y.up.install({ version: '0.13.0' })).goes); assert.strictEqual(y.asked.length, n, 'nothing is downloaded twice'); assert.strictEqual(y.went.length, 1); over(y);
});

test('updates: a job that begins while the window says that it closes is not cut off either, and two presses are one', async () => {
  const x = world({ more: { pause: 80 } }); await x.up.look(true); const p = x.up.install({ version: '0.13.0' }); assert.strictEqual((await x.up.install({ version: '0.13.0' })).error, SAYS.busy); assert.ok(await (async () => { for (let i = 0; i < 400; i++) { if (x.up.state().phase === 'goes') return true; await new Promise((r) => setTimeout(r, 2)); } return false; })()); x.holds = 'SwoopDive is working.';
  assert.match((await p).error, /is here and checked/); assert.deepStrictEqual([x.went.length, x.up.state().phase, x.put.length], [0, 'ready', 1]); x.holds = ''; assert.ok((await x.up.install({ version: '0.13.0' })).goes); assert.strictEqual(x.went.length, 1); over(x);
});

test('updates: a job of another program, such as Claude, holds it back as well: whoever has the turn is asked', async () => {
  const { createUpkeep } = require('../app/lib/upkeep'); const { takeTurn } = require('../src/one-at-a-time'); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'swoopdive-uk-')); const tmp = process.env.TMPDIR; process.env.TMPDIR = dir; // the turn of the real computer is left alone
  try {
    const calls = []; const web = { api: JSON.stringify({ tag_name: 'v0.13.0', assets: [] }) }; const net = { isOnline: () => true, request: (o) => { calls.push(o.url); const on = {}; return { setHeader() {}, on: (k, f) => { on[k] = f; }, abort() {}, end: () => setImmediate(() => { const { Readable } = require('stream'); const b = Readable.from([Buffer.from(web.api)]); b.statusCode = 200; b.headers = {}; on.response(b); }) }; } };
    const off = { on: () => false }; let busy = false; let standby = false; const service = { log() {}, busy: () => busy, facts: () => false, quiet: () => false, absent: { standby: { on: () => standby }, watch: off } }; process.getSystemVersion = process.getSystemVersion || (() => '27.0');
    const up = createUpkeep({ electron: { app: { getVersion: () => '0.12.3', isPackaged: true, runningUnderARM64Translation: false, quit() { throw new Error('never'); }, getPath: () => dir }, net, shell: {} }, dir, core: path.join(__dirname, '..'), shop: false, store: () => ({ settings: () => ({ updates: true }) }), service: () => service, voice: () => null, send() {}, show() {}, openAccess() {} });
    assert.strictEqual((await up.op('updates', { action: 'look' })).newest.version, '0.13.0'); const press1 = () => up.op('updates', { action: 'install', version: '0.13.0' }); const free = await takeTurn(); assert.match((await press1()).error, /^Another program works with SwoopDive just now/); free(); assert.match((await press1()).error, /no file for this computer|no installer for this Windows/, 'free again: it goes on'); assert.ok(!fs.existsSync(path.join(dir, `swoopdive-${process.getuid ? process.getuid() : 'user'}.turn`)), 'and the turn is given back');
    busy = true; assert.match((await press1()).error, /^SwoopDive is working/); busy = false; standby = true; assert.match((await press1()).error, /^Standby or the emergency mode is on/); assert.ok(calls.every((u) => u === LATEST)); up.close();
  } finally { if (tmp === undefined) delete process.env.TMPDIR; else process.env.TMPDIR = tmp; fs.rmSync(dir, { recursive: true, force: true }); }
});

test('updates: it installs the version the user saw; when a newer one came meanwhile it says so and waits', async () => {
  const x = world(); const r = await press(x, '0.12.9'); kept(x, r, /even newer version, 0\.13\.0/); const y = world(); await y.up.look(true); y.t += 2 * 3600000; assert.ok((await y.up.install({ version: '0.13.0' })).goes); assert.strictEqual(y.asked.filter(([u]) => u === LATEST).length, 2, 'what was found hours ago is asked for again'); over(y);
});

test('updates: a download can be stopped, and leaves nothing behind', async () => {
  const x = world({ web: { [STORE]: () => ({ status: 200, headers: {}, body: (async function* b() { for (let i = 0; i < 30; i++) { yield DMG.subarray(i * 1000, i * 1000 + 1000); await new Promise((r) => setTimeout(r, 20)); } }()) }) }, more: { silent: 100 } }); await x.up.look(true); const p = x.up.install({ version: '0.13.0' }); while (!(x.up.state().phase === 'loads' && x.up.state().part > 0)) await new Promise((r) => setTimeout(r, 5));
  assert.strictEqual((await x.up.install({ version: '0.13.0' })).error, SAYS.busy); x.up.stop(); assert.deepStrictEqual(await p, { ok: true, stopped: true }); assert.deepStrictEqual([x.up.state().phase, x.up.state().error, x.put.length, left(x)], ['', '', 0, []]); over(x);
});

test('updates: Stop ends it also when the data keeps coming', async () => {
  const x = world({ web: { [STORE]: () => ({ status: 200, headers: {}, body: (async function* b() { for (let i = 0; i < 30; i++) { yield DMG.subarray(i * 10000, i * 10000 + 10000); await new Promise((r) => setTimeout(r, 4)); } }()) }) } }); await x.up.look(true); const p = x.up.install({ version: '0.13.0' }); while (!(x.up.state().phase === 'loads' && x.up.state().part > 0)) await new Promise((r) => setTimeout(r, 1));
  x.up.stop(); assert.deepStrictEqual(await p, { ok: true, stopped: true }); assert.deepStrictEqual([x.put.length, x.went.length, left(x), x.up.state().phase], [0, 0, [], '']); over(x);
});

test('updates: too little room is said before the download, and what goes wrong while it is put in is told', async () => {
  const x = world({ more: { room: () => ({ bavail: 10, bsize: 4096 }) } }); const r = await press(x); assert.ok(!x.asked.some(([u]) => u === STORE)); kept(x, r, /not enough free space/); const y = world({ prepare: async () => { throw Object.assign(new Error('The app in the download is damaged.'), { said: true }); } }); assert.match((await press(y)).error, /damaged/); assert.deepStrictEqual([y.went.length, left(y), y.up.state().phase], [0, [], '']); over(y);
  const z = world({ prepare: async () => ({ hand: { text: 'The last step is yours.', line: 'x' } }) }); assert.deepStrictEqual(await press(z), { ok: true, hand: true }); assert.deepStrictEqual([z.up.state().hand.line, z.went.length], ['x', 0]); over(z);
});

test('updates: the copy from the Microsoft Store asks nothing, downloads nothing and writes nothing', async () => {
  const x = world({ more: { shop: true } }); const was = global.setTimeout; let set = 0; global.setTimeout = (...a) => { set++; return was(...a); }; try { x.up.begin(); } finally { global.setTimeout = was; } assert.strictEqual(set, 0); assert.strictEqual(x.up.tick(), null); assert.deepStrictEqual(await x.up.look(true), { ok: false, error: SAYS.store }); assert.strictEqual((await x.up.install({ version: '0.13.0' })).ok, false);
  assert.deepStrictEqual(x.up.state(), { ok: true, store: true, version: '0.12.3' }); assert.deepStrictEqual([x.asked, x.put, fs.existsSync(x.home)], [[], [], false]); over(x); assert.match(read('app/main.js'), /createUpkeep\(\{[^\n]* core: CORE, shop: SHOP,/);
});

test('updates: only the window can ask for it, not the floating bar; and no part of the app starts an install by itself', () => {
  const main = read('app/main.js'); const at = main.indexOf("ipcMain.handle('swoopdive'"); const code = main.slice(at, main.indexOf('return service.call(op, payload);', at)); const free = /if \(float && !\[([^\]]*)\]\.includes\(op\)\)/.exec(code)[1]; assert.doesNotMatch(free, /updates|repair/); assert.ok(code.indexOf('upkeep.op(op') > code.indexOf('if (float && !['));
  const all = ['main.js', ...fs.readdirSync(path.join(__dirname, '../app/lib')).map((f) => `lib/${f}`)].map((f) => read(`app/${f}`)).join('\n'); assert.strictEqual((all.match(/updates\.install\(/g) || []).length, 1); assert.match(all, /p\.action === 'install' \? updates\.install\(/); const ui = read('app/ui/updates.js'); assert.strictEqual((ui.match(/action: 'install'/g) || []).length, 1); assert.match(ui, /\$\('up-install'\)\.addEventListener\('click', async \(\) => \{ own = true; const r = await ask\(\{ action: 'install'/);
});

test('updates: over a real connection: redirects are seen one by one, and the file arrives whole', async () => {
  const s = http.createServer((q, r) => { if (q.url === '/a') { r.writeHead(302, { location: '/b' }); r.end(); return; } r.writeHead(200, { 'content-length': DMG.length }); r.end(DMG); }); await new Promise((r) => s.listen(0, '127.0.0.1', r)); const at = `http://127.0.0.1:${s.address().port}`;
  const real = (p, { headers } = {}) => new Promise((done, fail) => { http.get(at + p, { headers, agent: false }, (r) => done({ status: r.statusCode, to: r.headers.location, header: (k) => r.headers[k] || '', body: r, drop: () => r.destroy() })).on('error', fail); });
  const w = world({ web: { [`${FILES}v0.13.0/${NAME}`]: async () => { const r = await real('/a'); r.drop(); return { status: r.status, to: STORE }; }, [STORE]: async ({ headers }) => { const r = await real('/b', { headers }); return { status: r.status, body: r.body, headers: { 'content-length': r.header('content-length') } }; } } }); assert.ok((await press(w)).goes); assert.ok(w.put[0].bytes.equals(DMG)); over(w); s.close();
});
