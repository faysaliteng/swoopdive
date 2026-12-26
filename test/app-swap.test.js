'use strict';
/** The new version takes the place of the old one: for real on a Mac, with small made-up apps and a made-up disk image in a folder of its own. No app is opened: `open` is a small script here. */
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const os = require('os'); const path = require('path'); const crypto = require('crypto'); const { EventEmitter } = require('events'); const { spawn, spawnSync, execFile, execFileSync } = require('child_process'); const start = require('util').promisify(execFile);
const { createSwap, SCRIPT, WHY } = require('../app/lib/swap'); const { OWN, appOf } = require('../app/lib/mac-app');

const MAC = process.platform === 'darwin'; const notWindows = { skip: process.platform === 'win32' && 'paths and file rights of a Mac and of Linux; what Windows does has a test of its own' };
const mac = { skip: MAC ? false : 'a Mac only' }; const TEST_ID = 'com.swoopdive.swaptest'; const hash = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex'); const later = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 20000) => { const end = Date.now() + ms; while (Date.now() < end) { if (f()) return true; await later(50); } return false; };
const folder = () => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'swoopdive swap '))); // with blanks, as a folder of a user can have
/** A made-up app: a folder with an Info.plist and a program that says its version. */
function app(at, version, { id = TEST_ID, sign = true, needs = '' } = {}) {
  fs.mkdirSync(path.join(at, 'Contents', 'MacOS'), { recursive: true }); const exe = path.join(at, 'Contents', 'MacOS', 'SwoopDive'); fs.writeFileSync(exe, `#!/bin/sh\necho ${version}\n`, { mode: 0o755 });
  fs.writeFileSync(path.join(at, 'Contents', 'Info.plist'), `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict><key>CFBundleIdentifier</key><string>${id}</string><key>CFBundleExecutable</key><string>SwoopDive</string><key>CFBundlePackageType</key><string>APPL</string><key>CFBundleShortVersionString</key><string>${version}</string>${needs ? `<key>LSMinimumSystemVersion</key><string>${needs}</string>` : ''}</dict></plist>\n`);
  if (sign) execFileSync('/usr/bin/codesign', ['--force', '--sign', '-', at], { stdio: 'ignore' }); return at;
}
const says = (at) => { try { return execFileSync(path.join(at, 'Contents', 'MacOS', 'SwoopDive')).toString().trim(); } catch (_) { return ''; } };
let usual = null; // the image with the right app is made once
test.after(() => { if (usual) usual.then((f) => fs.rmSync(path.dirname(f), { recursive: true, force: true })); });
/** An image as a release has it. `hdiutil create` opens a half-done image for a moment, and two at the same time can leave theirs open and locked: so one after the other. */
let turn = Promise.resolve(); const press = (box, dmg) => { turn = turn.catch(() => {}).then(() => start('/usr/bin/hdiutil', ['create', '-srcfolder', box, '-volname', 'SwoopDive', '-format', 'UDZO', '-ov', dmg])); return turn.then(() => dmg); };
/** The quick way for the many wrong ones: nothing is opened for it. It cannot hold a link. */
async function quick(box, dmg) { await start('/usr/bin/hdiutil', ['makehybrid', '-udf', '-udf-volume-name', 'SwoopDive', '-o', dmg, box]); const made = fs.readdirSync(path.dirname(dmg)).find((f) => f.startsWith(path.basename(dmg))); if (made !== path.basename(dmg)) fs.renameSync(path.join(path.dirname(dmg), made), dmg); return dmg; }
function fill(box, version, image) { fs.mkdirSync(box); app(path.join(box, 'SwoopDive.app'), version, image); fs.symlinkSync('/Applications', path.join(box, 'Applications')); }
/** One Mac: Applications with the old app, the data folder, and a disk image with the new one. */
async function world(o1 = null) {
  const dir = folder(); const apps = path.join(dir, 'Applications'); fs.mkdirSync(apps); const old = app(path.join(apps, 'SwoopDive.app'), '1.0.0');
  const dmg = path.join(dir, 'new.dmg');
  if (o1) { const box = path.join(dir, 'box'); fill(box, o1.version || '2.0.0', o1.image); if (o1.extra) o1.extra(box); await (o1.link ? press : quick)(box, dmg); } else { usual = usual || (async () => { const d = folder(); fill(path.join(d, 'box'), '2.0.0'); return press(path.join(d, 'box'), path.join(d, 'usual.dmg')); })(); fs.copyFileSync(await usual, dmg); }
  const x = { dir, apps, old, dmg, data: path.join(dir, 'data'), downloads: path.join(dir, 'Downloads'), quits: 0, shown: [], opened: path.join(dir, 'opened') };
  x.opener = path.join(dir, 'open.sh'); fs.writeFileSync(x.opener, `#!/bin/sh\n[ "$1" = -n ] || exit 9\nv=$("$2/Contents/MacOS/SwoopDive") || exit 1\necho "$v" >> '${x.opened}'\n[ "$v" = 2.0.0 ] && [ ! -e '${dir}/mute' ] && echo "$v" > '${x.data}/started'\nexit 0\n`, { mode: 0o755 });
  x.make = (o = {}) => createSwap({ dir: x.data, version: '1.0.0', id: TEST_ID, platform: 'darwin', exec: path.join(old, 'Contents', 'MacOS', 'SwoopDive'), quit: () => { x.quits++; }, downloads: () => x.downloads, show: (f) => x.shown.push(f), opener: x.opener, wait: 3, system: '27.2.1', ...o }); x.swap = x.make(); return x;
}
const over = (x) => { try { fs.chmodSync(x.apps, 0o755); } catch (_) {} fs.rmSync(x.dir, { recursive: true, force: true }); }; const beside = (x) => fs.readdirSync(x.apps).sort(); const opened = (x) => (fs.existsSync(x.opened) ? fs.readFileSync(x.opened, 'utf8').trim().split('\n') : []);
const disks = () => execFileSync('/usr/bin/hdiutil', ['info']).toString(); const FILE = { version: '2.0.0', name: 'SwoopDive-2.0.0-mac-arm64.dmg', sha256: 'x' };
/** The old app as a process that ends by itself after a while. */
const running = (seconds) => spawn('/bin/sleep', [String(seconds)], { stdio: 'ignore' });

