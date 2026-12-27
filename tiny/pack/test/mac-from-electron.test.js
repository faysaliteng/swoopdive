'use strict';
/**
 * The most important update of all: SwoopDive with Electron (0.12.4) puts in the one without. For real on a Mac, with the updater of 0.12.4 as it is, the packages that tiny/pack makes, and a
 * made-up small app in them (tiny/crates/update/examples/stand-in.rs), in a folder of its own. No program of Electron is started: the updater is a few files of JavaScript, which Node runs.
 *   STAND_IN=<the built example> [OLD_LIB=<app/lib of 0.12.4, else it comes out of the tag>] node --test tiny/pack/test/mac-from-electron.test.js
 */
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const os = require('os'); const path = require('path'); const { spawn, spawnSync, execFileSync } = require('child_process');
const PROGRAM = process.env.STAND_IN || ''; const skip = process.platform !== 'darwin' ? 'a Mac only' : !fs.existsSync(PROGRAM) ? 'STAND_IN: the built example is needed' : false; 
const mac = require('../mac'); const { pack } = require('../pack'); const { sha256, run } = require('../lib'); const signer = require('../../../scripts/mac-sign'); const rules = require('../mac/sign.config').entitlements;
const OLD = '0.12.4'; const NEW = '0.13.0'; const TEST_ID = 'com.akronlogic.swoopdive.updatetest'; const arch = process.arch; const later = (ms) => new Promise((r) => setTimeout(r, ms)); const until = async (f, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (f()) return true; await later(100); } return false; };
const root = skip ? '' : fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'swoopdive from electron '))); test.after(() => { if (root) fs.rmSync(root, { recursive: true, force: true }); }); const LIB = skip ? '' : require('./as-was').lib(root);
let nth = 0; let image = null;
/** One Mac: a folder with the old app in it, a data folder, and what the old version would find on GitHub. */
function world({ id = '', put = null, seconds = 12, system = '' } = {}) {
  const dir = path.join(root, `mac ${++nth}`); const x = { dir, data: path.join(dir, 'data'), apps: path.join(dir, 'Applications'), packages: path.join(dir, 'packages'), log: path.join(dir, 'log.json') }; for (const d of [x.data, x.apps, x.packages]) fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(x.data, 'life'), String(seconds)); fs.writeFileSync(path.join(x.data, `life-${OLD}`), '3'); fs.mkdirSync(path.join(x.data, 'update'));
  const change = (app) => { if (!id) return; run('/usr/bin/plutil', ['-replace', 'CFBundleIdentifier', '-string', id, path.join(app, 'Contents/Info.plist')]); run('/usr/bin/plutil', ['-insert', 'LSUIElement', '-bool', 'YES', path.join(app, 'Contents/Info.plist')]); signer.sign(app, '-', { log: () => {}, rules, usage: null, alone: true }); };
  const o = { arch, program: PROGRAM, trial: true }; x.app = mac.make({ ...o, version: OLD, out: x.apps }).app; change(x.app);
  if (id) { const { app } = mac.make({ ...o, version: NEW, out: path.join(dir, 'new') }); change(app); mac.disk(app, x.packages); } else { image = image || pack('mac', { ...o, version: NEW, out: path.join(root, 'made') })[0].file; fs.copyFileSync(image, path.join(x.packages, path.basename(image))); }
  // what macOS does with `open`, or that itself, with the data folder of this test handed on
  x.opener = path.join(dir, 'open.sh'); fs.writeFileSync(x.opener, `#!/bin/sh\n[ "$1" = -n ] || exit 9\necho "$2" >> '${dir}/opened'\n${id ? `exec /usr/bin/open -n -g --env SWOOPDIVE_STAND_IN='${x.data}' "$2"` : `[ -x "$2/Contents/MacOS/SwoopDive" ] || exit 1\nSWOOPDIVE_STAND_IN='${x.data}' "$2/Contents/MacOS/SwoopDive" >/dev/null 2>&1 </dev/null &`}\n`, { mode: 0o755 });
  x.version = () => { try { return mac.plist(x.app, 'CFBundleShortVersionString'); } catch (_) { return ''; } }; x.words = () => { try { return fs.readFileSync(path.join(x.data, 'log.txt'), 'utf8').trim().split('\n'); } catch (_) { return []; } }; x.beside = () => fs.readdirSync(x.apps).filter((f) => f !== '.DS_Store').sort();
  x.update = () => new Promise((done) => { const p = spawn(process.execPath, [path.join(__dirname, 'old-code.js'), JSON.stringify({ lib: LIB, dir: path.join(x.data, 'update'), version: OLD, packages: x.packages, to: NEW, exec: path.join(x.app, 'Contents/MacOS/SwoopDive'), opener: x.opener, wait: 6, system: system || (os.release().startsWith('2') ? run('/usr/bin/sw_vers', ['-productVersion']).trim() : ''), log: x.log, ...(id ? { id } : {}) })], { stdio: 'inherit' }); p.once('exit', (code) => done({ code, log: JSON.parse(fs.readFileSync(x.log, 'utf8')) })); });
  if (put) put(x); return x;
}
const over = async (x) => { await until(() => !spawnSync('/usr/bin/pgrep', ['-f', x.apps.replace(/[.[\]()]/g, '\\$&')]).stdout.length, 20000); };
/** The new app is there, whole, and it says that it is the new version; nothing of the change is left. */
async function good(x, id) {
  const r = await x.update(); assert.strictEqual(r.code, 0, JSON.stringify(r.log)); const name = `SwoopDive-${NEW}-mac-${arch}.dmg`; assert.strictEqual(r.log.find((l) => l.file).file, name); assert.deepStrictEqual(r.log.filter((l) => l.phase).map((l) => l.phase), ['looks', 'looks', 'loads', 'checks', 'goes']);
  assert.ok(await until(() => x.words().some((l) => l.includes('came: This is the new version')), 20000), `${x.words().join('\n')}\n${fs.readdirSync(path.join(x.data, 'update'))}`); assert.strictEqual(x.version(), NEW); run('/usr/bin/codesign', ['--verify', '--deep', '--strict', x.app]); assert.strictEqual(mac.plist(x.app, 'CFBundleIdentifier'), id);
  assert.match(x.words()[0], new RegExp(`^${NEW.replace(/\./g, '\\.')} starts as App \\{ hidden: false \\} with \\[\\] from ${x.app.replace(/[.()]/g, '\\$&')}/Contents/MacOS/SwoopDive$`)); assert.ok(await until(() => !fs.readdirSync(path.join(x.data, 'update')).some((f) => f !== 'state.json') && x.beside().length === 1, 12000), `${fs.readdirSync(path.join(x.data, 'update'))} ${x.beside()}`); assert.deepStrictEqual(x.beside(), ['SwoopDive.app']);
}

