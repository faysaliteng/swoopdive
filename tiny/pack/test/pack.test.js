'use strict';
/**
 * The packing, without building anything: that what goes out has the names, the numbers and the places which the versions before it look for, that nothing is missing in it, and that it stays small.
 *   node --test tiny/pack/test/pack.test.js
 * The Mac's image has its own test (mac-from-electron.test.js), and whole installations are walked through by live.js on GitHub's machines.
 */
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const os = require('os'); const path = require('path'); const { spawnSync } = require('child_process');
const lib = require('../lib'); const { PARTS, lay, complete } = require('../parts'); const windows = require('../windows'); const store = require('../store'); const linux = require('../linux'); const mac = require('../mac'); const sizes = require('../sizes'); const { options, pack } = require('../pack'); const licences = require('../licenses'); const old = require('../../../app/lib/updates');
const { ROOT, ID, walk } = lib; const V = '9.0.0'; const made = []; test.after(() => { for (const d of made) fs.rmSync(d, { recursive: true, force: true }); }); const folder = () => { const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'swoopdive pack '))); made.push(d); return d; };
const text = (...p) => fs.readFileSync(path.join(ROOT, ...p), 'utf8').replace(/\r\n/g, '\n'); const said = (f, words) => assert.throws(f, (e) => e.said === true && words.test(e.message), `${words}`);
/** The first bytes of a program, as far as anybody looks at them. */
function program(at, kind) { const b = Buffer.alloc(9000); const [sys, arch] = kind.split('-'); const arm = arch === 'arm64'; if (sys === 'win') { b.write('MZ'); b.writeUInt32LE(128, 60); b.write('PE\0\0', 128, 'latin1'); b.writeUInt16LE(arm ? 0xaa64 : 0x8664, 132); } else if (sys === 'linux') { b.writeUInt32BE(0x7f454c46, 0); b.writeUInt16LE(arm ? 183 : 62, 18); } else { b.writeUInt32LE(0xfeedfacf, 0); b.writeUInt32LE(arm ? 0x0100000c : 0x01000007, 4); } fs.mkdirSync(path.dirname(at), { recursive: true }); fs.writeFileSync(at, b); return at; }

test('every package has the name that the versions which are out ask GitHub for', () => {
  const src = ['mac', 'windows', 'linux'].map((f) => text('tiny', 'pack', `${f}.js`)).join('\n'); for (const s of ['`${NAME}-${version}-mac-${arch}.dmg`', '`${NAME}-${x.version}-win-${x.arch}.exe`', '`${NAME}-${x.version}-linux-${DEB[x.arch]}.deb`', '`${NAME}-${x.version}-linux-${IMAGE[x.arch]}.AppImage`']) assert.ok(src.includes(s), s);
  const asks = ['SwoopDive-9.0.0-win-arm64.exe']; for (const platform of ['darwin', 'win32', 'linux']) for (const arch of ['arm64', 'x64']) for (const image of [false, true]) asks.push(old.fileFor({ platform, arch, version: V, image })); const limits = JSON.parse(text('tiny', 'pack', 'limits.json'));
  for (const n of asks) { assert.match(n, /^SwoopDive-9\.0\.0-/); const plain = n.replace(`-${V}-`, '-'); assert.ok(limits[plain], `${plain} is not among the packages with a limit`); assert.ok(sizes.BEFORE[plain], plain); } assert.match(text('tiny', 'crates', 'update', 'src', 'release.rs'), /win-arm64|win-\{/, 'only a version without Electron asks for that one');
  assert.strictEqual(old.fileFor({ platform: 'win32', arch: 'arm64', version: V }), old.fileFor({ platform: 'win32', arch: 'x64', version: V }), 'on Windows for ARM 0.12.4 takes the installer for Intel, so that one has to work there');
});

test('the version stands in one place, and the others have to agree', () => {
  const d = folder(); const put = (f, t) => { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), t); }; put('app/package.json', '{"version":"1.2.3"}'); assert.strictEqual(lib.version(d), '1.2.3'); put('tiny/tauri.conf.json', '{"version":"1.2.3"}'); put('tiny/Cargo.toml', '[package]\nversion = "1.2.3"\n'); assert.strictEqual(lib.version(d), '1.2.3');
  put('tiny/Cargo.toml', '[package]\nversion = "1.2.2"\n'); said(() => lib.version(d), /tiny\/Cargo\.toml is version 1\.2\.2/); put('app/package.json', '{"version":"1.2.3-beta"}'); said(() => lib.version(d), /is no version/); assert.match(lib.version(), /^\d+\.\d+\.\d+$/);
});