test('swap on a Mac: the new version is laid beside the old one, waits until that has ended, takes its place and is opened', mac, async () => {
  const x = await world(); const made = await x.swap.prepare(x.dmg, FILE); assert.strictEqual(says(made.fresh), '2.0.0'); assert.strictEqual(says(x.old), '1.0.0', 'nothing has changed yet'); assert.doesNotMatch(disks(), new RegExp(path.basename(x.dir)), 'the disk image is closed again'); assert.deepStrictEqual(fs.readdirSync(x.data), ['swap.json']);
  const p = running(2); const y = x.make({ pid: p.pid }); await y.go(made); assert.strictEqual(x.quits, 1); await later(900); assert.strictEqual(says(x.old), '1.0.0', 'as long as it runs, it stays'); assert.deepStrictEqual(opened(x), []);
  assert.ok(await until(() => beside(x).length === 1 && says(x.old) === '2.0.0')); assert.deepStrictEqual([beside(x), opened(x)], [['SwoopDive.app'], ['2.0.0']]);
  const jobs = []; const came = x.make({ version: '2.0.0' }).settle((f) => jobs.push(f)); assert.deepStrictEqual([came.good, came.to, came.text], [true, '2.0.0', 'This is the new version, 2.0.0.']); assert.ok(fs.existsSync(path.join(x.data, 'started')), 'the new version says at once that it runs'); jobs.forEach((f) => f()); assert.deepStrictEqual(fs.readdirSync(x.data), []); assert.strictEqual(x.make({ version: '2.0.0' }).settle(() => {}), null, 'it is told once'); over(x);
});

