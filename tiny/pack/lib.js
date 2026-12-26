'use strict';
/** Small things that all the packing needs. */
const fs = require('fs'); const path = require('path'); const crypto = require('crypto'); const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..', '..'); const ID = 'com.akronlogic.swoopdive'; const NAME = 'SwoopDive';
const said = (text) => Object.assign(new Error(text), { said: true });
/** Runs a program and gives back what it wrote; an error with its words when it fails. */
function run(cmd, args, o = {}) { const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 256e6, ...o }); if (r.error) throw r.error.code === 'ENOENT' ? said(`${cmd} is not on this computer.`) : r.error; if (r.status !== 0) throw said(`${path.basename(cmd)} ${args.slice(0, 3).join(' ')}: ${`${r.stderr || ''}${r.stdout || ''}`.trim().slice(-1500) || `exit ${r.status}`}`); return r.stdout || ''; }
/** Every file below a folder, as paths inside it with "/". A link counts as a file. */
function walk(dir, rel = '') { return fs.readdirSync(path.join(dir, rel), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)).flatMap((e) => { const p = rel ? `${rel}/${e.name}` : e.name; return e.isDirectory() ? walk(dir, p) : [p]; }); }
const sizeOf = (f) => { const s = fs.lstatSync(f); return s.isSymbolicLink() ? 0 : s.size; };
/** A file or a folder, without the small files that systems and editors leave. */
function copy(from, to, { program = false } = {}) {
  if (fs.statSync(from).isDirectory()) { for (const f of walk(from)) if (!/(?:^|\/)(?:\.DS_Store|Thumbs\.db|\._[^/]*)$/.test(f)) copy(path.join(from, f), path.join(to, f), { program: (fs.statSync(path.join(from, f)).mode & 0o111) !== 0 && process.platform !== 'win32' }); return; }
  fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to); if (process.platform !== 'win32') fs.chmodSync(to, program ? 0o755 : 0o644);
}
const fresh = (dir) => { fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); return dir; };
const sha256 = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
/** The version of the app: app/package.json says it, and every other place that names one has to agree. */
function version(root = ROOT) {
  const v = JSON.parse(fs.readFileSync(path.join(root, 'app', 'package.json'), 'utf8')).version; if (!/^\d+\.\d+\.\d+$/.test(v)) throw said(`app/package.json: "${v}" is no version`);
  const conf = path.join(root, 'tiny', 'tauri.conf.json'); const cargo = path.join(root, 'tiny', 'Cargo.toml'); const others = [['tiny/tauri.conf.json', fs.existsSync(conf) && JSON.parse(fs.readFileSync(conf, 'utf8')).version], ['tiny/Cargo.toml', fs.existsSync(cargo) && (/^version = "([^"]+)"/m.exec(fs.readFileSync(cargo, 'utf8')) || [])[1]]];
  for (const [f, x] of others) if (x && x !== v) throw said(`${f} is version ${x}, and app/package.json is ${v}.`); return v;
}
/** What processor and system a program file is for: "mac-arm64", "mac-x64+arm64", "win-x64", "linux-arm64" or "". */
function kindOf(file) {
  const b = Buffer.alloc(4096); const f = fs.openSync(file, 'r'); const n = fs.readSync(f, b, 0, 4096, 0); fs.closeSync(f); if (n < 64) return '';
  const mach = (x) => ({ 0x0100000c: 'arm64', 0x01000007: 'x64' }[x] || '?'); if (b.readUInt32LE(0) === 0xfeedfacf) return `mac-${mach(b.readUInt32LE(4))}`; if (b.readUInt32BE(0) === 0xcafebabe && b.readUInt32BE(4) < 20) return `mac-${Array.from({ length: b.readUInt32BE(4) }, (_, i) => mach(b.readUInt32BE(8 + i * 20))).sort().reverse().join('+')}`;
  if (b.readUInt32BE(0) === 0x7f454c46) return `linux-${{ 183: 'arm64', 62: 'x64' }[b.readUInt16LE(18)] || '?'}`; if (b.toString('latin1', 0, 2) === 'MZ') { const at = b.readUInt32LE(60); return at + 6 <= n && b.toString('latin1', at, at + 4) === 'PE\0\0' ? `win-${{ 0xaa64: 'arm64', 0x8664: 'x64', 0x014c: 'x86' }[b.readUInt16LE(at + 4)] || '?'}` : ''; } return '';
}
/** A path of the computer that built it has no place in a program that goes out. */
function traces(file, places = [require('os').homedir(), ROOT]) { const b = fs.readFileSync(file); /* with what stands around it, so that one sees where it is from */ const near = (i) => b.subarray(Math.max(0, i - 40), i + 160).toString('latin1').split(/[^\x20-\x7e]+/).find((s) => s.length > 12) || ''; return places.filter((p) => p.length > 5).flatMap((p) => { const i = Math.max(b.indexOf(p), b.indexOf(p.replace(/\\/g, '/'))); return i < 0 ? [] : [`${p}: "${near(i)}"`]; }); }
/** A build for tests (tiny/src/main.rs, `apart`): it seals no keys, and can be told to work in another folder. */
const forTests = (file) => fs.readFileSync(file).includes('swoopdive: a build for tests, not to ship');
module.exports = { forTests, ROOT, ID, NAME, said, run, walk, sizeOf, copy, fresh, sha256, version, kindOf, traces };
