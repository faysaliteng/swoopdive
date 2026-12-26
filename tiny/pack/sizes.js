#!/usr/bin/env node
'use strict';
/**
 * What every package weighs, and that it stays small.
 *   node tiny/pack/sizes.js <sizes-….json …>            a table of every part of every package
 *   node tiny/pack/sizes.js --check <sizes-….json …>    the same, and exit 1 when something is larger than limits.json allows
 *   node tiny/pack/sizes.js --write <sizes-….json …>    new limits: what is there now and a tenth more. Say in the commit why it may be larger
 */
const fs = require('fs'); const path = require('path'); const LIMITS = path.join(__dirname, 'limits.json'); const MORE = 1.1;
const mb = (n) => (n / 1e6).toFixed(2).padStart(7); const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
/** The numbers of today's version with Electron, for comparison (release 0.12.4; installed: measured on a Mac and on Windows). */
const BEFORE = { 'SwoopDive-mac-arm64.dmg': [136958764, 341e6], 'SwoopDive-mac-x64.dmg': [143954182, 0], 'SwoopDive-win-x64.exe': [120523414, 402e6], 'SwoopDive-win-arm64.exe': [120523414, 402e6], 'SwoopDive-linux-amd64.deb': [113339964, 0], 'SwoopDive-linux-arm64.deb': [109538624, 0], 'SwoopDive-linux-x86_64.AppImage': [135216350, 0], 'SwoopDive-linux-arm64.AppImage': [137405006, 0] };

function table(all) {
  return all.map((p) => { const was = BEFORE[p.name]; const less = (a, b) => (b ? `   (${mb(b).trim()} MB with Electron, now ${((100 * a) / b).toFixed(1)} %)` : ''); return [`${p.name}`, `  ${mb(p.bytes)} MB to download${less(p.bytes, was && was[0])}`, `  ${mb(p.installed)} MB installed${less(p.installed, was && was[1])}`, ...Object.entries(p.parts).sort((a, b) => b[1] - a[1]).map(([k, n]) => `    ${mb(n)}  ${k}`)].join('\n'); }).join('\n');
}
/** What is larger than it may be, or has no limit yet. `limits`: { package: { bytes, installed, parts: { part: bytes } } }. A few kilobytes more in a small part are no news. */
function over(all, limits = read(LIMITS)) {
  const bad = []; const say = (what, is, may) => { if (may === undefined) bad.push(`${what} has no limit yet (${mb(is).trim()} MB)`); else if (is > may + 10000) bad.push(`${what}: ${mb(is).trim()} MB, and ${mb(may).trim()} MB is the limit`); };
  for (const p of all) { const l = limits[p.name]; if (!l) { bad.push(`${p.name} has no limits yet`); continue; } say(`${p.name}, to download`, p.bytes, l.bytes); say(`${p.name}, installed`, p.installed, l.installed); for (const [k, n] of Object.entries(p.parts)) say(`${p.name}, ${k}`, n, (l.parts || {})[k]); } return bad;
}
function write(all, file = LIMITS) { const l = fs.existsSync(file) ? read(file) : {}; const up = (n) => Math.ceil((n * MORE) / 1000) * 1000; for (const p of all) l[p.name] = { bytes: up(p.bytes), installed: up(p.installed), parts: Object.fromEntries(Object.entries(p.parts).sort().map(([k, n]) => [k, up(n)])) }; fs.writeFileSync(file, `${JSON.stringify(Object.fromEntries(Object.entries(l).sort()), null, 1)}\n`); }

module.exports = { table, over, write, LIMITS, BEFORE };
if (require.main === module) { const args = process.argv.slice(2); const files = args.filter((a) => !a.startsWith('--')); if (!files.length) { console.error('usage: node tiny/pack/sizes.js [--check | --write] <sizes-….json …>'); process.exit(2); } const all = files.flatMap(read); console.log(table(all)); if (args.includes('--write')) write(all); if (args.includes('--check')) { const bad = over(all); for (const b of bad) console.log(`TOO LARGE  ${b}`); if (bad.length) process.exitCode = 1; else console.log('all of it is within its limits'); } }
