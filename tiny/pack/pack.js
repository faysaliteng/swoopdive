#!/usr/bin/env node
'use strict';
/**
 * Makes the packages of SwoopDive without Electron.
 *   node tiny/pack/pack.js mac     --arch arm64|x64 --program <file>                       SwoopDive.app and its .dmg       (on a Mac)
 *   node tiny/pack/pack.js windows --arch x64|arm64 --program <file> --setup <file>        the installer                    (NSIS)
 *   node tiny/pack/pack.js store   --arch x64|arm64 --program <file>                       the package for the Store        (Windows SDK)
 *   node tiny/pack/pack.js linux   --arch x64|arm64 --program <file> --runtime <file>      the .deb and the AppImage        (dpkg-deb, mksquashfs)
 * More: --beside <file> (a program that lies next to the main one: swoopdive-speech), --out <folder> (dist-tiny), --trial (the made-up program of the tests: what has not been built is
 * left out, and nothing of it may go out), --apart (Mac: the build for tests of tiny/pack/build.sh apart, as an app with an id of its own, SwoopDive-trial-….dmg), --version <x> (only with --trial). At the end stands what each package weighs; the numbers are in <out>/sizes-<system>-<arch>.json.
 */
const fs = require('fs'); const path = require('path'); const { ROOT, forTests, said, version, walk, sizeOf, fresh } = require('./lib'); const sizes = require('./sizes'); const { complete } = require('./parts');

function options(argv) { const o = { beside: [] }; for (let i = 0; i < argv.length; i++) { const k = argv[i]; if (k === '--trial' || k === '--apart') o[k.slice(2)] = true; else if (k === '--beside') o.beside.push(path.resolve(argv[++i] || '')); else if (/^--(?:arch|program|setup|runtime|out|version)$/.test(k)) { if (!argv[i + 1]) throw said(`${k} needs a value`); o[k.slice(2)] = argv[++i]; } else throw said(`unknown: ${k}`); } for (const k of ['program', 'setup', 'runtime']) if (o[k]) o[k] = path.resolve(o[k]); return o; }

/** One package after the other: { name, bytes (what is downloaded), installed (what lies on the disk), parts }. */
function pack(what, o) {
  if (!['x64', 'arm64'].includes(o.arch)) throw said('--arch is x64 or arm64'); if (!o.program || !fs.existsSync(o.program)) throw said(`--program: ${o.program || 'nothing given'} is not there`); if (o.version && !o.trial) throw said('--version is only for --trial: the version is the one in app/package.json');
  if (o.apart && what !== 'mac') throw said('--apart is for the Mac'); if (!!o.apart !== forTests(o.program)) throw said(o.apart ? `${o.program} is no build for tests: it would work with the data of the user. Make it with: tiny/pack/build.sh apart` : `${o.program} is a build for tests: it seals no keys, and never goes into a package without --apart.`);
  complete(o); const v = o.version || version(); const out = path.resolve(o.out || path.join(ROOT, 'dist-tiny')); fs.mkdirSync(out, { recursive: true }); const x = { ...o, version: v, out: fresh(path.join(out, `${what}-${o.arch}`)) }; const system = require(`./${what}`); const { dir, files, packages } = system.all ? system.all(x) : { ...mac(x) };
  const parts = {}; for (const f of files) parts[f.part] = (parts[f.part] || 0) + sizeOf(path.join(dir, f.file)); const known = new Set(files.map((f) => f.file)); const rest = walk(dir).filter((f) => !known.has(f)).reduce((n, f) => n + sizeOf(path.join(dir, f)), 0); if (rest) parts.other = rest;
  const all = packages.map((f) => { const to = path.join(out, path.basename(f)); fs.renameSync(f, to); return { name: path.basename(f).replace(`-${v}-`, '-'), file: to, bytes: fs.statSync(to).size, installed: Object.values(parts).reduce((a, b) => a + b, 0), parts }; });
  fs.writeFileSync(path.join(out, `sizes-${what}-${o.arch}.json`), `${JSON.stringify(all.map(({ file, ...r }) => r), null, 1)}\n`); return all;
}
function mac(x) { const m = require('./mac'); const { app, files } = m.make(x); const dmg = m.disk(app, x.out); const bad = m.faults(dmg, x); if (bad.length) throw said(`${path.basename(dmg)} could not be put in by the versions that are out: ${bad.join('; ')}`); return { dir: app, files, packages: [dmg] }; }

module.exports = { pack, options };
if (require.main === module) { try { const [what, ...rest] = process.argv.slice(2); if (!['mac', 'windows', 'store', 'linux'].includes(what)) throw said('usage: node tiny/pack/pack.js mac | windows | store | linux --arch <x64|arm64> --program <file>'); const o = options(rest); const all = pack(what, o); console.log(sizes.table(all)); } catch (e) { console.error(e.said ? e.message : e.stack); process.exitCode = 1; } }
