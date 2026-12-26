'use strict';
// The build makes the app smaller (app/slim.js): the same is in it, and every language keeps its way to write a date.
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const os = require('os'); const path = require('path'); const zlib = require('zlib'); const { execFileSync } = require('child_process');
const { thin, zip, oneTongue } = require('../app/slim');
const temp = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'slim-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const put = (f, text) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };
const TONGUES = ['de', 'fr', 'bn', 'hi', 'ar', 'de_FEMININE', ...Array.from({ length: 40 }, (_, i) => `x${i}`)];

/** A built app with what thin() touches, and some of what it must leave alone. */
function built(dir, platform) {
  const mac = platform === 'darwin'; const where = mac ? path.join(dir, 'SwoopDive.app') : path.join(dir, 'unpacked'); const res = mac ? path.join(where, 'Contents', 'Resources') : path.join(where, 'resources'); const core = path.join(res, 'app', 'core');
  const words = mac ? path.join(where, 'Contents', 'Frameworks', 'Electron Framework.framework', 'Versions', 'A', 'Resources') : path.join(where, 'locales'); const file = (l) => (mac ? path.join(words, `${l}.lproj`, 'locale.pak') : path.join(words, `${l}.pak`));
  put(file(mac ? 'en' : 'en-US'), 'English'); for (const l of TONGUES) put(file(l), `words in ${l}`); if (mac) put(path.join(words, 'icudtl.dat'), 'dates'); put(path.join(mac ? res : where, 'LICENSES.chromium.html'), '<p>licences ü</p>'.repeat(5000));
  put(path.join(core, 'node_modules', 'pngjs', 'browser.js'), 'x'); put(path.join(core, 'node_modules', 'pngjs', 'lib', 'png.js'), 'x'); put(path.join(core, 'native', 'computer-helper-win', 'AkronWinHelper.cs'), 'x'); put(path.join(core, 'build', 'computer-helper', 'akron-computer-helper'), 'x'); return { where, res, core, file, words };
}
test('slim: every language keeps its file, by which Chromium knows how to write a date, and all of them are the English one', (t) => {
  for (const platform of ['darwin', 'win32', 'linux']) {
    if (platform !== 'win32' && process.platform === 'win32') continue; // Windows makes links only for an administrator
    const b = built(temp(t), platform); assert.deepStrictEqual(thin({ where: b.where, platform, arch: 'none' }), { tongues: TONGUES.length });
    for (const l of TONGUES) { assert.strictEqual(fs.readFileSync(b.file(l), 'utf8'), 'English'); assert.strictEqual(fs.lstatSync(b.file(l)).isSymbolicLink(), platform !== 'win32'); if (platform !== 'win32') assert.ok(!path.isAbsolute(fs.readlinkSync(b.file(l))), 'the app can be moved'); }
    const at = path.join(platform === 'darwin' ? b.res : b.where, 'LICENSES.chromium.'); assert.ok(!fs.existsSync(`${at}html`)); assert.ok(fs.statSync(`${at}zip`).size > 100);
    assert.ok(!fs.existsSync(path.join(b.core, 'node_modules', 'pngjs', 'browser.js'))); assert.ok(fs.existsSync(path.join(b.core, 'node_modules', 'pngjs', 'lib', 'png.js')));
    assert.strictEqual(fs.existsSync(path.join(b.core, 'native', 'computer-helper-win')), platform === 'win32'); assert.strictEqual(fs.existsSync(path.join(b.core, 'build', 'computer-helper')), platform === 'darwin');
  }
});
test('slim: when Electron keeps its languages elsewhere one day, the build says so', (t) => {
  const d = temp(t); assert.throws(() => oneTongue(d, false), /English is not in/); put(path.join(d, 'en-US.pak'), 'x'); put(path.join(d, 'de.pak'), 'x'); assert.throws(() => oneTongue(d, false), /Only 1 languages/);
});
test('slim: the licences come out of the .zip as they went in', (t) => {
  const text = Buffer.from('Licences: ä ö ü 汉字\n'.repeat(3000)); const z = zip('LICENSES.chromium.html', text); assert.deepStrictEqual(z, zip('LICENSES.chromium.html', text), 'the same bytes each time'); assert.ok(z.length < text.length / 10);
  const n = z.readUInt16LE(26); assert.strictEqual(z.toString('utf8', 30, 30 + n), 'LICENSES.chromium.html'); assert.deepStrictEqual(zlib.inflateRawSync(z.subarray(30 + n, 30 + n + z.readUInt32LE(18))), text);
  if (process.platform === 'win32') return; const d = temp(t); fs.writeFileSync(path.join(d, 'a.zip'), z); let has = true; try { execFileSync('unzip', ['-v'], { stdio: 'ignore' }); } catch (_) { has = false; } if (has) { execFileSync('unzip', ['-q', 'a.zip'], { cwd: d }); assert.deepStrictEqual(fs.readFileSync(path.join(d, 'LICENSES.chromium.html')), text); }
});
test('slim: the build uses it', () => {
  const b = require('../app/package.json').build; assert.strictEqual(b.artifactBuildCompleted, './slim.js'); assert.strictEqual(typeof require('../app/slim').artifactBuildCompleted, 'function'); assert.strictEqual(b.nsis.differentialPackage, false, 'packed as one: nothing here uses the updates in parts'); assert.ok(!b.electronLanguages && !b.mac.electronLanguages, 'without its files Chromium writes every date as in America');
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'app', 'voice-pack.js'), 'utf8'), /require\('\.\/slim'\)\.thin/);
});
