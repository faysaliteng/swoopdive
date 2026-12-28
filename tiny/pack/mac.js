'use strict';
/** The Mac app and its disk image. No tool is needed but those of macOS. */
const fs = require('fs'); const os = require('os'); const path = require('path'); const { ROOT, ID, NAME, said, run, copy, fresh, kindOf, traces } = require('./lib'); const { lay } = require('./parts');
const OLDEST = '13.3'; // the engine's patterns look behind themselves, and WebKit can read that from Safari 16.4 on. On one of those 0.12.4 reads this number in the new app, says it, and stays as it is (tiny/pack/test/mac-from-electron.test.js)

const plist = (app, key) => run('/usr/bin/plutil', ['-extract', key, 'raw', '-o', '-', path.join(app, 'Contents', 'Info.plist')]).trim();
const xml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The oldest macOS that a program begins on. For macOS 10.13 and before (x64) the linker writes it in another form than for the later ones. */
const oldest = (said) => (/\bminos ([\d.]+)/.exec(said) || /LC_VERSION_MIN_MACOSX[^]*?\bversion ([\d.]+)/.exec(said) || [])[1] || ''; /** Is a program for `needs` content with OLDEST? */ const fits = (needs) => { const [a, b = 0] = needs.split('.').map(Number); const [x, y] = OLDEST.split('.').map(Number); return !!needs && (a < x || (a === x && b <= y)); }; const needs = (p) => oldest(run('/usr/bin/vtool', ['-show-build', p]));

/** icon.icns out of the one large picture. */
function icon(png, to) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'swoopdive-icon-')); const set = path.join(tmp, 'icon.iconset'); fs.mkdirSync(set);
  try { for (const s of [16, 32, 128, 256, 512]) for (const k of [1, 2]) run('/usr/bin/sips', ['-z', String(s * k), String(s * k), png, '--out', path.join(set, `icon_${s}x${s}${k === 2 ? '@2x' : ''}.png`)]); run('/usr/bin/iconutil', ['-c', 'icns', '-o', to, set]); } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

/** SwoopDive.app in the folder `out`, signed ad hoc with hardened runtime. `beside`: more programs that lie next to the main one. */
function make({ program, arch, version, out, beside = [], trial = false, apart = false }) {
  for (const p of [program, ...beside]) { const is = kindOf(p); if (is !== `mac-${arch}`) throw said(`${p} is ${is || 'no program'}, and mac-${arch} is needed.`); if (!trial && traces(p).length) throw said(`${p}: a path of this computer stands in it (${traces(p)[0]}). Build it with --remap-path-prefix.`); const min = needs(p); if (!fits(min)) throw said(`${p} needs macOS ${min || 'of no known version'}, not ${OLDEST}: build it with MACOSX_DEPLOYMENT_TARGET=${OLDEST}`); }
  const app = path.join(out, `${NAME}.app`); fresh(app); const c = path.join(app, 'Contents'); const res = path.join(c, 'Resources'); fs.mkdirSync(path.join(c, 'MacOS'), { recursive: true });
  const text = fs.readFileSync(path.join(__dirname, 'mac', 'Info.plist'), 'utf8').replace(/@VERSION@/g, () => xml(version)); fs.writeFileSync(path.join(c, 'Info.plist'), apart ? text.replace(`<string>${ID}</string>`, `<string>${ID}.trial</string>\n  <key>LSUIElement</key><true/>`) : text); // with an id of its own macOS keeps web data, permissions and settings apart from those of the real one fs.writeFileSync(path.join(c, 'PkgInfo'), 'APPL????');
  copy(program, path.join(c, 'MacOS', NAME), { program: true }); const files = [{ part: 'program', file: `Contents/MacOS/${NAME}` }]; for (const b of beside) { copy(b, path.join(c, 'MacOS', path.basename(b)), { program: true }); files.push({ part: 'speech', file: `Contents/MacOS/${path.basename(b)}` }); }
  for (const f of lay({ to: res, platform: 'darwin', arch, version, trial })) files.push({ ...f, file: `Contents/Resources/${f.file}` }); icon(path.join(ROOT, 'app', 'icons', 'icon.png'), path.join(res, 'icon.icns')); files.push({ part: 'pictures', file: 'Contents/Resources/icon.icns' });
  require('../../scripts/mac-sign').sign(app, '-', { log: () => {}, rules: require('./mac/sign.config').entitlements, root: ROOT, usage: null, alone: true }); return { app, files };
}

