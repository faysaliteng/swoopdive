'use strict';
/**
 * Asks the rule file every case and compares sign by sign.  node phones/cases/run.js [rule file]   ends with 1 when one answer differs.
 *   --serve   answers questions instead: one JSON line in, one line out, in order. For tests on a Java machine, which has no web view.
 */
const fs = require('fs'); const path = require('path'); const vm = require('vm'); const CASES = path.join(__dirname, 'cases.json');
const engine = (file) => { const c = vm.createContext({}); vm.runInContext(fs.readFileSync(file, 'utf8'), c, { filename: 'rules.js' }); return (q) => { c.q = q; return vm.runInContext('swoopRules(q)', c); }; };

/** What is wrong, as sentences; each talk begins with a fresh engine. */
function compare(file, all = JSON.parse(fs.readFileSync(CASES, 'utf8'))) {
  const wrong = []; let n = 0; const same = (ask, q, gives, where) => { n++; const a = ask(JSON.stringify(q)); if (a !== all.answers[gives]) wrong.push(`${where}${JSON.stringify(q).slice(0, 200)}: ${String(a).slice(0, 200)} and not ${all.answers[gives].slice(0, 200)}`); };
  const ask = engine(file); const t0 = process.hrtime.bigint(); for (const c of all.cases) same(ask, c.ask, c.gives, ''); const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  return (async () => { for (const t of all.talks) { const a = engine(file); for (const s of t.steps) { same(a, s.ask, s.gives, `${t.name}: `); await new Promise((r) => setImmediate(r)); } } return { n, wrong, ms }; })();
}

if (require.main === module) {
  const file = process.argv.slice(2).find((a) => !a.startsWith('--')) || path.join(__dirname, '../rules.js');
  if (process.argv.includes('--serve')) { const ask = engine(file); require('readline').createInterface({ input: process.stdin }).on('line', (l) => setImmediate(() => process.stdout.write(`${ask(l)}\n`))); } else compare(file).then(({ n, wrong, ms }) => { if (wrong.length) { console.error(`${wrong.length} of ${n} differ:\n${wrong.slice(0, 20).join('\n')}`); process.exit(1); } console.log(`${n} answers, all the same (${Math.round(ms)} ms for the cases)`); });
}
module.exports = { compare, engine };
