'use strict';
/** The .deb and the AppImage. The windows are drawn by the system's WebKitGTK 4.1 (Ubuntu 22.04, Debian 12, Fedora 36 and later), which is not in the packages: it alone would be some 80 MB. */
const fs = require('fs'); const path = require('path'); const { ROOT, NAME, said, run, copy, fresh, sha256, kindOf, traces, walk, sizeOf } = require('./lib'); const { lay } = require('./parts');
const DEB = { x64: 'amd64', arm64: 'arm64' }; const IMAGE = { x64: 'x86_64', arm64: 'arm64' }; const SIZES = [16, 24, 32, 48, 64, 128, 256, 512];
/** What an AppImage begins with: https://github.com/AppImage/type2-runtime/releases/tag/20251108, the same as in the AppImages with Electron. */
const RUNTIME = { tag: '20251108', x64: ['runtime-x86_64', '2fca8b443c92510f1483a883f60061ad09b46b978b2631c807cd873a47ec260d'], arm64: ['runtime-aarch64', '00cbdfcf917cc6c0ff6d3347d59e0ca1f7f45a6df1a428a0d6d8a78664d87444'] };
/** What the program asks for by name, or opens itself. The names with "t64" are those of Ubuntu 24.04 and Debian 13. */
const DEPENDS = ['libc6 (>= 2.35)', 'libwebkit2gtk-4.1-0', 'libgtk-3-0t64 | libgtk-3-0', 'libssl3t64 | libssl3', 'libayatana-appindicator3-1 | libappindicator3-1', 'libxtst6', 'xdg-utils', 'libatspi2.0-0t64 | libatspi2.0-0'];
/** The last one: without it the web view finds no microphone and plays no sound; libwebkit2gtk does not ask for it itself. */
const RECOMMENDS = ['at-spi2-core', 'zenity | kdialog', 'gnome-keyring | kwalletmanager', 'libnotify-bin', 'gstreamer1.0-pulseaudio | gstreamer1.0-pipewire'];
const template = (f, v) => fs.readFileSync(path.join(__dirname, 'linux', f), 'utf8').replace(/@([A-Z]+)@/g, (_, k) => v[k]); const write = (f, text, mode = 0o644) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); fs.chmodSync(f, mode); };

/** The app itself, the same in both: `dir` is /opt/SwoopDive, or usr/lib/swoopdive in the image. */
function app({ program, arch, version, beside = [], trial = false }, dir) {
  for (const p of [program, ...beside]) { const is = kindOf(p); if (is !== `linux-${arch}`) throw said(`${p} is ${is || 'no program'}, and linux-${arch} is needed.`); if (!trial && traces(p).length) throw said(`${p}: a path of this computer stands in it (${traces(p)[0]}). Build it with --remap-path-prefix.`); }
  copy(program, path.join(dir, 'swoopdive'), { program: true }); const files = [{ part: 'program', file: 'swoopdive' }]; for (const b of beside) { copy(b, path.join(dir, path.basename(b)), { program: true }); files.push({ part: 'speech', file: path.basename(b) }); }
  for (const f of lay({ to: path.join(dir, 'resources'), platform: 'linux', arch, version, trial })) files.push({ ...f, file: `resources/${f.file}` }); return files;
}
const icons = (root) => { for (const s of SIZES) copy(path.join(ROOT, 'app', 'icons', 'linux', `${s}x${s}.png`), path.join(root, 'usr/share/icons/hicolor', `${s}x${s}`, 'apps', 'swoopdive.png')); };

