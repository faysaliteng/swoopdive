'use strict';
/** The installer for Windows. NSIS makes it (also on a Mac, to look at), and it is the same kind of file as before. */
const fs = require('fs'); const path = require('path'); const { spawnSync } = require('child_process'); const { ROOT, NAME, said, run, copy, fresh, kindOf, traces, walk, sizeOf } = require('./lib'); const { lay } = require('./parts');

/** An .ico out of finished PNG files, which Windows reads since Vista. */
function ico(pngs, to) { const all = pngs.map((f) => fs.readFileSync(f)); const head = Buffer.alloc(6 + 16 * all.length); head.writeUInt16LE(1, 2); head.writeUInt16LE(all.length, 4); let at = head.length; all.forEach((b, i) => { const w = b.readUInt32BE(16); const h = b.readUInt32BE(20); const p = 6 + 16 * i; head[p] = w % 256; head[p + 1] = h % 256; head.writeUInt16LE(1, p + 4); head.writeUInt16LE(32, p + 6); head.writeUInt32LE(b.length, p + 8); head.writeUInt32LE(at, p + 12); at += b.length; }); fs.writeFileSync(to, Buffer.concat([head, ...all])); }
const ICONS = [16, 24, 32, 48, 64, 128, 256].map((s) => path.join(ROOT, 'app', 'icons', 'linux', `${s}x${s}.png`));

/** The folder with the app, as it lies on the computer of a user. */
function tree({ program, arch, version, out, beside = [], trial = false }) {
  for (const p of [program, ...beside]) { const is = kindOf(p); if (is !== `win-${arch}`) throw said(`${p} is ${is || 'no program'}, and win-${arch} is needed.`); if (!trial && traces(p).length) throw said(`${p}: a path of this computer stands in it (${traces(p)[0]}). Build it with --remap-path-prefix.`); }
  const dir = fresh(path.join(out, 'app')); copy(program, path.join(dir, `${NAME}.exe`)); const files = [{ part: 'program', file: `${NAME}.exe` }]; for (const b of beside) { copy(b, path.join(dir, path.basename(b))); files.push({ part: 'speech', file: path.basename(b) }); }
  for (const f of lay({ to: path.join(dir, 'resources'), platform: 'win32', arch, version, trial })) files.push({ ...f, file: `resources/${f.file}` }); return { dir, files };
}
/** makensis: from MAKENSIS, from the usual folder, or from the PATH. */
function nsis() { const all = [process.env.MAKENSIS, 'C:\\Program Files (x86)\\NSIS\\makensis.exe', 'C:\\Program Files\\NSIS\\makensis.exe'].filter(Boolean); const hit = all.find((f) => fs.existsSync(f)); if (hit) return hit; if (spawnSync('makensis', [process.platform === 'win32' ? '/VERSION' : '-VERSION']).status === 0) return 'makensis'; throw said('NSIS is needed (https://nsis.sourceforge.io): on Windows "choco install nsis".'); }

function all(x) {
  if (!x.setup || kindOf(x.setup) !== `win-${x.arch}`) throw said('--setup is needed: swoopdive-setup.exe out of tiny/crates/update, for the same processor'); const { dir, files } = tree(x); const icon = path.join(x.out, 'icon.ico'); ico(ICONS, icon);
  const to = path.join(x.out, `${NAME}-${x.version}-win-${x.arch}.exe`); const kb = Math.ceil(walk(dir).reduce((n, f) => n + sizeOf(path.join(dir, f)), 0) / 1024); const sign = process.platform === 'win32' ? '/' : '-';
  const text = run(nsis(), [`${sign}V2`, `${sign}WX`, `${sign}INPUTCHARSET`, 'UTF8', ...Object.entries({ VERSION: x.version, ARCH: x.arch, FROM: dir, SETUP: x.setup, ICON: icon, OUT: to, KB: kb }).map(([k, v]) => `${sign}D${k}=${v}`), path.join(__dirname, 'windows', 'installer.nsi')], { env: { ...process.env, LANG: 'en_US.UTF-8', LC_ALL: 'en_US.UTF-8' } }); if (!fs.existsSync(to)) throw said(`makensis made nothing: ${text}`); fs.rmSync(icon); return { dir, files, packages: [to] };
}
module.exports = { all, tree, ico, ICONS };
