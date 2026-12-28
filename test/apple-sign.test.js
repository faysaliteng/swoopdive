'use strict';
/**
 * Apple's signature (scripts/mac-sign.js, scripts/mac-sign-notarize.sh), without Apple and without a certificate: small made-up apps, signed ad hoc. Where the real way is walked to its end,
 * `security`, `xcrun` and `spctl` are stand-ins, and `codesign` is the real one behind a stand-in that says a certificate where there is none. The Keychain is not touched, and nothing is sent.
 */
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const os = require('os'); const path = require('path'); const crypto = require('crypto'); const { spawnSync, execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..'); const signer = require('../scripts/mac-sign'); const config = require('../scripts/mac-sign.config'); const { createSwap } = require('../app/lib/swap'); const { version: VERSION } = require('../app/package.json');
const cc = process.platform === 'darwin' && spawnSync('/usr/bin/xcrun', ['--find', 'clang'], { stdio: 'ignore' }).status === 0; const mac = { skip: cc ? false : 'a Mac with its command line tools only' };
const SHA = 'A'.repeat(40); const NAME = 'Developer ID Application: A Made-up Name (TEAM123456)'; const made = []; test.after(() => { for (const d of made) fs.rmSync(d, { recursive: true, force: true }); });
const folder = () => { const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'swoopdive sign '))); made.push(d); return d; };

let parts = null; // one program and one library, made once
function program() { if (parts) return parts; const d = folder(); fs.writeFileSync(path.join(d, 'l.c'), 'int f(void){return 7;}\n'); fs.writeFileSync(path.join(d, 'm.c'), '#include <stdio.h>\nint main(void){puts("runs");return 0;}\n'); const make = (args) => execFileSync('/usr/bin/xcrun', ['clang', ...args], { cwd: d, stdio: 'ignore' }); make(['-o', 'm', 'm.c']); make(['-dynamiclib', '-o', 'l.dylib', 'l.c']); parts = { m: path.join(d, 'm'), l: path.join(d, 'l.dylib') }; return parts; }
const plist = (o) => `<?xml version="1.0" encoding="UTF-8"?>\n<plist version="1.0"><dict>${Object.entries(o).map(([k, v]) => `<key>${k}</key><string>${v}</string>`).join('')}</dict></plist>\n`;
/** An app built like the real one: a helper app, a framework, a program and a library among the resources. Nothing in it is signed by us. */
function app(at, version = VERSION, id = 'com.akronlogic.swoopdive') {
  const { m, l } = program(); const put = (from, ...to) => { const f = path.join(at, ...to); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.copyFileSync(from, f); }; const info = (dir, name, more) => { fs.mkdirSync(path.join(at, dir), { recursive: true }); fs.writeFileSync(path.join(at, dir, 'Info.plist'), plist({ CFBundleIdentifier: id + more, CFBundleExecutable: name, CFBundlePackageType: 'APPL', CFBundleShortVersionString: version })); };
  put(m, 'Contents/MacOS/SwoopDive'); info('Contents', 'SwoopDive', ''); put(m, 'Contents/Frameworks/SwoopDive Helper.app/Contents/MacOS/SwoopDive Helper'); info('Contents/Frameworks/SwoopDive Helper.app/Contents', 'SwoopDive Helper', '.helper');
  put(l, 'Contents/Frameworks/Some.framework/Versions/A/Some'); info('Contents/Frameworks/Some.framework/Versions/A/Resources', 'Some', '.some'); for (const [to, from] of [['A', 'Versions/Current'], ['Versions/Current/Some', 'Some'], ['Versions/Current/Resources', 'Resources']]) fs.symlinkSync(to, path.join(at, 'Contents/Frameworks/Some.framework', from));
  put(m, 'Contents/Resources/app/core/helper'); put(l, 'Contents/Resources/app/node_modules/x/x.node'); fs.writeFileSync(path.join(at, 'Contents/Resources/app/core/index.js'), `// ${version}\n`); return at;
}
const HELPER = 'Contents/Resources/app/core/helper'; const quiet = { log() {} };
/** All of a folder in one number: names, contents, rights, links. Two that are equal have the same signatures, down to the last byte. */
function all(dir) { const h = crypto.createHash('sha256'); const go = (rel) => { for (const n of fs.readdirSync(path.join(dir, rel)).sort()) { const p = path.join(rel, n); const f = path.join(dir, p); const s = fs.lstatSync(f); h.update(`${p}\0${s.mode}\0`); if (s.isSymbolicLink()) h.update(fs.readlinkSync(f)); else if (s.isDirectory()) go(p); else h.update(fs.readFileSync(f)); } }; go(''); return h.digest('hex'); }
const faults = (a, o = {}) => signer.check(a, { adhoc: true, ...o }).bad.map((x) => `${x.file}: ${x.why}`);