test('one command writes the number of the version into every file that says it', () => {
  const v = require('../../../scripts/version'); assert.deepStrictEqual(v.wrong(), []); const d = folder(); for (const [f] of v.FILES) { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.copyFileSync(path.join(ROOT, f), path.join(d, f)); }
  v.write('97.98.99', d); assert.deepStrictEqual(v.wrong(d), []); assert.strictEqual(lib.version(d), '97.98.99'); for (const [f] of v.FILES) { const [a, b] = [ROOT, d].map((r) => fs.readFileSync(path.join(r, f), 'utf8').split('\n')); const other = b.filter((l, i) => l !== a[i]); assert.strictEqual(a.length, b.length); assert.ok(other.length && other.every((l) => l.includes('97.98.99')), f); if (f.endsWith('.json')) JSON.parse(b.join('\n')); }
  said(() => v.write('97.98.98', d), /lower/); said(() => v.write('1.2', d), /no version/); fs.writeFileSync(path.join(d, 'tiny/Cargo.toml'), '[package]\n'); said(() => v.read(d), /tiny\/Cargo\.toml: the number/);
});

test('what kind of program a file is', () => {
  const d = folder(); for (const k of ['win-x64', 'win-arm64', 'linux-x64', 'linux-arm64', 'mac-x64', 'mac-arm64']) assert.strictEqual(lib.kindOf(program(path.join(d, k), k)), k); fs.writeFileSync(path.join(d, 't'), 'x'.repeat(100)); assert.strictEqual(lib.kindOf(path.join(d, 't')), ''); fs.writeFileSync(path.join(d, 'e'), ''); assert.strictEqual(lib.kindOf(path.join(d, 'e')), '');
  const other = lib.kindOf(process.execPath); assert.ok(other.startsWith({ darwin: 'mac-', win32: 'win-', linux: 'linux-' }[process.platform]), other); fs.writeFileSync(path.join(d, 'p'), Buffer.concat([Buffer.alloc(50), Buffer.from(path.join(os.homedir(), 'x'))])); assert.ok(lib.traces(path.join(d, 'p'))[0].startsWith(`${os.homedir()}: "`));
});

test('nothing goes out with a part missing, for another processor, or with a path of the computer that built it', () => {
  const d = folder(); const root = path.join(d, 'repo'); const parts = [{ part: 'engine', from: 'e.js', to: 'app/engine.js', make: 'node make.js' }, { part: 'helper', on: 'linux', from: 'h/{arch}/x', to: 'h/x', program: true }, { part: 'licences', from: 'l.txt', to: 'l.txt', may: true }]; const to = path.join(d, 'to'); const go = (o = {}) => lay({ to, platform: 'linux', arch: 'x64', version: V, root, parts, ...o });
  said(go, /e\.js is not there\. Make it with: node make\.js/); fs.mkdirSync(root); fs.writeFileSync(path.join(root, 'e.js'), 'x'); said(go, /h\/x64\/x is not there/); program(path.join(root, 'h/x64/x'), 'linux-arm64'); said(go, /is linux-arm64, and linux-x64 is needed/); program(path.join(root, 'h/x64/x'), 'linux-x64'); assert.deepStrictEqual(go().map((f) => f.file), ['app/engine.js', 'h/x', 'app/app/package.json']);
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(to, 'app/app/package.json'), 'utf8')).version, V); fs.writeFileSync(path.join(root, 'e.js'), `// ${os.homedir()}/a`); said(go, /a path of this computer/); assert.strictEqual(go({ trial: true, parts: [{ part: 'x', from: 'nothing', to: 'n' }] }).length, 1, 'a package for the tests may lack it');
  said(() => complete({ beside: [] }), /--beside is needed for: swoopdive-speech/); said(() => complete({ beside: ['/x/other'], trial: true }), /other is no part of SwoopDive/); complete({ beside: ['/x/swoopdive-speech.exe'] }); const p = program(path.join(d, 'p'), 'linux-arm64'); said(() => linux.imageTree({ program: p, arch: 'x64', version: V, out: d }), /is linux-arm64, and linux-x64 is needed/); said(() => windows.tree({ program: p, arch: 'x64', version: V, out: d }), /win-x64 is needed/);
  said(() => pack('linux', { arch: 'x64', program: p, version: '1.0.0' }), /only for --trial/); said(() => options(['--what']), /unknown: --what/); said(() => options(['--arch']), /needs a value/); assert.deepStrictEqual(options(['--arch', 'x64', '--trial']), { beside: [], arch: 'x64', trial: true });
});

