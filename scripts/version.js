#!/usr/bin/env node
'use strict';
/**
 * The number of the version, in every file that says it.
 *   node scripts/version.js            what each file says; ends with an error when they do not agree
 *   node scripts/version.js 0.13.0     writes it into all of them. It has to be higher than the one before.
 */
const fs = require('fs'); const path = require('path'); const ROOT = path.join(__dirname, '..');
const said = (t) => Object.assign(new Error(t), { said: true }); const NUMBER = /^\d+\.\d+\.\d+$/; const Q = '"(\\d+\\.\\d+\\.\\d+)"';
/** Our own parts in a Cargo.lock: those of other people have a line about where they are from right below the number. */
const LOCK = new RegExp(`^name = "swoopdive[\\w-]*"\\nversion = ${Q}\\n(?!source)`, 'gm'); const TOML = new RegExp(`^version = ${Q}`, 'm'); const JSON1 = new RegExp(`^\\s*(?:\\{ "productName": "SwoopDive", )?"version": ${Q}`, 'm');
/** The first lines of a package-lock.json are about the package itself, and what follows is about others. */
const NPM = new RegExp(`(?<=^\\{\\n(?:  "name": "[^"]+",\\n)|^    "": \\{\\n(?:      "name": "[^"]+",\\n))\\s*"version": ${Q}`, 'gm');
const FILES = [['app/package.json', JSON1], ['app/package-lock.json', NPM, 2], ['package.json', JSON1], ['package-lock.json', NPM, 2], ['server.json', new RegExp(`^\\s*"version": ${Q}`, 'gm'), 2], ['Cargo.toml', TOML], ['Cargo.lock', LOCK, 2], ['tiny/tauri.conf.json', JSON1], ['tiny/Cargo.toml', TOML], ['tiny/Cargo.lock', LOCK, 6], ...['seal', 'sound', 'speech', 'update'].flatMap((c) => [[`tiny/crates/${c}/Cargo.toml`, TOML], [`tiny/crates/${c}/Cargo.lock`, LOCK, 1]])];

/** What each file says: `[{ file, all: [numbers] }]`. A file in which the number is not where it has always been is an error, not a file without one. */
function read(root = ROOT) { return FILES.map(([file, re, n = 1]) => { const text = fs.readFileSync(path.join(root, file), 'utf8'); const all = re.global ? [...text.matchAll(re)].map((m) => m[1]) : [(re.exec(text) || [])[1]].filter(Boolean); if (all.length < n) throw said(`${file}: the number of the version is there ${all.length} times and not ${n}. Look at scripts/version.js.`); return { file, all }; }); }
/** The download buttons in the README go straight to the files of one version. Gives the versions they name; `to(link, old)` writes them anew. A README without such buttons names none. */
function links(root = ROOT, to = null) { const f = path.join(root, 'README.md'); if (!fs.existsSync(f)) return []; const seen = new Set(); const t = fs.readFileSync(f, 'utf8'); const next = t.replace(/releases\/download\/v(\d+\.\d+\.\d+)\/SwoopDive-(\d+\.\d+\.\d+)-/g, (m, a, b) => { seen.add(a); seen.add(b); return to ? to(to(m, a), b) : m; }); if (to && next !== t) fs.writeFileSync(f, next); return [...seen]; }
/** What does not agree with app/package.json, a line each. */
function wrong(root = ROOT) { const all = read(root); const v = all[0].all[0]; return all.filter((x) => x.all.some((y) => y !== v)).map((x) => `${x.file} says ${[...new Set(x.all)].join(' and ')}, app/package.json ${v}`).concat(links(root).filter((x) => x !== v).map((x) => `the download buttons in README.md go to ${x}, app/package.json says ${v}`)); }
function write(v, root = ROOT) {
  if (!NUMBER.test(v)) throw said(`"${v}" is no version: three numbers with dots are`); const was = read(root)[0].all[0]; const [a, b] = [v, was].map((x) => x.split('.').map(Number)); const up = a.findIndex((x, i) => x !== b[i]); if (up >= 0 && a[up] < b[up]) throw said(`${v} is lower than ${was}`);
  for (const [file, re] of FILES) { const f = path.join(root, file); const text = fs.readFileSync(f, 'utf8'); fs.writeFileSync(f, text.replace(re, (m, old) => m.replace(`"${old}"`, `"${v}"`))); } links(root, (t, old) => t.split(old).join(v)); return FILES.length;
}
module.exports = { read, wrong, write, links, FILES };
if (require.main === module) { try { const v = process.argv[2]; if (v) console.log(`${v} stands in ${write(v)} files`); const bad = wrong(); for (const l of bad) console.error(l); if (!bad.length) console.log(`all of them say ${read()[0].all[0]}`); process.exitCode = bad.length ? 1 : 0; } catch (e) { if (!e.said) throw e; console.error(e.message); process.exitCode = 1; } }