test('the entitlements: only what the app needs, each with its reason, nothing for a program that needs nothing, and never the one for debugging', { skip: process.platform !== 'darwin' && 'plutil is a Mac’s' }, () => {
  const p = (rel, type = 2) => Object.keys(signer.rights({ rel, type })).map((k) => k.replace('com.apple.security.', '')).sort(); assert.deepStrictEqual(p(''), ['cs.allow-jit', 'device.audio-input']); for (const k of ['', ' (Renderer)', ' (GPU)', ' (Plugin)']) assert.deepStrictEqual(p(`Contents/Frameworks/SwoopDive Helper${k}.app`), ['cs.allow-jit']);
  assert.deepStrictEqual([p('Contents/Resources/app/core/build/computer-helper/akron-computer-helper'), p('Contents/Frameworks/Electron Framework.framework/Versions/A/Helpers/chrome_crashpad_handler'), p('', 6)], [[], [], []]); assert.ok(signer.rights({ rel: '', type: 2 }, { adhoc: true })['com.apple.security.cs.disable-library-validation'], 'only the rehearsal, which has no team');
  for (const [, f] of config.entitlements) { const t = fs.readFileSync(path.join(ROOT, f), 'utf8'); assert.doesNotMatch(t, /get-task-allow|[^\x00-\x7f]/); assert.strictEqual((t.match(/<key>/g) || []).length, (t.match(/-->\s*<key>/g) || []).length, `${f}: a reason above each`); } // eslint-disable-line no-control-regex
});

test('signing goes from the inside out, and the check finds nothing afterwards', mac, () => {
  const a = app(path.join(folder(), 'SwoopDive.app')); const order = signer.parts(a).map((p) => p.rel); assert.strictEqual(order.at(-1), '', 'the app comes last'); assert.ok(order.indexOf(HELPER) < order.length - 1); assert.strictEqual(order.length, 5); assert.ok(faults(a).length > 5);
  signer.sign(a, '-', { ...quiet }); assert.deepStrictEqual(faults(a), []); assert.strictEqual(execFileSync(path.join(a, 'Contents/MacOS/SwoopDive')).toString(), 'runs\n'); assert.match(spawnSync('/usr/bin/codesign', ['-dv', path.join(a, HELPER)], { encoding: 'utf8' }).stderr, /Identifier=com\.akronlogic\.swoopdive\.helper[\s\S]*flags=0x10002\(adhoc,runtime\)/);
  const real = signer.check(a).bad.map((x) => x.why); assert.ok(real.includes('signed ad hoc, not with a certificate') && real.includes('no secure time stamp'), 'the rehearsal never passes for the real thing');
});