test('a build for tests, which seals no keys, never lies in a package that goes out, and no other build is taken for one', () => {
  const d = folder(); const real = program(path.join(d, 'real'), 'mac-arm64'); const tests = program(path.join(d, 'tests'), 'mac-arm64'); fs.appendFileSync(tests, 'swoopdive: a build for tests, not to ship'); const beside = [program(path.join(d, 'swoopdive-speech'), 'mac-arm64')]; const o = { arch: 'arm64', beside, out: path.join(d, 'out') };
  for (const what of ['mac', 'windows', 'store', 'linux']) for (const trial of [false, true]) said(() => pack(what, { ...o, trial, program: tests }), /is a build for tests: it seals no keys/); said(() => pack('mac', { ...o, program: real, apart: true }), /no build for tests: it would work with the data of the user/); said(() => pack('linux', { ...o, program: tests, apart: true }), /for the Mac/); assert.strictEqual(fs.existsSync(o.out), false);
  assert.strictEqual(options(['--apart']).apart, true); assert.ok(text('tiny', 'src', 'stage.rs').includes('*b"swoopdive: a build for tests, not to ship"'), 'the words by which it is known stand in the program');
});

test('the parts are in the repository', () => {
  for (const p of PARTS.filter((x) => !x.may && !x.make)) assert.ok(fs.existsSync(path.join(ROOT, p.from)), p.from); assert.deepStrictEqual([...new Set(PARTS.map((p) => p.part))].sort(), ['engine', 'guides', 'helper', 'licences', 'pictures', 'windows']);
});