const called = (version, arch, apart) => (apart ? `${NAME}-trial-${version}-mac-${arch}.dmg` : `${NAME}-${version}-mac-${arch}.dmg`);
/** The disk image of a release: the app, a link to Applications, and nothing else, packed with LZMA, which macOS opens since 10.15. */
function disk(app, out) {
  const version = plist(app, 'CFBundleShortVersionString'); const arch = kindOf(path.join(app, 'Contents', 'MacOS', NAME)).replace('mac-', ''); if (!['arm64', 'x64'].includes(arch)) throw said('an app for one processor is expected');
  const to = path.join(out, called(version, arch, plist(app, 'CFBundleIdentifier') === `${ID}.trial`)); const tmp = fs.mkdtempSync(path.join(out, '.disk-')); const box = path.join(tmp, 'box'); fs.mkdirSync(box);
  try {
    run('/usr/bin/ditto', [app, path.join(box, `${NAME}.app`)]); fs.symlinkSync('/Applications', path.join(box, 'Applications')); fs.copyFileSync(path.join(__dirname, 'mac', 'DS_Store'), path.join(box, '.DS_Store'));
    // in two steps: made and packed in one, the same app came to 4.6 MB or to 5.7 MB, as it happened
    const plain = path.join(tmp, 'plain.dmg'); for (let k = 1; ; k++) { try { run('/usr/bin/hdiutil', ['create', '-srcfolder', box, '-volname', `${NAME} ${version}`, '-fs', 'HFS+', '-format', 'UDRO', '-ov', '-quiet', plain]); break; } catch (e) { if (k >= 4) throw e; run('/bin/sleep', [String(k * 2)]); } } /* on a busy Mac it is refused now and then, and goes a moment later */ run('/usr/bin/hdiutil', ['convert', plain, '-format', 'ULMO', '-ov', '-quiet', '-o', to]); run('/usr/bin/hdiutil', ['verify', '-quiet', to]);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); } return to;
}

/** What the updater of 0.12.4 and 0.12.5 asks of the image (app/lib/swap.js), looked at in the finished file. A list of what is wrong. */
function faults(dmg, { version, arch, apart = false }) {
  const bad = []; if (path.basename(dmg) !== called(version, arch, apart)) bad.push(`its name is ${path.basename(dmg)}`); const at = fs.mkdtempSync(path.join(os.tmpdir(), 'swoopdive-look-')); run('/usr/bin/hdiutil', ['attach', dmg, '-readonly', '-nobrowse', '-noautoopen', '-mountpoint', at]);
  try {
    const apps = fs.readdirSync(at).filter((f) => f.endsWith('.app')); if (apps.length !== 1 || !fs.lstatSync(path.join(at, apps[0])).isDirectory()) return [...bad, `there has to be exactly one app at its top: ${apps.join(', ') || 'none'}`]; const app = path.join(at, apps[0]);
    for (const [k, v] of [['CFBundleIdentifier', apart ? `${ID}.trial` : ID], ['CFBundleShortVersionString', version], ['CFBundleExecutable', NAME]]) if (plist(app, k) !== v) bad.push(`${k} is ${plist(app, k)}, not ${v}`);
    if (plist(app, 'LSMinimumSystemVersion') !== OLDEST) bad.push(`it needs macOS ${plist(app, 'LSMinimumSystemVersion')}`); if (kindOf(path.join(app, 'Contents', 'MacOS', NAME)) !== `mac-${arch}`) bad.push(`its program is not for ${arch}`);
    try { run('/usr/bin/codesign', ['--verify', '--deep', '--strict', app]); } catch (e) { bad.push(`its signature: ${e.message}`); }
  } finally { run('/usr/bin/hdiutil', ['detach', at]); fs.rmdirSync(at); } return bad;
}
module.exports = { make, disk, faults, icon, plist, oldest, OLDEST };