test('the check names every file that Apple would refuse, and why', mac, () => {
  const dir = folder(); const good = app(path.join(dir, 'good', 'SwoopDive.app')); signer.sign(good, '-', quiet); const cs = (...x) => execFileSync('/usr/bin/codesign', x, { stdio: 'ignore' }); let n = 0;
  const bad = (harm, want) => { const a = path.join(dir, String(++n), 'SwoopDive.app'); fs.mkdirSync(path.dirname(a)); execFileSync('/usr/bin/ditto', [good, a]); harm(a, (f) => path.join(a, f)); const f = faults(a); assert.ok(f.some((x) => want.test(x)), `${want} in\n${f.join('\n')}`); };
  bad((a, at) => cs('--force', '--sign', '-', at(HELPER)), /core\/helper: no hardened runtime/); bad((a, at) => cs('--remove-signature', at(HELPER)), /core\/helper: .*not signed/); bad((a, at) => fs.appendFileSync(at('Contents/Resources/app/core/index.js'), 'x'), /SwoopDive\.app: .*sealed resource/);
  bad((a, at) => { const e = path.join(dir, 'debug.plist'); fs.writeFileSync(e, '<?xml version="1.0" encoding="UTF-8"?>\n<plist version="1.0"><dict><key>com.apple.security.get-task-allow</key><true/><key>com.apple.security.cs.allow-dyld-environment-variables</key><true/></dict></plist>'); cs('--force', '--sign', '-', '--options', 'runtime', '--entitlements', e, at(HELPER)); }, /core\/helper: asks for com\.apple\.security\.get-task-allow/);
  bad((a, at) => { cs('--force', '--sign', '-', '--options', 'runtime', a); }, /SwoopDive\.app: lacks entitlements of its rule: .*allow-jit/); bad((a, at) => execFileSync('/usr/bin/ditto', ['-c', '-k', program().m, at('Contents/Resources/x.jar')]), /x\.jar > m: a program file inside an archive/);
  bad((a, at) => execFileSync('/usr/bin/tar', ['-czf', at('Contents/Resources/x.tgz'), '-C', path.dirname(program().l), 'l.dylib']), /x\.tgz > l\.dylib: a program file inside an archive/); bad((a, at) => fs.symlinkSync('/usr/bin/true', at('Contents/Resources/link')), /link: a link that leads out of the app/);
  bad((a, at) => fs.renameSync(at('Contents/Frameworks/SwoopDive Helper.app'), at('Contents/Frameworks/Other Helper.app')), /helper\.plist: no program in the app fits its rule/);
  const old = path.join(dir, 'old'); execFileSync('/usr/bin/xcrun', ['vtool', '-set-version-min', 'macos', '10.7', '10.8', '-replace', '-output', old, program().m], { stdio: 'ignore' }); assert.strictEqual(signer.macho(old).sdk, 0x000a0800); bad((a, at) => { fs.copyFileSync(old, at(HELPER)); signer.sign(a, '-', quiet); }, /core\/helper: built with an SDK older than macOS 10\.9 \(10\.8\)/);
});

/** Stand-ins at the front of PATH; what they are called with is written down. */
function standins(dir, { keys = `  1) ${SHA} "${NAME}"\n     1 valid identities found`, status = 'Accepted', log = '{"status":"Accepted","issues":[{"severity":"warning","path":"SwoopDive.zip/x","message":"a small thing"}]}' } = {}) {
  const bin = path.join(dir, 'bin'); fs.mkdirSync(bin); const calls = path.join(dir, 'calls'); fs.writeFileSync(calls, ''); const tool = (name, body) => fs.writeFileSync(path.join(bin, name), `#!/bin/bash\nprintf '%s\\n' "${name} $*" >> '${calls}'\n${body}\n`, { mode: 0o755 }); for (const [f, t] of [['keys', keys], ['log', log]]) fs.writeFileSync(path.join(dir, f), t);
  tool('security', `cat '${dir}/keys'`); tool('spctl', 'for last; do :; done; if [ -e "$last/Contents/CodeResources" ] || [ -e "$last.ticket" ]; then echo "$last: accepted" >&2; echo "source=Notarized Developer ID" >&2; else echo "$last: rejected" >&2; exit 3; fi');
  tool('xcrun', `for last; do :; done; case "$1 $2" in "notarytool history") ;; "notarytool submit") echo '{"id":"0-1","status":"${status}"}' ;; "notarytool log") cat '${dir}/log' > "$last" ;; "stapler staple") if [ -d "$last" ]; then echo ticket > "$last/Contents/CodeResources"; else echo ticket > "$last.ticket"; fi ;; "stapler validate") [ -e "$last/Contents/CodeResources" ] || [ -e "$last.ticket" ] ;; *) exit 9 ;; esac`);
  // The real codesign, ad hoc. Asked for what it sees, it says that the made-up certificate did it. A library of this small app is loaded by nothing, so no program needs an exception.
  tool('codesign', `a=(); for x; do case "$x" in ${SHA}) x=- ;; --timestamp) x=--timestamp=none ;; esac; a+=("$x"); done; if [ "$1" = -dvvv ]; then /usr/bin/codesign "\${a[@]}" 2> >(sed -e 's/^Signature=adhoc$/Authority=${NAME}\\nTimestamp=26 Dec 2026/' -e 's/^TeamIdentifier=not set$/TeamIdentifier=TEAM123456/' >&2); r=$?; sleep 0.05; exit $r; fi; exec /usr/bin/codesign "\${a[@]}"`);
  return { calls: () => fs.readFileSync(calls, 'utf8').trim().split('\n'), run: (args, env = {}) => { const e = { ...process.env, PATH: `${bin}:${path.dirname(process.execPath)}:/usr/bin:/bin:/usr/sbin:/sbin`, ...env }; delete e.NOTARY_PROFILE; delete e.MAC_SIGN_TEAM; return spawnSync('/bin/bash', [path.join(ROOT, 'scripts/mac-sign-notarize.sh'), ...args], { encoding: 'utf8', timeout: 200000, env: { ...e, ...env } }); } };
}

