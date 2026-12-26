'use strict';
/**
 * Makes the built app smaller without taking anything out of it that somebody uses. Runs while the app is built: the first part before
 * signing (voice-pack.js calls it), the second for each finished file (electron-builder's artifactBuildCompleted).
 *
 * - Chromium's own words in 54 languages: SwoopDive's window is written in English and shows none of them but "Please fill out this field". But their files must be there:
 *   by them Chromium knows the user's language, and so how a date, a time and a number are written. So every language keeps its file, and it is the English one: on a Mac and
 *   on Linux a link to it, on Windows a copy.
 * - Chromium's licences, 19 MB of text, lie in a .zip that every system opens with a double click.
 * - What only another system needs, or a browser: left out.
 * - The disk image is packed with LZMA. macOS 10.15 and later open that; the app itself needs macOS 12.
 */
const fs = require('fs'); const path = require('path'); const zlib = require('zlib'); const { execFileSync } = require('child_process');

const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
/** A .zip with one file in it. The same text gives the same bytes: no date but 1 January 1980. */
function zip(name, data) {
  const n = Buffer.from(name); const packed = zlib.deflateRawSync(data, { level: 9 }); const sum = crc(data); const about = Buffer.alloc(26);
  about.writeUInt16LE(20, 0); about.writeUInt16LE(0x800, 2); about.writeUInt16LE(8, 4); about.writeUInt16LE(0, 6); about.writeUInt16LE(0x21, 8); about.writeUInt32LE(sum, 10); about.writeUInt32LE(packed.length, 14); about.writeUInt32LE(data.length, 18); about.writeUInt16LE(n.length, 22);
  const head = Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), about, n]); const list = Buffer.concat([Buffer.from([0x50, 0x4b, 1, 2, 20, 0]), about, Buffer.alloc(14), n]);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10); end.writeUInt32LE(list.length, 12); end.writeUInt32LE(head.length + packed.length, 16); return Buffer.concat([head, packed, list, end]);
}

/** Every language file becomes the English one. `link`: as a link to it; else as a copy. Gives back how many. */
function oneTongue(dir, link) {
  const mac = fs.existsSync(path.join(dir, 'en.lproj', 'locale.pak')); const english = path.join(dir, mac ? 'en.lproj/locale.pak' : 'en-US.pak'); if (!fs.existsSync(english)) throw new Error(`Chromium's English is not in ${dir}`); let n = 0;
  const files = fs.readdirSync(dir).filter((f) => (mac ? /\.lproj$/ : /\.pak$/).test(f)).map((f) => path.join(dir, f, mac ? 'locale.pak' : '')).filter((f) => fs.existsSync(f) && path.resolve(f) !== path.resolve(english));
  for (const f of files) { fs.rmSync(f); if (link) fs.symlinkSync(path.relative(path.dirname(f), english), f); else fs.copyFileSync(english, f); n++; }
  if (n < 40) throw new Error(`Only ${n} languages were found in ${dir}: Electron keeps them elsewhere now`); return n;
}
/** `where`: the folder of the built app (on a Mac the .app). */
function thin({ where, platform, arch }) {
  const mac = platform === 'darwin'; const res = mac ? path.join(where, 'Contents', 'Resources') : path.join(where, 'resources');
  const tongues = oneTongue(mac ? path.join(where, 'Contents', 'Frameworks', 'Electron Framework.framework', 'Versions', 'A', 'Resources') : path.join(where, 'locales'), platform !== 'win32');
  const long = path.join(mac ? res : where, 'LICENSES.chromium.html'); fs.writeFileSync(long.replace(/html$/, 'zip'), zip('LICENSES.chromium.html', fs.readFileSync(long))); fs.rmSync(long);
  const core = path.join(res, 'app', 'core'); fs.rmSync(path.join(core, 'node_modules', 'pngjs', 'browser.js'), { force: true }); // pngjs once more, for web pages
  if (platform !== 'win32') fs.rmSync(path.join(core, 'native', 'computer-helper-win'), { recursive: true, force: true }); if (!mac) fs.rmSync(path.join(core, 'build', 'computer-helper'), { recursive: true, force: true });
  const helper = path.join(core, 'build', 'computer-helper', 'akron-computer-helper'); const is = { arm64: 'arm64', x64: 'x86_64' }[arch]; if (mac && process.platform === 'darwin' && is && execFileSync('lipo', ['-archs', helper], { encoding: 'utf8' }).trim().split(/\s+/).length > 1) execFileSync('lipo', [helper, '-thin', is, '-output', helper]); // it is built for both processors, the app is for one
  return { tongues };
}
/** The finished disk image once more, packed tighter. It is the same image: only how it is packed changes. */
function tighter(dmg) { const to = `${dmg}.lzma.dmg`; fs.rmSync(to, { force: true }); const was = fs.statSync(dmg).size; execFileSync('hdiutil', ['convert', dmg, '-quiet', '-format', 'ULMO', '-o', to], { stdio: ['ignore', 'ignore', 'inherit'] }); const now = fs.statSync(to).size; if (now < was) fs.renameSync(to, dmg); else fs.rmSync(to); return { was, now: Math.min(was, now) }; }
/** electron-builder calls this for each finished file. */
async function artifactBuildCompleted(e) { if (/\.dmg$/.test(e.file || '') && process.platform === 'darwin') { const { was, now } = tighter(e.file); console.log(`  • disk image: ${(was / 1e6).toFixed(1)} MB, packed tighter ${(now / 1e6).toFixed(1)} MB`); } }
module.exports = { thin, oneTongue, zip, tighter, artifactBuildCompleted };
