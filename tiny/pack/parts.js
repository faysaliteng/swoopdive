'use strict';
/**
 * What is in SwoopDive besides its program: where it comes from in the repository, and where it lies below `resources` (on a Mac `Contents/Resources`). `resources/app` has the
 * layout of the repository, as tiny/src/main.rs expects it. The JavaScript of the app and the engine is all in engine.js, so of those folders only what is no JavaScript goes along.
 * The helpers for the screen, the mouse and the keyboard are the same files as ever, built by scripts/build-helper.sh and scripts/build-helper-linux.sh.
 */
const fs = require('fs'); const path = require('path'); const { ROOT, copy, walk, said, kindOf, traces } = require('./lib');

const PARTS = [
  { part: 'engine', from: 'tiny/dist/engine.js', to: 'app/engine.js', make: 'node tiny/build.js' },
  { part: 'windows', from: 'app/ui', to: 'app/app/ui' }, { part: 'windows', from: 'app/call', to: 'app/app/call' },
  { part: 'guides', from: 'guides', to: 'app/guides' },
  { part: 'pictures', from: 'assets/logo.png', to: 'app/assets/logo.png' }, { part: 'pictures', from: 'src/icon-model.bin', to: 'app/src/icon-model.bin' }, { part: 'licences', from: 'src/icon-model.NOTICES.md', to: 'app/src/icon-model.NOTICES.md' },
  { part: 'licences', from: 'app/licenses', to: 'app/app/licenses' }, { part: 'licences', from: 'LICENSE.md', to: 'app/LICENSE.md' }, { part: 'licences', from: 'TRADEMARKS.md', to: 'app/TRADEMARKS.md' },
  { part: 'licences', from: 'tiny/js/vendor/LICENSES.txt', to: 'app/licenses-js.txt' }, { part: 'licences', from: 'tiny/licenses-rust.txt', to: 'app/licenses-rust.txt', make: 'node tiny/pack/licenses.js <target triple>' },
  { part: 'helper', on: 'darwin', from: 'build/computer-helper/akron-computer-helper', to: 'app/build/computer-helper/akron-computer-helper', program: true, make: 'npm run build:helper' },
  { part: 'voice', on: 'darwin', from: 'build/voice-mac/SwoopDive Voice.driver', to: 'app/build/voice-mac/SwoopDive Voice.driver', make: 'npm run build:helper' },
  { part: 'helper', on: 'win32', from: 'native/computer-helper-win', to: 'app/native/computer-helper-win' },
  { part: 'helper', on: 'linux', from: 'build/computer-helper-linux/{arch}/akron-linux-helper', to: 'computer-helper-linux/akron-linux-helper', program: true, make: 'npm run build:helper:linux' },
];

/** The programs that lie beside the main one and are needed for a release, by their name without .exe. swoopdive-speech hears and speaks (tiny/crates/speech). */
const BESIDE = ['swoopdive-speech'];
function complete({ beside = [], trial = false }) { const there = beside.map((f) => path.basename(f).replace(/\.exe$/, '')); const lacks = BESIDE.filter((n) => !there.includes(n)); if (lacks.length && !trial) throw said(`--beside is needed for: ${lacks.join(', ')}`); const odd = there.filter((n) => !BESIDE.includes(n)); if (odd.length) throw said(`${odd.join(', ')} is no part of SwoopDive (tiny/pack/parts.js)`); }

/** Lays everything into the folder `to`. `trial`: a package with the made-up program of the tests; then a part that has not been built is left out. */
function lay({ to, platform, arch, version, root = ROOT, trial = false, parts = PARTS }) {
  const out = [];
  for (const p of parts.filter((x) => !x.on || x.on === platform)) {
    const from = p.from.replace('{arch}', arch); const at = path.join(root, from); if (!fs.existsSync(at)) { if (p.may || trial) continue; throw said(`${from} is not there.${p.make ? ` Make it with: ${p.make}` : ''}`); }
    if (p.program) { const want = { darwin: ['mac-x64+arm64'], linux: [`linux-${arch}`] }[platform]; const is = kindOf(at); if (want && !want.includes(is) && !trial) throw said(`${from} is ${is || 'no program'}, and ${want.join(' or ')} is needed.`); }
    if (p.part === 'engine' && !trial && traces(at).length) throw said(`${from}: a path of this computer stands in it (${traces(at)[0]}).`);
    copy(at, path.join(to, p.to), { program: p.program }); const files = fs.statSync(at).isDirectory() ? walk(path.join(to, p.to)).map((f) => `${p.to}/${f}`) : [p.to]; for (const f of files) out.push({ part: p.part, file: f });
  }
  const own = 'app/app/package.json'; fs.mkdirSync(path.join(to, 'app/app'), { recursive: true }); fs.writeFileSync(path.join(to, own), `${JSON.stringify({ name: 'swoopdive-app', productName: 'SwoopDive', version, license: 'MIT' })}\n`); out.push({ part: 'engine', file: own }); return out;
}
module.exports = { PARTS, BESIDE, lay, complete };
