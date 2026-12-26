'use strict';
/**
 * The package for the Microsoft Store (MSIX), with the tools of the Windows SDK. It has the same identity, the same id inside and the same way of counting as the package with Electron
 * (app/store-package.js), so for the Store and for Windows it is the next version of that. It is not signed: the Store does it. Without the three names of Partner Center it is a test package.
 * WebView2 cannot be ordered here: `win32dependencies:ExternalDependency` counts only for packages that Microsoft's App Installer lays, not for the Store. So the app looks for it at its start.
 */
const fs = require('fs'); const path = require('path'); const { ROOT, NAME, said, run, copy, walk } = require('./lib'); const { tree } = require('./windows');
const NAMES = ['SWOOPDIVE_STORE_IDENTITY', 'SWOOPDIVE_STORE_PUBLISHER', 'SWOOPDIVE_STORE_PUBLISHER_NAME']; const TEST = ['AkronLogic.SwoopDiveTest', 'CN=SwoopDive Test', 'AkronLogic (test build)'];
const xml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function identity(env = process.env) { const v = NAMES.map((n) => String(env[n] || '').trim()); const n = v.filter(Boolean).length; if (!n) return TEST; if (n < 3) throw said(`Partner Center's identity is not complete. Set all three: ${NAMES.join(', ')}.`); if (!v[1].startsWith('CN=')) throw said(`${NAMES[1]} is the whole value from Partner Center, which begins with CN=.`); return v; }
/** The Store takes no package whose number begins with 0, and each new one must be higher than the last: 0.13.0 is 1.13.0.0, and 1.0.0 is 2.0.0.0. */
const number = (v) => { const [a, b, c] = v.split('.').map(Number); return `${a + 1}.${b}.${c}.0`; };
function manifest({ version, arch, env }) { const [name, publisher, shown] = identity(env); const v = { NAME: name, PUBLISHER: publisher, SHOWN: shown, NUMBER: number(version), ARCH: arch }; return fs.readFileSync(path.join(__dirname, 'windows', 'AppxManifest.xml'), 'utf8').replace(/@([A-Z]+)@/g, (_, k) => xml(v[k])); }

/** In the Store's copy "I am not a robot" is always the user's part: there is no switch for it in the engine. */
const SWITCH = /process\.argv\.includes\((["'])--allow-captcha\1\)/g;
function usersPart(engine, { trial = false } = {}) { if (!fs.existsSync(engine) && trial) return; const was = fs.readFileSync(engine, 'utf8'); if ((was.match(SWITCH) || []).length !== 1) throw said('the engine has changed: the switch that the Store copy must not have was not found exactly once.'); fs.writeFileSync(engine, was.replace(SWITCH, 'false')); }

/** makeappx.exe and makepri.exe of the newest Windows SDK. */
function sdk(name) { const at = 'C:\\Program Files (x86)\\Windows Kits\\10\\bin'; const own = process.env.PROCESSOR_ARCHITECTURE === 'ARM64' ? ['arm64', 'x64'] : ['x64']; const all = fs.existsSync(at) ? fs.readdirSync(at).filter((d) => /^10\./.test(d)).sort((a, b) => b.localeCompare(a, 'en', { numeric: true })) : []; for (const d of all) for (const a of own) { const f = path.join(at, d, a, name); if (fs.existsSync(f)) return f; } throw said(`${name} is not there: the Windows SDK is needed.`); }

/** The folder that goes into the package. */
function box(x) {
  const { dir: app, files } = tree(x); const dir = path.join(x.out, 'box'); fs.mkdirSync(dir); fs.renameSync(app, path.join(dir, 'app')); usersPart(path.join(dir, 'app', 'resources', 'app', 'engine.js'), x); const all = files.map((f) => ({ ...f, file: `app/${f.file}` }));
  copy(path.join(ROOT, 'app', 'icons', 'appx'), path.join(dir, 'assets')); for (const f of walk(path.join(dir, 'assets'))) all.push({ part: 'pictures', file: `assets/${f}` }); fs.writeFileSync(path.join(dir, 'AppxManifest.xml'), manifest(x)); all.push({ part: 'package', file: 'AppxManifest.xml' }); return { dir, files: all };
}
function all(x) {
  const { dir, files } = box(x); const pri = path.join(x.out, 'pri.xml'); run(sdk('makepri.exe'), ['createconfig', '/cf', pri, '/dq', 'en-US', '/pv', '10.0.0', '/o']); run(sdk('makepri.exe'), ['new', '/pr', dir, '/cf', pri, '/mn', path.join(dir, 'AppxManifest.xml'), '/of', path.join(dir, 'resources.pri'), '/o']); files.push({ part: 'package', file: 'resources.pri' });
  const to = path.join(x.out, `${NAME}-${x.version}-store-${x.arch}.msix`); run(sdk('makeappx.exe'), ['pack', '/o', '/h', 'SHA256', '/d', dir, '/p', to]); return { dir, files, packages: [to] };
}
module.exports = { all, box, manifest, number, usersPart, identity };