test('swap on a Mac: when a step fails halfway, or the new version does not start, the old one is back in its place and opened', mac, async () => {
  const go = async (x, made, o = {}) => { await x.make({ pid: 999999, ...o }).go(made); assert.ok(await until(() => fs.existsSync(path.join(x.data, 'result')) && opened(x).at(-1) === '1.0.0'), 'the old one is opened'); await until(() => beside(x).length === 1); };
  // 1: the new app has gone; 2: it cannot be opened; 3: it is opened and never says that it runs
  await Promise.all([['gone', (x, m) => fs.rmSync(m.fresh, { recursive: true }), 'gone'], ['broken', (x, m) => fs.writeFileSync(path.join(m.fresh, 'Contents', 'MacOS', 'SwoopDive'), '#!/bin/sh\nexit 1\n'), 'open'], ['mute', (x) => fs.writeFileSync(path.join(x.dir, 'mute'), ''), 'start']].map(async ([name, harm, why]) => {
    const x = await world(); const made = await x.swap.prepare(x.dmg, FILE); harm(x, made); await go(x, made); assert.deepStrictEqual([beside(x), says(x.old)], [['SwoopDive.app'], '1.0.0'], name); assert.strictEqual(fs.readFileSync(path.join(x.data, 'result'), 'utf8').trim(), why);
    const came = x.make().settle((f) => f()); assert.strictEqual(came.good, false); assert.ok(came.text.startsWith('The update to 2.0.0 did not work, and you still have 1.0.0.') && came.text.endsWith(WHY[why]), came.text); assert.deepStrictEqual(fs.readdirSync(x.data), []); over(x);
  }));
});

test('swap on a Mac: the old app cannot be moved aside, or the second move fails: the old one stays or comes back', mac, async () => {
  const x = await world(); const made = await x.swap.prepare(x.dmg, FILE); const run = (script) => spawnSync('/bin/sh', ['-c', script, 'swoopdive-update', '999999', x.old, made.fresh, made.old, x.data, x.opener, '2']); fs.chmodSync(x.apps, 0o555); run(SCRIPT); fs.chmodSync(x.apps, 0o755); assert.strictEqual(fs.readFileSync(path.join(x.data, 'result'), 'utf8').trim(), 'aside'); assert.strictEqual(says(x.old), '1.0.0'); assert.deepStrictEqual(opened(x), ['1.0.0']);
  const again = await x.make().prepare(x.dmg, FILE); const line = '/bin/mv "$new" "$app" || back place'; assert.ok(SCRIPT.includes(line)); spawnSync('/bin/sh', ['-c', SCRIPT.replace(line, 'false || back place'), 'swoopdive-update', '999999', x.old, again.fresh, again.old, x.data, x.opener, '2']); assert.strictEqual(fs.readFileSync(path.join(x.data, 'result'), 'utf8').trim(), 'place'); assert.deepStrictEqual([says(x.old), opened(x).at(-1)], ['1.0.0', '1.0.0']); assert.ok(!fs.existsSync(again.old) && !fs.existsSync(again.fresh)); over(x);
});

test('swap on a Mac: an app that does not end is not touched', mac, async () => {
  const x = await world(); const p = running(30); const fresh = app(path.join(x.apps, '.SwoopDive-2.0.0-0a0a0a0a.new'), '2.0.0'); fs.mkdirSync(x.data); const quick = SCRIPT.replace('-gt 300', '-gt 3'); assert.notStrictEqual(quick, SCRIPT); const r = spawnSync('/bin/sh', ['-c', quick, 'swoopdive-update', String(p.pid), x.old, fresh, path.join(x.apps, '.SwoopDive-2.0.0-0a0a0a0a.old'), x.data, x.opener, '2']); p.kill();
  assert.strictEqual(r.status, 1); assert.strictEqual(fs.readFileSync(path.join(x.data, 'result'), 'utf8').trim(), 'running'); assert.deepStrictEqual([beside(x), says(x.old), opened(x)], [['SwoopDive.app'], '1.0.0', []]); over(x);
});