test('0.12.4 puts in the version without Electron: found, downloaded, checked, changed, started, tidied up', { skip }, async () => { const x = world(); await good(x, 'com.akronlogic.swoopdive'); await over(x); });

test('the same with the real /usr/bin/open (and an id of its own, so that macOS mixes nothing up)', { skip: skip || (process.env.NO_OPEN && 'NO_OPEN') }, async () => {
  const x = world({ id: TEST_ID }); try { await good(x, TEST_ID); await over(x); } finally { spawnSync('/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister', ['-u', x.app]); }
});

test('on a macOS that is too old for the new version 0.12.4 says so and stays', { skip }, async () => {
  for (const system of ['12.7.6', '13.0', '13.2.1']) {
    const x = world({ system }); const r = await x.update(); const words = JSON.stringify(r.log); assert.match(words, /needs macOS 13\.3 or later/, `${system}: ${words}`); assert.ok(!r.log.some((l) => l === 'quits' || l.phase === 'goes'), `${system}: it does not even quit: ${words}`);
    assert.strictEqual(x.version(), OLD); run('/usr/bin/codesign', ['--verify', '--deep', '--strict', x.app]); assert.deepStrictEqual(x.beside(), ['SwoopDive.app']); assert.ok(!fs.existsSync(path.join(x.dir, 'opened')), 'nothing was opened'); assert.ok(!fs.readdirSync(path.join(x.data, 'update')).includes('swap.json'), 'no update is under way');
  }
});