test('Windows: the installer finds, replaces and removes what the one with Electron has laid', () => {
  const t = text('tiny', 'pack', 'windows', 'installer.nsi'); const def = (k) => (new RegExp(`^!define ${k} "([^"]+)"`, 'm').exec(t) || [])[1]; assert.strictEqual(def('APP_ID'), ID); assert.strictEqual(def('PROGRAM'), 'SwoopDive.exe'); assert.strictEqual(def('GUID'), guid(ID)); assert.match(t, /RequestExecutionLevel user/); assert.doesNotMatch(t, /WriteReg\w+ HKLM|RequestExecutionLevel (?:admin|highest)/);
  assert.match(t, /WriteRegStr HKCU "\$\{RUN\}" "\$\{APP_ID\}" '"\$INSTDIR\\\$\{PROGRAM\}" --hidden'/, 'the start at login keeps its name and its words'); assert.match(t, /"InstallLocation" "\$INSTDIR"/); assert.ok(t.indexOf('webview "$PLUGINSDIR"') < t.indexOf("'close "), 'without WebView2 nothing is changed');
  // An .ico with every size in it
  const f = path.join(folder(), 'i.ico'); windows.ico(windows.ICONS, f); const b = fs.readFileSync(f); assert.deepStrictEqual([b.readUInt16LE(0), b.readUInt16LE(2), b.readUInt16LE(4)], [0, 1, 7]); for (let i = 0; i < 7; i++) { const at = b.readUInt32LE(6 + 16 * i + 12); assert.strictEqual(b.toString('latin1', at + 1, at + 4), 'PNG'); assert.strictEqual(b.readUInt32BE(at + 16) % 256, b[6 + 16 * i]); }
});
/** How electron-builder makes the number out of the id of the app: a UUID of version 5. */
function guid(id) { const h = require('crypto').createHash('sha1').update(Buffer.from('50e065bc313411e69bab38c9862bdaf3', 'hex')).update(id).digest(); h[6] = (h[6] & 15) | 80; h[8] = (h[8] & 63) | 128; const x = h.toString('hex'); return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20, 32)}`; }

test('Windows: the installer never takes the error of an earlier line for one of the line before', () => {
  const lines = text('tiny', 'pack', 'windows', 'installer.nsi').split('\n').map((l) => l.replace(/\s;.*$/, '').trim()); const sets = /^(?:ReadRegStr|ReadRegDWORD|ExecWait|ExecShell|Exec|File|Delete|RMDir|Rename|CreateShortCut|WriteReg\w+|WriteUninstaller|DeleteReg\w+|CopyFiles|\$\{GetOptions\})\b|^\$\{GetOptions\}/; let asked = 0;
for (const l of lines) for (const m of l.matchAll(/\$PLUGINSDIR\\([\w-]+\.exe)/g)) assert.ok(!/setup|install|update|patch/i.test(m[1]), `${m[1]}: Windows on ARM asks for an administrator because of this name`);
  lines.forEach((l, i) => { if (!/^\$\{(?:If|IfNot|AndIf|OrIf)\} \$\{Errors\}/.test(l)) return; asked++; let j = i - 1; while (j >= 0 && lines[j] !== 'ClearErrors') { assert.ok(!/^(?:Section|Function|!macro|SectionEnd|FunctionEnd|!macroend)\b/.test(lines[j]), `line ${i + 1} of installer.nsi asks for an error without ClearErrors before it`); j--; } assert.ok(lines.slice(j, i).some((x) => sets.test(x)), `line ${i + 1}: nothing there can fail`); }); assert.ok(asked >= 4, String(asked));
});

test('the Store: the next version of the same package, and "I am not a robot" is the user’s part', () => {
  assert.deepStrictEqual(['0.12.4', '0.13.0', '1.0.0'].map(store.number), ['1.12.4.0', '1.13.0.0', '2.0.0.0']); const env = { SWOOPDIVE_STORE_IDENTITY: '1.Swoop', SWOOPDIVE_STORE_PUBLISHER: 'CN=1-2', SWOOPDIVE_STORE_PUBLISHER_NAME: 'A & "B"' }; const m = store.manifest({ version: '0.13.0', arch: 'arm64', env });
  assert.match(m, /<Identity Name="1\.Swoop" ProcessorArchitecture="arm64" Publisher="CN=1-2" Version="1\.13\.0\.0" \/>/); assert.match(m, /<PublisherDisplayName>A &amp; &quot;B&quot;<\/PublisherDisplayName>/); assert.doesNotMatch(m, /@[A-Z]+@/); assert.match(m, /Application Id="SwoopDive" Executable="app\\SwoopDive\.exe" EntryPoint="Windows\.FullTrustApplication"/); said(() => store.identity({ SWOOPDIVE_STORE_IDENTITY: 'x' }), /not complete/); said(() => store.identity({ ...env, SWOOPDIVE_STORE_PUBLISHER: 'x' }), /begins with CN=/); assert.match(store.identity({})[0], /Test$/);
  for (const f of m.match(/assets\\[\w]+\.png/g)) assert.ok(fs.readdirSync(path.join(ROOT, 'app', 'icons', 'appx')).some((n) => n.startsWith(f.slice(7, -4))), f); const cap = (s) => [...s.matchAll(/<(?:rescap:|Device)?Capability Name="([^"]+)"/g)].map((x) => x[1]); assert.deepStrictEqual(cap(m), ['runFullTrust', 'microphone']);
  const f = path.join(folder(), 'engine.js'); const put = (t) => { fs.writeFileSync(f, t); store.usersPart(f); return fs.readFileSync(f, 'utf8'); }; assert.strictEqual(put('a=process.argv.includes("--allow-captcha")&&b'), 'a=false&&b'); said(() => put('a'), /not found exactly once/); said(() => put("process.argv.includes('--allow-captcha')||process.argv.includes('--allow-captcha')"), /not found exactly once/);
  const real = path.join(ROOT, 'tiny', 'dist', 'engine.js'); if (fs.existsSync(real)) { put(fs.readFileSync(real, 'utf8')); assert.doesNotMatch(fs.readFileSync(f, 'utf8'), /includes\(["']--allow-captcha/); }
});

const trial = (arch) => { const d = folder(); return { program: program(path.join(d, 'p'), `linux-${arch}`), arch, version: V, out: path.join(d, 'out'), trial: true }; };
test('Linux: the .deb is the next version of the same package, in the same places', { skip: process.platform === 'win32' && 'the rights of files are needed' }, () => {
  for (const [arch, deb] of [['x64', 'amd64'], ['arm64', 'arm64']]) {
    const { root, files } = linux.debTree(trial(arch)); const c = Object.fromEntries(fs.readFileSync(path.join(root, 'DEBIAN/control'), 'utf8').trim().split('\n').map((l) => [l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 2)])); assert.deepStrictEqual([c.Package, c.Version, c.Architecture], ['swoopdive-app', V, deb]); assert.match(c.Depends, /libwebkit2gtk-4\.1-0/); assert.ok(Number(c['Installed-Size']) > 100);
    const all = walk(root).filter((f) => !f.startsWith('DEBIAN/')); assert.deepStrictEqual(files.map((f) => f.file).sort(), all.sort(), 'every file is counted to a part'); for (const f of ['opt/SwoopDive/swoopdive', 'usr/share/applications/swoopdive.desktop', 'usr/share/icons/hicolor/256x256/apps/swoopdive.png', 'usr/share/doc/swoopdive-app/copyright', 'opt/SwoopDive/resources/app/app/ui/index.html']) assert.ok(all.includes(f), f);
    assert.strictEqual(fs.statSync(path.join(root, 'opt/SwoopDive/swoopdive')).mode & 0o777, 0o755); assert.match(fs.readFileSync(path.join(root, 'usr/share/applications/swoopdive.desktop'), 'utf8'), /^Exec=\/opt\/SwoopDive\/swoopdive$/m); assert.match(text('tiny', 'pack', 'linux', 'postinst'), /ln -sfn \/opt\/SwoopDive\/swoopdive \/usr\/bin\/swoopdive/); for (const f of ['postinst', 'postrm']) assert.strictEqual(spawnSync('/bin/sh', ['-n', path.join(root, 'DEBIAN', f)]).status, 0);
  }
});
test('Linux: the AppImage starts the app, or says which line installs what it lacks', { skip: process.platform === 'win32' && 'a shell is needed' }, () => {
  const x = trial('x64'); const { root } = linux.imageTree(x); for (const f of ['AppRun', 'swoopdive.desktop', 'swoopdive.png', '.DirIcon', 'usr/lib/swoopdive/swoopdive']) assert.ok(fs.existsSync(path.join(root, f)), f); assert.match(fs.readFileSync(path.join(root, 'swoopdive.desktop'), 'utf8'), /^X-AppImage-Version=9\.0\.0$/m);
  const exe = path.join(root, 'usr/lib/swoopdive/swoopdive'); const go = (...a) => spawnSync('/bin/sh', [path.join(root, 'AppRun'), ...a], { encoding: 'utf8', input: '', env: { PATH: '/usr/bin:/bin' } }); const PART = 'libswoopdive-made-up.so.1'; let put;
  if (process.platform === 'linux') { // a real program, and a library that is there or not: the system's own loader answers for a script before anybody reads it
    const cc = (code, ...a) => { const r = spawnSync('cc', ['-x', 'c', '-', ...a], { encoding: 'utf8', input: code }); assert.strictEqual(r.status, 0, `cc is needed: ${r.error || r.stderr}`); }; const d = folder(); const lib = path.join(d, PART); const build = () => cc('int part(void) { return 0; }', '-shared', '-fPIC', `-Wl,-soname,${PART}`, '-o', lib); build();
    fs.rmSync(exe, { force: true }); cc('#include <stdio.h>\nint part(void);\nint main(int n, char **a) { printf("runs"); for (int i = 1; i < n; i++) printf(" %s", a[i]); printf("\\n"); return part(); }', '-x', 'none', lib, `-Wl,-rpath,${d}`, '-o', exe); put = (lacks) => { if (lacks) fs.rmSync(lib); else build(); };
  } else put = (lacks) => { fs.writeFileSync(exe, `#!/bin/sh\nif [ -n "$LD_TRACE_LOADED_OBJECTS" ]; then printf '\\tlibc.so.6 => /lib/libc.so.6 (0x1)\\n${lacks ? `\\t${PART} => not found\\n` : ''}'; exit 0; fi\necho "runs $*"\n`); fs.chmodSync(exe, 0o755); };
  put(false); assert.strictEqual(go('--hidden', 'a b').stdout, 'runs --hidden a b\n'); put(true); const r = go('--mcp'); assert.strictEqual(r.status, 127); assert.strictEqual(r.stdout, ''); assert.match(r.stderr, /needs[^]*WebKitGTK 4\.1[^]*Missing: libswoopdive-made-up\.so\.1/); fs.writeFileSync(path.join(x.out, 'r'), 'other'); said(() => linux.image({ ...x, runtime: path.join(x.out, 'r') }, { root }), /its checksum is another one/); said(() => linux.image(x, { root }), /--runtime is needed/);
});

