'use strict';
/**
 * A computer with SwoopDive 0.12.4, without a program of Electron: nobody starts one any more for a test (but for the last step, `--published` in live.js). The files have the names and places that the packages of that version gave
 * them, but they are made up; its program is our own small one (tiny/crates/update/examples/stand-in.rs). What is real is the updater of 0.12.4: its source, out of the tag of that version.
 * What the packages of 0.12.4 laid is written down here once more, by the templates of electron-builder 26 (MIT) that made them: nsis/include/installer.nsh, linux/after-install.tpl, after-remove.tpl.
 */
const fs = require('fs'); const path = require('path'); const { ROOT, run } = require('../lib'); const VERSION = '0.12.4'; const ID = 'com.akronlogic.swoopdive'; const GUID = '27462281-67bd-5daf-9228-d21950d06588';
const put = (f, text, mode = 0o644) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); fs.chmodSync(f, mode); }; const program = (from, f) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.copyFileSync(from, f); fs.chmodSync(f, 0o755); };
const FILES = ['chrome_100_percent.pak', 'icudtl.dat', 'LICENSE.electron.txt', 'locales/en-US.pak', 'resources.pak', 'snapshot_blob.bin', 'v8_context_snapshot.bin'];

/** The updater of 0.12.4: updates.js and swap.js with what they need, as they are in the tag. `OLD_LIB`: a folder that has them already. */
function lib(to) {
  if (process.env.OLD_LIB) return path.resolve(process.env.OLD_LIB); const git = (...a) => run('git', ['-C', ROOT, ...a]); const tag = `v${VERSION}`; try { git('rev-parse', '-q', '--verify', `refs/tags/${tag}`); } catch (_) { git('fetch', '-q', '--depth', '1', 'origin', `refs/tags/${tag}:refs/tags/${tag}`); }
  const dir = path.join(to, `lib of ${VERSION}`); for (const f of git('ls-tree', '--name-only', tag, 'app/lib/').split('\n').filter((n) => n.endsWith('.js'))) put(path.join(dir, path.basename(f)), git('show', `${tag}:${f}`)); return dir;
}
/** The files of the app, in all of its packages. The line in Claude's settings points into resources/app/core. */
function lay(dir, exe, from, more = []) {
  for (const f of [...FILES, ...more]) put(path.join(dir, f), `made up: ${f} of ${VERSION}\n`); program(from, path.join(dir, exe)); put(path.join(dir, 'resources/app/package.json'), JSON.stringify({ name: 'swoopdive-app', version: VERSION })); put(path.join(dir, 'resources/app/lib/updates.js'), '// made up\n'); put(path.join(dir, 'resources/app/core/bin/swoopdive.js'), '// made up\n');
}