// how long the new one lives is written down before anything begins: it may start faster than a test can look
for (const [word, seconds, why] of [['broken', 30, 'ends at once'], ['mute', 2, 'ends after a while without a word'], ['hangs', 30, 'hangs, and ends itself for that']]) {
  test(`0.12.4 comes back when the new version ${why}`, { skip }, async () => {
    const x = world({ seconds, put: (w) => fs.writeFileSync(path.join(w.data, word), '') }); const r = await x.update(); assert.strictEqual(r.code, 0, JSON.stringify(r.log)); assert.ok(await until(() => x.words().some((l) => l.startsWith(`${NEW} starts`)), 20000), 'the new one was started');
    assert.ok(await until(() => x.version() === OLD && fs.readFileSync(path.join(x.dir, 'opened'), 'utf8').trim().split('\n').length === 2, 30000), `${x.words().join('\n')} ${x.version()}`); assert.strictEqual(fs.readFileSync(path.join(x.data, 'update/result'), 'utf8').trim(), 'start'); assert.ok(await until(() => x.beside().length === 1, 5000)); run('/usr/bin/codesign', ['--verify', '--deep', '--strict', x.app]); await over(x);
  });
}

test('what 0.12.4 does not do: a new version that runs on without a word is left alone, so the new one has to notice it', { skip }, async () => {
  const x = world({ seconds: 14, put: (w) => fs.writeFileSync(path.join(w.data, 'mute'), '') }); const r = await x.update(); assert.strictEqual(r.code, 0, JSON.stringify(r.log)); assert.ok(await until(() => x.words().some((l) => l === `${NEW} ends`), 40000), x.words().join('\n')); await over(x); await later(1500);
  assert.strictEqual(x.version(), NEW); assert.strictEqual(fs.readFileSync(path.join(x.dir, 'opened'), 'utf8').trim().split('\n').length, 1); assert.ok(!fs.existsSync(path.join(x.data, 'update/result'))); assert.strictEqual(x.beside().length, 2, 'the old one still waits beside it');
});

test('the disk image: LZMA, the app and a link to Applications, and what the old updater asks for', { skip }, () => {
  const f = image || pack('mac', { arch, program: PROGRAM, trial: true, version: NEW, out: path.join(root, 'made') })[0].file; const i = run('/usr/bin/hdiutil', ['imageinfo', '-format', f]).trim(); assert.strictEqual(i, 'ULMO'); assert.deepStrictEqual(mac.faults(f, { version: NEW, arch }), []); assert.deepStrictEqual(mac.faults(f, { version: '0.13.1', arch }).length, 2); assert.match(sha256(f), /^[0-9a-f]{64}$/);
  const at = fs.mkdtempSync(path.join(root, 'look-')); execFileSync('/usr/bin/hdiutil', ['attach', f, '-readonly', '-nobrowse', '-noautoopen', '-mountpoint', at], { stdio: 'ignore' }); try { assert.deepStrictEqual(fs.readdirSync(at).filter((n) => !n.startsWith('.')).sort(), ['Applications', 'SwoopDive.app']); assert.strictEqual(fs.readlinkSync(path.join(at, 'Applications')), '/Applications'); const bad = signer.check(path.join(at, 'SwoopDive.app'), { adhoc: true, rules: rules.slice(0, 1), alone: true }).bad; assert.deepStrictEqual(bad, []);
    const may = execFileSync('/usr/bin/codesign', ['-d', '--entitlements', '-', '--xml', path.join(at, 'SwoopDive.app')], { stdio: ['ignore', 'pipe', 'ignore'] }).toString(); assert.deepStrictEqual(may.match(/<key>[^<]+/g).map((k) => k.slice(5)), ['com.apple.security.device.audio-input', 'com.apple.security.device.camera'], 'the program that may see and use the screen loads no libraries of strangers'); } finally { execFileSync('/usr/bin/hdiutil', ['detach', at], { stdio: 'ignore' }); }
});