test('swap on a Mac: only SwoopDive itself, whole, in the version that was asked for, and one that this macOS can run', mac, async () => {
  const bad = async (o, says1) => { const x = await world(o); await assert.rejects(x.swap.prepare(x.dmg, FILE), (e) => e.said && says1.test(e.message) && /Your SwoopDive is as it was/.test(e.message)); assert.deepStrictEqual([beside(x), says(x.old), fs.readdirSync(x.data)], [['SwoopDive.app'], '1.0.0', []]); assert.doesNotMatch(disks(), new RegExp(path.basename(x.dir))); over(x); };
  await Promise.all([
    bad({ image: { id: 'com.example.other' } }, /is not SwoopDive 2\.0\.0/), bad({ version: '1.9.0' }, /is not SwoopDive 2\.0\.0/), bad({ image: { needs: '99.0' } }, /needs macOS 99\.0/), bad({ image: { sign: false } }, /damaged/),
    bad({ extra: (box) => app(path.join(box, 'Second.app'), '2.0.0') }, /is not SwoopDive/), bad({ extra: (box) => fs.appendFileSync(path.join(box, 'SwoopDive.app', 'Contents', 'MacOS', 'SwoopDive'), '# changed after it was signed\n') }, /damaged/),
    bad({ link: true, extra: (box) => { const away = path.join(path.dirname(box), 'elsewhere.app'); fs.renameSync(path.join(box, 'SwoopDive.app'), away); fs.symlinkSync(away, path.join(box, 'SwoopDive.app')); } }, /is not SwoopDive/), // the right app in every way, but not in the image
  ]);
  const x = await world(); fs.writeFileSync(x.dmg, 'no disk image'); await assert.rejects(x.swap.prepare(x.dmg, FILE), /disk image could not be opened/); assert.deepStrictEqual([beside(x), fs.readdirSync(x.data)], [['SwoopDive.app'], []]); over(x);
});

test('swap on a Mac: where SwoopDive may not write, the file goes to the Downloads and is shown, and nothing else changes', mac, async () => {
  const x = await world(); fs.chmodSync(x.apps, 0o555); const r = await x.swap.prepare(x.dmg, FILE); assert.match(r.hand.text, /may not write in the folder it is in.*drag SwoopDive into Applications/); assert.deepStrictEqual([x.shown, hash(r.hand.file)], [[path.join(x.downloads, FILE.name)], hash(x.dmg)]); assert.deepStrictEqual([beside(x), says(x.old), x.quits], [['SwoopDive.app'], '1.0.0', 0]);
  const again = await x.swap.prepare(x.dmg, FILE); assert.strictEqual(path.basename(again.hand.file), 'SwoopDive-2.0.0-mac-arm64 (2).dmg', 'a file that is there is not written over'); fs.chmodSync(x.apps, 0o755);
  const odd = path.join(x.dir, 'AppTranslocation', 'd', 'SwoopDive.app'); app(odd, '1.0.0'); assert.ok((await x.make({ exec: path.join(odd, 'Contents', 'MacOS', 'SwoopDive') }).prepare(x.dmg, FILE)).hand, 'where macOS starts a copy that was never moved, there is nothing to replace'); assert.strictEqual(says(odd), '1.0.0'); assert.ok((await x.make({ exec: '/usr/local/bin/node' }).prepare(x.dmg, FILE)).hand); over(x);
});