/** The tree of the .deb with its DEBIAN folder. Same package, same places as before, so apt takes it as the next version. */
function debTree(x) {
  const root = fresh(path.join(x.out, 'deb')); fs.chmodSync(root, 0o755); const files = app(x, path.join(root, 'opt/SwoopDive')).map((f) => ({ ...f, file: `opt/SwoopDive/${f.file}` })); icons(root); write(path.join(root, 'usr/share/applications/swoopdive.desktop'), template('swoopdive.desktop', { EXEC: '/opt/SwoopDive/swoopdive', ICON: 'swoopdive' })); copy(path.join(ROOT, 'LICENSE.md'), path.join(root, 'usr/share/doc/swoopdive-app/copyright'));
  const known = new Set(files.map((f) => f.file)); for (const f of walk(root)) if (!known.has(f)) files.push({ part: 'pictures', file: f }); const kb = Math.ceil(files.reduce((n, f) => n + sizeOf(path.join(root, f.file)), 0) / 1024);
  write(path.join(root, 'DEBIAN/control'), `${[['Package', 'swoopdive-app'], ['Version', x.version], ['Architecture', DEB[x.arch]], ['Maintainer', 'AkronLogic'], ['Installed-Size', kb], ['Depends', DEPENDS.join(', ')], ['Recommends', RECOMMENDS.join(', ')], ['Section', 'utils'], ['Priority', 'optional'], ['Homepage', 'https://github.com/faysaliteng/swoopdive'], ['Description', 'An AI uses your computer: it sees the screen, clicks and types']].map(([k, v]) => `${k}: ${v}`).join('\n')}\n`);
  for (const f of ['postinst', 'postrm']) copy(path.join(__dirname, 'linux', f), path.join(root, 'DEBIAN', f), { program: true }); return { root, files };
}
/** The tree of the AppImage. */
function imageTree(x) {
  const root = fresh(path.join(x.out, 'image')); fs.chmodSync(root, 0o755); const files = app(x, path.join(root, 'usr/lib/swoopdive')).map((f) => ({ ...f, file: `usr/lib/swoopdive/${f.file}` })); copy(path.join(__dirname, 'linux', 'AppRun'), path.join(root, 'AppRun'), { program: true }); write(path.join(root, 'swoopdive.desktop'), `${template('swoopdive.desktop', { EXEC: 'AppRun', ICON: 'swoopdive' })}X-AppImage-Version=${x.version}\n`);
  copy(path.join(ROOT, 'app', 'icons', 'linux', '256x256.png'), path.join(root, 'swoopdive.png')); fs.symlinkSync('swoopdive.png', path.join(root, '.DirIcon')); icons(root); const known = new Set(files.map((f) => f.file)); for (const f of walk(root)) if (!known.has(f)) files.push({ part: 'pictures', file: f }); return { root, files };
}
function deb(x, tree) { const to = path.join(x.out, `${NAME}-${x.version}-linux-${DEB[x.arch]}.deb`); run('dpkg-deb', ['--root-owner-group', '-Zxz', '-z9', '--build', tree.root, to]); return to; }
/** The image: the small program that opens it, and behind it the files, packed. `MKSQUASHFS`: another one than that of the system. */
function image(x, tree) {
  const [name, sum] = RUNTIME[x.arch]; if (!x.runtime) throw said(`--runtime is needed: ${name} from https://github.com/AppImage/type2-runtime/releases/tag/${RUNTIME.tag}`); if (sha256(x.runtime) !== sum) throw said(`${x.runtime} is not ${name} of ${RUNTIME.tag}: its checksum is another one.`);
  const to = path.join(x.out, `${NAME}-${x.version}-linux-${IMAGE[x.arch]}.AppImage`); const packed = path.join(x.out, 'files.squashfs'); run(process.env.MKSQUASHFS || 'mksquashfs', [tree.root, packed, '-comp', 'zstd', '-Xcompression-level', '22', '-b', '1M', '-root-owned', '-noappend', '-no-xattrs', '-no-progress', '-quiet']);
  fs.writeFileSync(to, Buffer.concat([fs.readFileSync(x.runtime), fs.readFileSync(packed)])); fs.chmodSync(to, 0o755); fs.rmSync(packed); return to;
}
/** Both, for pack.js: the .deb first, since it has everything that the AppImage has. */
function all(x) { const d = debTree(x); const i = imageTree(x); const files = d.files; const packages = []; if (!x.trial || process.platform === 'linux') packages.push(deb(x, d)); packages.push(image(x, i)); fs.rmSync(path.join(d.root, 'DEBIAN'), { recursive: true }); return { dir: d.root, files, packages }; }
module.exports = { all, debTree, imageTree, image, deb, RUNTIME, DEPENDS };