/** Windows: the folder, the shortcuts and the registry. */
function onWindows(from) {
  const dir = path.join(process.env.LOCALAPPDATA, 'Programs', 'SwoopDive'); const exe = path.join(dir, 'SwoopDive.exe'); lay(dir, 'SwoopDive.exe', from, ['chrome_200_percent.pak', 'd3dcompiler_47.dll', 'ffmpeg.dll', 'libEGL.dll', 'libGLESv2.dll', 'vk_swiftshader.dll', 'vk_swiftshader_icd.json', 'vulkan-1.dll', 'Uninstall SwoopDive.exe']);
  put(path.join(process.env.LOCALAPPDATA, 'swoopdive-app-updater', 'installer.exe'), Buffer.alloc(1e6)); const key = `HKCU\\Software\\${GUID}`; const list = `HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\${GUID}`; const add = (k, v, d, t = 'REG_SZ') => run('reg', ['add', k, '/v', v, '/t', t, '/d', d, '/f']); const off = `"${path.join(dir, 'Uninstall SwoopDive.exe')}" /currentuser`;
  add(key, 'InstallLocation', dir); add(key, 'KeepShortcuts', 'true'); add(key, 'ShortcutName', 'SwoopDive'); add(list, 'DisplayName', `SwoopDive ${VERSION}`); add(list, 'UninstallString', off); add(list, 'QuietUninstallString', `${off} /S`); add(list, 'DisplayVersion', VERSION); add(list, 'DisplayIcon', `${exe},0`); add(list, 'Publisher', 'AkronLogic'); add(list, 'NoModify', '1', 'REG_DWORD'); add(list, 'NoRepair', '1', 'REG_DWORD'); add(list, 'EstimatedSize', '392578', 'REG_DWORD');
  const link = (folder) => run('powershell', ['-NoProfile', '-Command', `$s = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path ([Environment]::GetFolderPath('${folder}')) 'SwoopDive.lnk')); $s.TargetPath = '${exe}'; $s.WorkingDirectory = '${dir}'; $s.Save()`]); link('Programs'); link('Desktop'); return { dir, exe };
}
/** Mac: the app, signed for this computer only. */
function onMac(from, app) {
  const mac = require('../mac'); const made = mac.make({ arch: process.arch, program: from, trial: true, version: VERSION, out: path.join(path.dirname(app), '.made') }).app; put(path.join(made, 'Contents/Resources/electron.icns'), 'made up\n'); put(path.join(made, 'Contents/Resources/app/core/bin/swoopdive.js'), '// made up\n'); run('/usr/bin/codesign', ['--force', '--sign', '-', made]);
  run('/usr/bin/ditto', [made, app]); fs.rmSync(path.join(path.dirname(app), '.made'), { recursive: true, force: true }); return app;
}
/** Linux: the AppImage was one program that the user had laid somewhere. */
function image(from, to) { program(from, to); return to; }
/** Linux: the .deb, with what it did when it was installed and when it went. */
function deb(from, out) {
  const { arch } = process; const name = { x64: 'amd64', arm64: 'arm64' }[arch]; const root = path.join(out, `deb of ${VERSION}`); const opt = path.join(root, 'opt/SwoopDive'); lay(opt, 'swoopdive', from, ['chrome-sandbox', 'chrome_crashpad_handler', 'libffmpeg.so', 'resources/apparmor-profile']);
  put(path.join(opt, 'resources/apparmor-profile'), 'abi <abi/4.0>,\ninclude <tunables/global>\n\nprofile "swoopdive" "/opt/SwoopDive/swoopdive" flags=(unconfined) {\n  userns,\n  include if exists <local/swoopdive>\n}\n'); put(path.join(root, 'usr/share/applications/swoopdive.desktop'), '[Desktop Entry]\nName=SwoopDive\nExec=/opt/SwoopDive/swoopdive %U\nTerminal=false\nType=Application\nIcon=swoopdive\nStartupWMClass=SwoopDive\nCategories=Utility;\n');
  put(path.join(root, 'DEBIAN/control'), `Package: swoopdive-app\nVersion: ${VERSION}\nArchitecture: ${name}\nMaintainer: AkronLogic\nSection: default\nPriority: optional\nDescription: made up, for a test\n`);
  put(path.join(root, 'DEBIAN/postinst'), `#!/bin/bash
if type update-alternatives >/dev/null 2>&1; then
  if [ -L /usr/bin/swoopdive -a -e /usr/bin/swoopdive -a "$(readlink /usr/bin/swoopdive)" != /etc/alternatives/swoopdive ]; then rm -f /usr/bin/swoopdive; fi
  update-alternatives --install /usr/bin/swoopdive swoopdive /opt/SwoopDive/swoopdive 100 || ln -sf /opt/SwoopDive/swoopdive /usr/bin/swoopdive
else ln -sf /opt/SwoopDive/swoopdive /usr/bin/swoopdive; fi
if apparmor_status --enabled >/dev/null 2>&1 && apparmor_parser --skip-kernel-load --debug /opt/SwoopDive/resources/apparmor-profile >/dev/null 2>&1; then
  cp -f /opt/SwoopDive/resources/apparmor-profile /etc/apparmor.d/swoopdive; apparmor_parser --replace --write-cache --skip-read-cache /etc/apparmor.d/swoopdive
fi
`, 0o755);
  put(path.join(root, 'DEBIAN/postrm'), `#!/bin/bash
if type update-alternatives >/dev/null 2>&1; then update-alternatives --remove swoopdive /opt/SwoopDive/swoopdive; else rm -f /usr/bin/swoopdive; fi
if [ -f /etc/apparmor.d/swoopdive ]; then if apparmor_status --enabled >/dev/null 2>&1; then apparmor_parser --remove /etc/apparmor.d/swoopdive || true; fi; rm -f /etc/apparmor.d/swoopdive; fi
`, 0o755);
  const to = path.join(out, `SwoopDive-${VERSION}-linux-${name}.deb`); run('dpkg-deb', ['--root-owner-group', '--build', root, to]); return to;
}
module.exports = { VERSION, ID, GUID, lib, onWindows, onMac, image, deb };