test('without a certificate it ends with one clear sentence, before anything is signed or sent', mac, () => {
  const dir = folder(); const a = app(path.join(dir, 'SwoopDive.app')); const was = all(a);
  for (const [keys, want] of [['     0 valid identities found', /^There is no "Developer ID Application" certificate with its private key in the Keychain, so nothing was signed\.\n$/], [`  1) ${SHA} "Apple Development: A Made-up Name (TEAM123456)"\n  2) ${SHA} "Akron Code Local Signing"`, /^There is no "Developer ID Application" certificate/], [`  1) ${SHA} "${NAME}"\n  2) ${'B'.repeat(40)} "Developer ID Application: Another (TEAM999999)"`, /certificates of several teams.*set MAC_SIGN_TEAM to one of TEAM123456, TEAM999999/]]) {
    const w = path.join(dir, crypto.randomBytes(3).toString('hex')); fs.mkdirSync(w); const s = standins(w, { keys }); const r = s.run([a]); assert.strictEqual(r.status, 1); assert.match(r.stderr, want); assert.strictEqual(r.stdout, ''); assert.ok(s.calls().every((c) => c.startsWith('security find-identity')), s.calls().join('\n'));
  }
  assert.strictEqual(all(a), was); assert.ok(!fs.existsSync(path.join(dir, 'apple')));
});

