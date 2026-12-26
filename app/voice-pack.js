'use strict';
/**
 * Runs while the app is built (electron-builder's afterPack, before signing). npm installs the speech engine's native
 * part only for the computer that builds, but one Mac builds the app for Apple silicon and for Intel. So the parts are
 * left out of the normal copy, and the right one is put in here: from node_modules when it is there, else from the npm
 * registry at the version and the checksum of app/package-lock.json. A build with the wrong one fails here.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const APP = __dirname; const ARCH = ['ia32', 'x64', 'armv7l', 'arm64'];
const nameFor = (platform, arch) => `sherpa-onnx-${platform === 'win32' ? 'win' : platform}-${arch}`;

/** The files of an npm package (.tgz), flat: { name: Buffer }. */
function untgz(tgz) {
  const tar = zlib.gunzipSync(tgz); const out = {};
  for (let i = 0; i + 512 <= tar.length && tar[i];) {
    const text = (a, b) => tar.subarray(i + a, i + b).toString('utf8').replace(/\0.*$/s, ''); const size = parseInt(text(124, 136).trim() || '0', 8); const name = text(0, 100); const kind = tar[i + 156];
    if ((kind === 48 || kind === 0) && /^package\/[\w.-]+$/.test(name)) out[name.slice(8)] = tar.subarray(i + 512, i + 512 + size);
    i += 512 + Math.ceil(size / 512) * 512;
  }
  return out;
}
/** What processor a program file is for: 'arm64', 'x64', 'ia32' or '?'. */
function archOf(b) {
  if (b.length > 8 && b.readUInt32LE(0) === 0xfeedfacf) return { 0x0100000c: 'arm64', 0x01000007: 'x64' }[b.readUInt32LE(4)] || '?';
  if (b.length > 64 && b.toString('latin1', 0, 2) === 'MZ') { const at = b.readUInt32LE(60); return at + 6 <= b.length ? { 0xaa64: 'arm64', 0x8664: 'x64', 0x014c: 'ia32' }[b.readUInt16LE(at + 4)] || '?' : '?'; }
  if (b.length > 20 && b.readUInt32BE(0) === 0x7f454c46) return { 183: 'arm64', 62: 'x64', 3: 'ia32' }[b.readUInt16LE(18)] || '?'; // ELF
  return '?';
}
async function filesOf(name, { app = APP, get = fetch, log = console.log } = {}) {
  const lock = JSON.parse(fs.readFileSync(path.join(app, 'package-lock.json'), 'utf8')).packages[`node_modules/${name}`]; if (!lock) throw new Error(`${name} is not in app/package-lock.json`);
  const here = path.join(app, 'node_modules', name);
  try { if (JSON.parse(fs.readFileSync(path.join(here, 'package.json'), 'utf8')).version === lock.version) return Object.fromEntries(fs.readdirSync(here).map((f) => [f, fs.readFileSync(path.join(here, f))])); } catch (_) { /* not installed on this computer */ }
  if (!/^https:\/\/registry\.npmjs\.org\//.test(lock.resolved || '') || !/^sha512-/.test(lock.integrity || '')) throw new Error(`${name}: no address or checksum in app/package-lock.json`);
  log(`  • speech engine: fetching ${name} ${lock.version}`);
  const r = await get(lock.resolved); if (!r.ok) throw new Error(`${name}: the registry answered ${r.status}`); const tgz = Buffer.from(await r.arrayBuffer());
  if (`sha512-${crypto.createHash('sha512').update(tgz).digest('base64')}` !== lock.integrity) throw new Error(`${name}: the download has another checksum than app/package-lock.json`);
  return untgz(tgz);
}
/** Into `modules` (the built app's node_modules) goes the engine for this platform and processor, and no other may be there. */
async function put({ modules, platform, arch, ...o }) {
  const name = nameFor(platform, arch); const files = await filesOf(name, o);
  if (!files['sherpa-onnx.node']) throw new Error(`${name}: sherpa-onnx.node is missing`);
  for (const [f, b] of Object.entries(files)) if (/\.(?:node|dylib|dll|so)$/.test(f) && archOf(b) !== arch) throw new Error(`${name}: ${f} is for ${archOf(b)}, not ${arch}`);
  if (!fs.existsSync(path.join(modules, 'sherpa-onnx-node', 'package.json'))) throw new Error('sherpa-onnx-node is not in the built app');
  const other = fs.readdirSync(modules).filter((d) => /^sherpa-onnx-(?:darwin|win|linux)/.test(d) && d !== name); if (other.length) throw new Error(`the built app also holds ${other.join(', ')}`);
  const to = path.join(modules, name); fs.mkdirSync(to, { recursive: true }); for (const [f, b] of Object.entries(files)) fs.writeFileSync(path.join(to, f), b, { mode: /\.(?:node|dylib|so)$/.test(f) ? 0o755 : 0o644 });
  return name;
}
exports.default = async (c) => {
  const platform = c.electronPlatformName; const arch = ARCH[c.arch]; if (!arch) throw new Error('One processor at a time: the speech engine has no universal build.');
  const res = platform === 'darwin' ? path.join(c.appOutDir, `${c.packager.appInfo.productFilename}.app`, 'Contents', 'Resources') : path.join(c.appOutDir, 'resources');
  console.log(`  • speech engine: ${await put({ modules: path.join(res, 'app', 'node_modules'), platform, arch })} is in the app`);
  const { tongues } = require('./slim').thin({ where: platform === 'darwin' ? path.join(res, '..', '..') : c.appOutDir, platform, arch }); console.log(`  • smaller: ${tongues} language files of Chromium are one now`);
};
Object.assign(exports, { put, untgz, archOf, nameFor });