test('the licences of other people’s parts: each text once, and everybody’s own line above it', () => {
  const mit = fs.readFileSync(path.join(ROOT, 'LICENSE.md'), 'utf8').replace(/^#.*\n/, ''); const p = (name, more) => ({ name, version: '1.0.0', license: 'MIT', authors: ['Ann <ann@example.org>'], text: '', ...more }); const g = licences.groups([p('a', { text: `MIT License\n\nCopyright (c) 2020 A\n\n${mit.slice(mit.indexOf('Permission is'))}` }), p('b'), p('c', { license: 'MPL-2.0' }), p('d', { license: 'Apache-2.0', at: 'inner', text: 'Apache\n\nCopyright [yyyy] [name]' })]);
  assert.deepStrictEqual(g.map((x) => x.who.map((w) => [w.name, ...w.rights].join('|'))), [['a 1.0.0|Copyright (c) 2020 A', 'b 1.0.0|Ann'], ['c 1.0.0|Ann'], ['d 1.0.0 (inner)']]); assert.match(g[0].text, /^The MIT License\n\nPermission is hereby granted/); assert.match(g[1].text, /Its licence is MPL-2\.0/); assert.match(g[2].text, /Copyright \[yyyy\]/); assert.doesNotMatch(licences.page(g), /@/); assert.ok(PARTS.some((x) => x.from === 'tiny/licenses-rust.txt' && !x.may));
});

test('Mac: the oldest macOS of a program is read in both forms that the linker has for it', () => {
  assert.strictEqual(mac.oldest('x:\nLoad command 8\n      cmd LC_BUILD_VERSION\n  cmdsize 32\n platform MACOS\n    minos 12.0\n      sdk 27.2\n   ntools 1\n     tool LD\n  version 27106.1\n'), '12.0'); assert.strictEqual(mac.oldest('x:\nLoad command 8\n      cmd LC_VERSION_MIN_MACOSX\n  cmdsize 16\n  version 10.13\n      sdk 27.2\n'), '10.13'); assert.strictEqual(mac.oldest('x:\n'), '');
  assert.strictEqual(JSON.parse(text('tiny/tauri.conf.json')).bundle.macOS.minimumSystemVersion, mac.OLDEST, 'Tauri tells it to the linker, whatever build.sh says');
});
test('a path of the computer that built it is found in a program, with what stands around it', () => {
  const f = path.join(folder(), 'p'); fs.writeFileSync(f, Buffer.concat([Buffer.alloc(9), Buffer.from('/home/somebody/.cargo/registry/src/x/part.c'), Buffer.alloc(3)])); const { traces } = require('../lib'); assert.deepStrictEqual(traces(f, ['/home/somebody']), ['/home/somebody: "/home/somebody/.cargo/registry/src/x/part.c"']); assert.deepStrictEqual(traces(f, ['/home/nobody']), []);
});

test('it stays small: what grows is named, and what is new needs a limit', () => {
  const p = { name: 'x.dmg', bytes: 5e6, installed: 9e6, parts: { engine: 2e6 } }; const l = { 'x.dmg': { bytes: 5.1e6, installed: 9.1e6, parts: { engine: 2.1e6 } } }; assert.deepStrictEqual(sizes.over([p], l), []); assert.match(sizes.over([{ ...p, bytes: 6e6 }], l).join(), /^x\.dmg, to download: 6\.00 MB, and 5\.10 MB is the limit$/); assert.match(sizes.over([{ ...p, parts: { engine: 3e6, chromium: 1e8 } }], l).join('\n'), /engine: 3\.00 MB[^]*chromium has no limit yet/); assert.match(sizes.over([{ ...p, name: 'y' }], l).join(), /y has no limits yet/);
  const f = path.join(folder(), 'l.json'); sizes.write([p], f); assert.deepStrictEqual(sizes.over([p], JSON.parse(fs.readFileSync(f, 'utf8'))), []); assert.match(sizes.table([p]), /5\.00 MB to download/); for (const [n, x] of Object.entries(JSON.parse(text('tiny', 'pack', 'limits.json')))) { assert.ok(x.bytes < 20e6 && x.installed < 40e6, `${n}: the limits are for a small app`); assert.ok(Object.keys(x.parts).length > 4, n); }
});

test('one summary for everything: a missing file and a job that is not green are said, and the package for the Store is the one of store.yml', () => {
  const T = require('../together.js'); const came = folder(); const out = folder(); const put = (d, n, x) => { fs.mkdirSync(path.join(came, d), { recursive: true }); fs.writeFileSync(path.join(came, d, n), x); }; const V = '1.2.3'; for (const n of T.FILES(V)) put('tiny-any', n, n); for (const n of T.STORE(V)) { put('tiny-windows-x64', n, 'made-up names'); put('store-package-x64', n, 'real names'); }
  const at = { status: 'completed', started_at: '2026-12-26T14:00:00Z', completed_at: '2026-12-26T14:01:30Z' }; const good = { ...at, name: 'mac / app', conclusion: 'success', failed: [] }; const bad = { ...at, name: 'windows / hands (windows-2025, x64)', conclusion: 'failure', failed: ['Put in'] }; fs.mkdirSync(path.join(out, 'logs'));
  fs.writeFileSync(path.join(out, 'logs', T.file(bad.name)), '2026-12-26T14:39:30.1234567Z first: window 900, letters 950 ms\n2026-12-26T14:39:31.1234567Z something else\n2026-12-26T14:39:32.1234567Z FAIL simple commands (3 ms): x\n'); assert.strictEqual(T.file(bad.name), 'windows-hands-windows-2025-x64.txt');
  let r = T.together(came, out, [good, { name: 'all', status: 'in_progress' }], V); assert.deepStrictEqual(r.wrong, []); assert.match(r.text, /Every job is green/); assert.strictEqual(fs.readFileSync(path.join(out, 'store', T.STORE(V)[0]), 'utf8'), 'real names'); assert.strictEqual(fs.readFileSync(path.join(out, 'SHA256SUMS.txt'), 'utf8').trim().split('\n').length, 8);
  fs.unlinkSync(path.join(came, 'tiny-any', T.FILES(V)[3])); r = T.together(came, out, [good, bad], V); assert.deepStrictEqual(r.wrong, [`missing: ${T.FILES(V)[3]}`, 'windows / hands (windows-2025, x64): failure (Put in)']); assert.match(r.text, /first: window 900/); assert.match(r.text, /FAIL simple commands/); assert.ok(!/something else/.test(r.text)); assert.ok(!/2026-12-26T14:39/.test(r.text)); assert.ok(fs.existsSync(path.join(out, 'summary.md')));
});
