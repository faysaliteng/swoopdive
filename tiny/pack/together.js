#!/usr/bin/env node
'use strict';
/**
 * node tiny/pack/together.js <folder with what the jobs made> <folder with logs/ for everything> <jobs.txt>
 * The last job of tiny-release.yml: every file of a release is put into one folder with its checksums, and a summary is written beside them (and to standard output): which job is not green, how long a start took, what it
 * holds in memory, what the files weigh. It ends with 1 when a file is missing or a job is not green, and says which; the summary is written before that.
 */
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
/** The systems of this release: a system that is not in the list has no file in it, and its jobs do not run. */
const SYSTEMS = JSON.parse(fs.readFileSync(path.join(__dirname, 'systems.json'), 'utf8'));
const FILES = (v, of = SYSTEMS) => ['mac-arm64.dmg', 'mac-x64.dmg', 'win-x64.exe', 'win-arm64.exe', 'linux-amd64.deb', 'linux-arm64.deb', 'linux-x86_64.AppImage', 'linux-arm64.AppImage'].filter((f) => of.includes(f.split('-')[0])).map((f) => `SwoopDive-${v}-${f}`); const STORE = (v) => ['x64', 'arm64'].map((a) => `SwoopDive-${v}-store-${a}.msix`);
/** Lines of a log that are results. GitHub puts the time before each. */
const TOLD = /^(?:test \S+ \.\.\. FAILED|thread '|✖ |NOT OK|NOT SHOWN|FAIL|WRONG|not ok|window there|until it can be read|first: |again: |[\d.]+ MB in \d+ processes|\d+ (?:WRONG|things? (?:is|are) not right)|all (?:of it is right|as it should be)|::(?:warning|error)|##\[error\])|^ok .*(?:"from Return to the first click"|"ms":|its window is there)/;
/** A test in Rust that fails, and the line after its place, where it says why. */
const whole = (t) => t.replace(/(panicked at [^\r\n]*)\r?\n(?:\d{4}-\S+Z )?/g, '$1 ');
const lines = (t) => whole(t).split(/\r?\n/).map((l) => l.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').replace(/^\uFEFF?\d{4}-\d\d-\d\dT[\d:.]+Z /, '').trim()).filter((l) => TOLD.test(l)).map((l) => { const n = /^(?:NOT OK|FAIL|thread)/.test(l) ? 1600 : 420; return l.length > n ? `${l.slice(0, n)} …` : l; });
const all = (d) => (fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? all(path.join(d, e.name)) : [path.join(d, e.name)])) : []);
const file = (name) => `${name.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/-+$/, '')}.txt`;

function together(came, out, jobs, version) {
  const there = all(came); const wrong = []; const sums = []; const weigh = [];
  for (const [names, to] of [[FILES(version), out], [STORE(version), path.join(out, 'store')]]) {
    fs.mkdirSync(to, { recursive: true }); for (const n of names) {
      // the job "app" on Windows makes a package with made-up names for its tests: only the one of store.yml counts
      const f = there.find((x) => path.basename(x) === n && (to === out || path.relative(came, x).startsWith('store-package-'))); if (!f) { wrong.push(`missing: ${n}`); continue; }
      const b = fs.readFileSync(f); fs.writeFileSync(path.join(to, n), b); weigh.push(`| ${n} | ${(b.length / 1e6).toFixed(2)} MB |`); if (to === out) sums.push(`${crypto.createHash('sha256').update(b).digest('hex')}  ${n}\n`);
    }
  }
  fs.writeFileSync(path.join(out, 'SHA256SUMS.txt'), sums.join('')); const rows = []; const told = [];
  for (const j of jobs) {
    if (j.status !== 'completed' || (j.conclusion === 'skipped' && !SYSTEMS.includes('linux') && /^linux\b/.test(j.name))) continue; if (j.conclusion !== 'success') wrong.push(`${j.name}: ${j.conclusion}${j.failed && j.failed.length ? ` (${j.failed.join('; ')})` : ''}`); rows.push(`| ${j.name} | ${j.conclusion} | ${Math.round((new Date(j.completed_at) - new Date(j.started_at)) / 1000)} s |`);
    const f = path.join(out, 'logs', file(j.name)); const l = fs.existsSync(f) ? lines(fs.readFileSync(f, 'utf8')) : ['no log']; if (l.length) told.push(`### ${j.name}\n\n\`\`\`\n${l.slice(0, 60).join('\n')}\n\`\`\`\n`);
  }
  const text = `# SwoopDive ${version}\n\n${wrong.length ? `**Not ready:**\n\n${wrong.map((w) => `- ${w}`).join('\n')}` : '**Every job is green, and every file is there.**'}\n\n| File | Size |\n|---|---|\n${weigh.join('\n')}\n\nMemory (MB in so many processes) is the footprint of the app, of what it started, and of the processes the system runs for its pages, one minute after the start, in the build for tests.\n\n| Job | Result | Time |\n|---|---|---|\n${rows.join('\n')}\n\n${told.join('\n')}`; fs.writeFileSync(path.join(out, 'summary.md'), text); return { wrong, text };
}
module.exports = { together, lines, FILES, STORE, SYSTEMS, file };
/** `told <file> <name>`: what a job wrote, as one note on the page of its run, where it can be read without asking GitHub's interface. Red when something in it is not right. */
const note = (text, name) => { const l = lines(text); const bad = l.filter((x) => /^(?:test |thread |✖|NOT OK|NOT SHOWN|FAIL|WRONG|not ok|\d+ )/.test(x) && !/ MB in /.test(x)); let s = [...bad, ...l.filter((x) => !bad.includes(x) && !/^(?:::|##)/.test(x))].join('\n'); if (s.length > 12000) s = `${s.slice(0, 12000)} …`; return s && `::${bad.length ? 'error' : 'notice'} title=${name}::${s.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A')}`; };
module.exports.note = note;
if (require.main === module && process.argv[2] === 'told') { const f = process.argv[3]; const n = fs.existsSync(f) ? note(fs.readFileSync(f, 'utf8'), process.argv[4] || 'told') : ''; if (n) console.log(n); } else if (require.main === module) {
  const [came, out, list] = process.argv.slice(2); const version = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'package.json'), 'utf8')).version; const jobs = fs.readFileSync(list, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const r = together(came, out, jobs, version); process.stdout.write(r.text); for (const w of r.wrong) console.error(`::error::${w}`); process.exitCode = r.wrong.length ? 1 : 0;
}