test('the whole way with stand-ins for Apple: signed, looked at, stapled, packed, looked at again; no secret in any call', mac, () => {
  const dir = folder(); const a = app(path.join(dir, 'SwoopDive.app')); const was = all(a); const s = standins(dir); const r = s.run([a, '--out', path.join(dir, 'done')]); assert.strictEqual(r.status, 0, r.stdout + r.stderr); const calls = s.calls();
  assert.strictEqual(all(a), was, 'what it was given stays as it was'); const arch = process.arch === 'arm64' ? 'arm64' : 'x64'; const name = `SwoopDive-${VERSION}-mac-${arch}`; assert.deepStrictEqual(fs.readdirSync(path.join(dir, 'done')).filter((f) => !/^notary-/.test(f)).sort(), [`${name}.dmg`]);
  assert.match(r.stdout, /Certificate: Developer ID Application: A Made-up Name/); assert.match(r.stdout, /warning: SwoopDive\.zip\/x: a small thing/, 'a warning is told although all went well');
  const step = (re, from = 0) => { const i = calls.findIndex((c, n) => n >= from && re.test(c)); assert.ok(i >= 0, `${re} after ${from} in\n${calls.join('\n')}`); return i; }; const first = step(/^xcrun notarytool submit .*SwoopDive\.zip --keychain-profile apple-notary --wait/); const app1 = step(/^xcrun stapler staple .*SwoopDive\.app$/, first); const dmg = step(/^codesign --force --sign A{40} --timestamp .*\.dmg$/, app1); const second = step(/^xcrun notarytool submit .*\.dmg --keychain-profile apple-notary --wait/, dmg); step(/^xcrun stapler staple .*\.dmg$/, second);
  for (const c of calls.filter((x) => /^codesign --force/.test(x))) assert.match(c, /--sign A{40} --timestamp /, 'the time stamp of Apple'); for (const c of calls.filter((x) => /^codesign --force/.test(x) && !/\.dmg$/.test(x))) assert.match(c, /--options runtime/); assert.doesNotMatch(calls.join('\n') + fs.readFileSync(path.join(ROOT, 'scripts/mac-sign-notarize.sh'), 'utf8').replace(/^#.*$/gm, ''), /--password|--apple-id|--key |\.p8\b|\.p12\b/);
});

test('when Apple says no, its reasons are told and nothing is handed out', mac, () => {
  const dir = folder(); const a = app(path.join(dir, 'SwoopDive.app')); const s = standins(dir, { status: 'Invalid', log: '{"status":"Invalid","issues":[{"severity":"error","path":"SwoopDive.zip/SwoopDive.app/Contents/x","message":"The signature does not include a secure timestamp.","architecture":"arm64"}]}' }); const r = s.run([a]);
  assert.strictEqual(r.status, 1); assert.match(r.stdout, /SwoopDive\.zip: Invalid \(submission 0-1\)\n {2}error: SwoopDive\.zip\/SwoopDive\.app\/Contents\/x \(arm64\): The signature does not include a secure timestamp\./); assert.match(r.stderr, /Apple did not accept SwoopDive\.zip/); assert.ok(!s.calls().some((c) => /stapler/.test(c))); assert.deepStrictEqual(fs.readdirSync(path.join(dir, 'apple')), ['notary-SwoopDive.zip.json']);
});

test('the updater puts in an app with Apple’s kind of signature over one without, and the next one over that, and changes no byte of them', mac, async () => {
  const dir = folder(); const id = 'com.swoopdive.signtest'; const apps = path.join(dir, 'Applications'); fs.mkdirSync(apps); const here = app(path.join(apps, 'SwoopDive.app'), '1.0.0', id); execFileSync('/usr/bin/codesign', ['--force', '--deep', '--sign', '-', here], { stdio: 'ignore' }); // as SwoopDive was up to now
  const open = path.join(dir, 'open.sh'); fs.writeFileSync(open, `#!/bin/sh\n/usr/bin/plutil -extract CFBundleShortVersionString raw -o - "$2/Contents/Info.plist" > '${dir}/data/started'\n`, { mode: 0o755 }); let from = '1.0.0';
  for (const to of ['2.0.0', '3.0.0']) {
    const box = path.join(dir, to); fs.mkdirSync(box); const fresh = app(path.join(box, 'SwoopDive.app'), to, id); signer.sign(fresh, '-', quiet); fs.writeFileSync(path.join(fresh, 'Contents/CodeResources'), `the place of Apple's ticket ${to}`); const want = all(fresh); const cd = (a) => /CDHash=(\w+)/.exec(spawnSync('/usr/bin/codesign', ['-dvvv', a], { encoding: 'utf8' }).stderr)[1]; const mark = cd(fresh);
    const dmg = path.join(dir, `${to}.dmg`); execFileSync('/usr/bin/hdiutil', ['create', '-srcfolder', box, '-volname', 'SwoopDive', '-format', 'UDZO', dmg], { stdio: 'ignore' });
    const swap = createSwap({ dir: path.join(dir, 'data'), version: from, id, platform: 'darwin', exec: path.join(here, 'Contents/MacOS/SwoopDive'), quit() {}, downloads: () => path.join(dir, 'Downloads'), opener: open, wait: 5, system: '27.2.1', pid: 999999 });
    const ready = await swap.prepare(dmg, { version: to, name: path.basename(dmg), sha256: 'x' }); assert.ok(ready.fresh, JSON.stringify(ready)); await swap.go(ready); for (let i = 0; i < 200 && (fs.existsSync(ready.old) || fs.existsSync(ready.fresh) || fs.readdirSync(apps).length !== 1); i++) await new Promise((r) => setTimeout(r, 50));
    assert.deepStrictEqual([fs.readdirSync(apps), all(here), cd(here), faults(here)], [['SwoopDive.app'], want, mark, []], `${from} to ${to}`); from = to;
  }
});