test('swap: paths are arguments of the shell and never part of its text', notWindows, () => {
  assert.doesNotMatch(SCRIPT, /Applications|SwoopDive/); const source = fs.readFileSync(path.join(__dirname, '../app/lib/swap.js'), 'utf8'); const text = source.slice(source.indexOf('const SCRIPT = `'), source.indexOf('/** What the user reads')); assert.ok(text.length > 900); assert.doesNotMatch(text, /[^\\]\$\{/, 'nothing is put into it'); assert.strictEqual(spawnSync('/bin/sh', ['-n', '-c', SCRIPT]).status, 0); assert.match(fs.readFileSync(path.join(__dirname, '../app/lib/swap.js'), 'utf8'), /alone\('\/bin\/sh', \['-c', SCRIPT, 'swoopdive-update', String\(pid\), app, made\.fresh, made\.old, dir, opener, String\(wait\)\]/);
  assert.strictEqual(require('../tiny/pack/lib').ID, OWN); assert.deepStrictEqual([appOf('/Applications/SwoopDive.app/Contents/MacOS/SwoopDive'), appOf('/usr/local/bin/node'), appOf('/a/B.app/Contents/Resources/x')], ['/Applications/SwoopDive.app', '', '']);
});

test('swap: a name with quotes, blanks and a $( ) does nothing but be a name', mac, async () => {
  const x = await world(); const odd = path.join(x.dir, `a'b "c" $(touch ${path.basename(x.dir)}-evil) \`id\``); fs.renameSync(x.apps, odd); const o = { exec: path.join(odd, 'SwoopDive.app', 'Contents', 'MacOS', 'SwoopDive'), pid: 999999 }; const made = await x.make(o).prepare(x.dmg, FILE); await x.make(o).go(made); assert.ok(await until(() => fs.readdirSync(odd).length === 1 && says(path.join(odd, 'SwoopDive.app')) === '2.0.0')); assert.ok(!fs.existsSync(path.join('/', `${path.basename(x.dir)}-evil`))); x.apps = odd; over(x);
});

test('swap at the start: only leftovers with its own names are cleared away, whatever the record says', notWindows, () => {
  const dir = folder(); const apps = path.join(dir, 'Applications'); const data = path.join(dir, 'data'); fs.mkdirSync(path.join(apps, 'SwoopDive.app/Contents/MacOS'), { recursive: true }); fs.mkdirSync(data); const mine = path.join(apps, '.SwoopDive-2.0.0-0a1b2c3d.new'); fs.mkdirSync(mine); const others = [path.join(apps, 'Other.app'), path.join(dir, '.SwoopDive-2.0.0-0a1b2c3d.old'), path.join(apps, '.SwoopDive-notes.old')]; for (const f of others) fs.mkdirSync(f);
  const make = () => createSwap({ dir: data, version: '1.0.0', platform: 'darwin', exec: path.join(apps, 'SwoopDive.app/Contents/MacOS/SwoopDive'), quit() {}, downloads: () => dir }); for (const f of ['SwoopDive-2.0.0-mac-arm64.dmg', 'SwoopDive-2.0.0-mac-arm64.dmg.part', 'state.json', 'notes.dmg']) fs.writeFileSync(path.join(data, f), '');
  for (const old of [...others, path.join(apps, 'SwoopDive.app'), `${mine}/../Other.app`, '/', 7]) { fs.writeFileSync(path.join(data, 'swap.json'), JSON.stringify({ step: 'swap', from: '1.0.0', to: '2.0.0', fresh: mine, old })); const came = make().settle((f) => f()); assert.match(came.text, /installation was not finished/); } for (const f of [...others, path.join(apps, 'SwoopDive.app')]) assert.ok(fs.existsSync(f), f); assert.ok(!fs.existsSync(mine));
  assert.deepStrictEqual(fs.readdirSync(data).sort(), ['notes.dmg', 'state.json']); fs.writeFileSync(path.join(data, 'swap.json'), '{ no json'); assert.strictEqual(make().settle((f) => f()), null); fs.rmSync(dir, { recursive: true });
});

/** A program that is started, only noted. */
const fake = (list, fails) => (cmd, args, o) => { const p = new EventEmitter(); p.unref = () => {}; list.push({ cmd, args, o }); setImmediate(() => (fails ? p.emit('error', new Error('refused')) : p.emit('spawn'))); return p; };

test('swap on Windows: the checked installer is started, and only when it runs does SwoopDive end', async () => {
  const dir = folder(); const exe = path.join(dir, 'SwoopDive-2.0.0-win-x64.exe'); fs.writeFileSync(exe, 'installer'); const began = []; let quits = 0; const o = { dir, version: '1.0.0', platform: 'win32', exec: 'C:\\x\\SwoopDive.exe', quit: () => { quits++; }, downloads: () => dir }; const s = createSwap({ ...o, launch: fake(began) }); const made = await s.prepare(exe, { version: '2.0.0', name: path.basename(exe), sha256: hash(exe) }); assert.ok(made.keep);
  await s.go(made); assert.deepStrictEqual([began[0].cmd, began[0].args, began[0].o.detached, began[0].o.shell, quits], [exe, ['--updated'], true, undefined, 1]); fs.writeFileSync(exe, 'another one'); await assert.rejects(s.go(made), /changed since it was checked/); assert.deepStrictEqual([began.length, quits], [1, 1]); fs.writeFileSync(exe, 'installer'); await assert.rejects(createSwap({ ...o, launch: fake(began, true) }).go(made), /refused/); assert.strictEqual(quits, 1); assert.ok(!fs.existsSync(path.join(dir, 'swap.json'))); s.drop(made); assert.ok(!fs.existsSync(exe)); fs.rmSync(dir, { recursive: true });
});

test('swap on Linux: an AppImage is replaced in one step and started again; a .deb is shown with its line, and no password is asked for', notWindows, async () => {
  const dir = folder(); const image = path.join(dir, 'Swoop Dive.AppImage'); fs.writeFileSync(image, 'old', { mode: 0o755 }); const file = path.join(dir, 'data', 'SwoopDive-2.0.0-linux-x86_64.AppImage'); fs.mkdirSync(path.dirname(file)); fs.writeFileSync(file, 'new'); const again = []; let quits = 0; const began = []; const o = { dir: path.join(dir, 'data'), version: '1.0.0', platform: 'linux', exec: '/tmp/.mount/swoopdive', args: ['--hidden'], quit: () => { quits++; }, relaunch: (r) => again.push(r), downloads: () => path.join(dir, 'Downloads'), launch: fake(began) };
  const s = createSwap({ ...o, image }); const x = { version: '2.0.0', name: path.basename(file), sha256: hash(file) }; const made = await s.prepare(file, x); assert.strictEqual(fs.readFileSync(image, 'utf8'), 'old'); await s.go(made); assert.deepStrictEqual([fs.readFileSync(image, 'utf8'), fs.statSync(image).mode & 0o111, again, quits, began.length], ['new', 0o111, [{ execPath: image, args: ['--hidden'] }], 1, 0]); assert.deepStrictEqual(fs.readdirSync(dir).sort(), ['Swoop Dive.AppImage', 'data']);
  await assert.rejects(s.prepare(file, { ...x, sha256: 'other' }), /could not be copied/); assert.deepStrictEqual(fs.readdirSync(dir).sort(), ['Swoop Dive.AppImage', 'data']);
  const deb = path.join(dir, 'data', 'SwoopDive-2.0.0-linux-amd64.deb'); fs.writeFileSync(deb, 'deb'); const h = (await createSwap({ ...o, image: '' }).prepare(deb, { version: '2.0.0', name: path.basename(deb), sha256: hash(deb) })).hand; assert.strictEqual(h.line, `sudo apt install '${path.join(dir, 'Downloads', path.basename(deb))}'`); assert.deepStrictEqual([began.length, quits], [0, 1]); fs.rmSync(dir, { recursive: true });
});
