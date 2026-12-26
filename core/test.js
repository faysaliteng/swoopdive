'use strict';
/**
 * node core/test.js <module> [more modules] [--wire] [--only-rust] [--all] [--processes]   the tests of these modules, on JavaScript and on Rust, one beside the other; ends with 1 when Rust fails one that JavaScript passes,
 * or when no call at all went to Rust. The names of the tests stand in core/ported/<module>.json. --all: everything that is ported, together.
 * --processes: Rust also takes the place of Node's child_process, for the modules (not for the tests); what differs there tells core/processes.js.
 */
const { spawnSync } = require('child_process'); const fs = require('fs'); const os = require('os'); const path = require('path'); const { lists, ROOT } = require('../test/helpers/rust-core');
const given = process.argv.slice(2); const names = given.includes('--all') ? [...lists.keys()] : given.filter((x) => !x.startsWith('--')); if (!names.length) { console.error('node core/test.js <module> | --all'); process.exit(2); }
const files = [...new Set(names.flatMap((n) => { const l = lists.get(n); if (!l) { console.error(`core/ported/${n}.json is missing`); process.exit(2); } return l.tests; }))].map((t) => path.join('test', `${t}.test.js`));
for (const f of files) if (!fs.existsSync(path.join(ROOT, f))) { console.error(`no such test: ${f}`); process.exit(2); }
const report = path.join(os.tmpdir(), `swoopdive-core-${process.pid}.jsonl`);
function run(mode) {
  const t0 = Date.now(); const helper = path.join(ROOT, 'test', 'helpers', 'rust-core.js'); const env = { ...process.env, SWOOPDIVE_CORE: mode, SWOOPDIVE_CORE_REPORT: report, ...(given.includes('--processes') && mode !== 'js' ? { SWOOPDIVE_PROCESSES: 'rust' } : {}) }; delete env.NODE_TEST_CONTEXT;
  const r = spawnSync(process.execPath, ['--require', helper, '--test', '--test-reporter=tap', '--test-timeout=100000', '--test-concurrency=4', ...files], { cwd: ROOT, env, encoding: 'utf8', maxBuffer: 1 << 28 }); const out = `${r.stdout}${r.stderr}`;
  const all = [...out.matchAll(/^ *(not ok|ok) \d+ - (.*?)(?: # (SKIP|TODO).*)?$/gm)].filter((m) => !m[2].endsWith('.test.js')); const bad = new Set(all.filter((m) => m[1] === 'not ok').map((m) => m[2]));
  let calls = []; try { calls = fs.readFileSync(report, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)); fs.unlinkSync(report); } catch (_) {} const sum = (k) => { const o = {}; for (const c of calls) for (const [n, v] of Object.entries(c[k])) o[n] = (o[n] || 0) + v; return o; };
  return { mode, ok: all.filter((m) => m[1] === 'ok').length, bad, ms: Date.now() - t0, out, rust: sum('rust'), js: sum('js'), wire: sum('wire') };
}
const why = (out, name) => { const i = out.indexOf(`not ok`); const at = out.split('\n').findIndex((l) => l.includes('not ok') && l.endsWith(`- ${name}`)); return at < 0 ? out.slice(i, i + 600) : out.split('\n').slice(at, at + 32).join('\n'); };
const js = given.includes('--only-rust') ? null : run('js'); const rs = run(given.includes('--wire') ? 'wire' : 'rust'); const total = (o) => Object.values(o).reduce((a, b) => a + b, 0); const few = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => `${k} ${v}`).join(', ');
console.log(`${files.join(' ')}`); for (const r of [js, rs]) if (r) console.log(`  ${r.mode === 'js' ? 'JavaScript' : r.mode === 'wire' ? 'Rust (wire)' : 'Rust'}: ${r.ok} pass, ${r.bad.size} fail, ${r.ms} ms`);
console.log(`  calls to Rust: ${total(rs.rust)} (${few(rs.rust)})${total(rs.wire) ? `, of them through JSON: ${total(rs.wire)}` : ''}`); if (total(rs.js)) console.log(`  NOT PORTED, stayed in JavaScript: ${total(rs.js)} (${few(rs.js)})`);
const worse = [...rs.bad].filter((n) => !js || !js.bad.has(n)); for (const n of worse.slice(0, 5)) console.log(`\n${why(rs.out, n)}`); if (worse.length > 5) console.log(`… and ${worse.length - 5} more: ${worse.slice(5).join(' | ')}`);
if (js && js.bad.size) console.log(`  fails in JavaScript too: ${[...js.bad].join(' | ')}`); const never = names.filter((n) => !Object.keys(rs.rust).some((k) => k.startsWith(`${n}.`))); if (never.length) console.log(`  never called in these tests: ${never.join(', ')}`);
if (worse.length || never.length || (js && rs.ok + rs.bad.size < js.ok + js.bad.size)) { if (js && rs.ok + rs.bad.size < js.ok + js.bad.size) console.log(`  fewer tests ran on Rust:\n${rs.out.slice(-1500)}`); process.exit(1); }
