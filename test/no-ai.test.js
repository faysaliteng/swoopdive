'use strict';
/* No test finds or starts an AI program of the person who runs it, whatever its PATH says, and none leaves a program running (test/helpers/no-ai.js). */
require('./helpers/seal');
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const os = require('os'); const path = require('path'); const { AIS, shelf, raw } = require('./helpers/no-ai'); const { spawn, spawnSync } = raw; const root = path.join(__dirname, '..'); const win = process.platform === 'win32';

/** A person's computer: programs of these names in folders of the PATH, each of which leaves a mark when it is started. The process that plays the test has a temporary folder of its own, so that these are not its own. */
function person() {
  const at = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'person-'))); const bin = path.join(at, 'bin'); const tmp = path.join(at, 'tmp'); const marks = path.join(at, 'marks'); for (const d of [bin, tmp, marks]) fs.mkdirSync(d);
  for (const n of AIS) { fs.writeFileSync(path.join(bin, n), `#!/bin/sh\n: > '${path.join(marks, n)}'\n`, { mode: 0o755 }); if (win) fs.writeFileSync(path.join(bin, `${n}.cmd`), `@echo x> "${path.join(marks, n)}"\r\n`); }
  const env = {}; for (const [k, v] of Object.entries(process.env)) if (!/^(?:SWOOPDIVE_NO_AI|NODE_OPTIONS|NODE_TEST_CONTEXT|path)$/i.test(k)) env[k] = v; const clean = String(process.env.PATH || process.env.Path || '').split(path.delimiter).filter((d) => d !== shelf);
  Object.assign(env, { PATH: [bin, ...clean].join(path.delimiter), TMPDIR: tmp, TEMP: tmp, TMP: tmp });
  const run = (code, more = {}) => { const r = spawnSync(process.execPath, ['-e', code.replace(/'cursor-agent'/g, "['cursor', 'agent'].join('-')")], /* the name does not stand in the command line, where somebody who looks for such programs would take this one for it */ { cwd: root, env: { ...env, ...more }, encoding: 'utf8', timeout: 30000 }); return { ...r, started: fs.readdirSync(marks) }; };
  return { at, bin, marks, env, run, over: () => fs.rmSync(at, { recursive: true, force: true }) };
}
const SEAL = "require('./test/helpers/seal');";

test('no AI program of the person is found, in the PATH or in the folders that are looked at in any case', () => {
  const p = person(); try {
    const r = p.run(`${SEAL} const { findAgent, NAMES } = require('./src/cli-lines'); const { findClaude } = require('./src/claude-driver'); console.log(JSON.stringify([findClaude ? findClaude() : '', ...Object.keys(NAMES).map((k) => findAgent(k, { version: () => '' }))]));`);
    assert.strictEqual(r.status, 0, r.stderr); assert.deepStrictEqual([...new Set(JSON.parse(r.stdout))], [''], 'not one of them'); assert.deepStrictEqual(r.started, []);
  } finally { p.over(); }
});
test('and none is started: by its name, by its place, through a shell, or by a program that the test started', () => {
  const p = person(); try {
    const r = p.run(`${SEAL} const cp = require('child_process'); const path = require('path'); const at = (n) => path.join(${JSON.stringify(p.bin)}, n + (process.platform === 'win32' ? '.cmd' : '')); const said = [];
      for (const go of [() => cp.spawn('cursor-agent', ['acp']), () => cp.spawnSync(at('codex'), []), () => cp.execFileSync(at('claude')), () => cp.exec('opencode acp')]) { try { go(); said.push('started'); } catch (e) { said.push(e.code); } }` + `
      const inner = cp.spawnSync(process.execPath, ['-e', ${JSON.stringify("try { require('child_process').spawnSync('grok', []); console.log('started'); } catch (e) { console.log(e.code); }")}], { encoding: 'utf8' }); said.push(inner.stdout.trim());
      if (process.platform !== 'win32') said.push(cp.spawnSync('/bin/sh', ['-c', 'kimi acp'], { encoding: 'utf8' }).status); console.log(JSON.stringify(said));`);
    assert.deepStrictEqual(r.started, [], r.stderr); assert.deepStrictEqual(JSON.parse(r.stdout), ['NO_AI', 'NO_AI', 'NO_AI', 'NO_AI', 'NO_AI', ...(win ? [] : [97])]);
    const late = p.run(`${SEAL} const cp = require('child_process'); const said = []; process.env.PATH = ${JSON.stringify(p.env.PATH)}; process.env.HOME = ${JSON.stringify(p.at)}; delete process.env.NODE_OPTIONS; const env = { PATH: process.env.PATH, HOME: process.env.HOME, TMPDIR: process.env.TMPDIR }; /* without it /tmp would count as the test's own folder, and on Linux this person lives there */
      said.push(require('./src/cli-lines').findAgent('opencode', { version: () => '' })); try { cp.spawn('codex', []); said.push('started'); } catch (e) { said.push(e.code); } const inner = ${JSON.stringify("const { findAgent } = require('./src/cli-lines'); let s = ''; try { require('child_process').spawnSync('grok', []); s = 'started'; } catch (e) { s = e.code; } console.log(JSON.stringify([findAgent('opencode', { version: () => '' }), s]));")};
      for (const o of [{ encoding: 'utf8' }, { encoding: 'utf8', env }]) said.push(...JSON.parse(cp.spawnSync(process.execPath, ['-e', inner], o).stdout)); if (process.platform !== 'win32') { for (const o of [{}, { env }]) said.push(cp.spawnSync('/bin/sh', ['-c', 'kimi acp'], o).status); cp.execSync('true; claude || true', { env, stdio: 'ignore' }); } console.log(JSON.stringify(said));`);
    assert.deepStrictEqual(late.started, [], 'a PATH and a home that are changed afterwards, or given to a program, open no way'); assert.deepStrictEqual(JSON.parse(late.stdout), ['', 'NO_AI', '', 'NO_AI', '', 'NO_AI', ...(win ? [] : [97, 97])], late.stderr);
    const red = p.run(`${SEAL} try { require('child_process').spawn('cursor-agent', ['acp']); } catch (_) {}`, { NODE_TEST_CONTEXT: 'child' }); assert.strictEqual(red.status, 1, 'a test that swallows the error is red all the same'); assert.match(red.stderr, /may not start cursor-agent/);
  } finally { p.over(); }
});
test('a script that is started by hand may ask for one of them by name; a test may not, and its own made-up ones it may start', { skip: win && 'sh' }, () => {
  const p = person(); try {
    const go = `${SEAL} const cp = require('child_process'); for (const n of ['opencode', 'codex']) { try { cp.spawnSync(n, []); } catch (_) {} }`;
    assert.deepStrictEqual(p.run(go, { SWOOPDIVE_REAL_AI: 'opencode', NODE_TEST_CONTEXT: 'child' }).started, []); assert.deepStrictEqual(p.run(go, { SWOOPDIVE_REAL_AI: 'opencode' }).started, ['opencode']);
    const own = p.run(`${SEAL} const fs = require('fs'); const path = require('path'); const d = fs.mkdtempSync(path.join(require('os').tmpdir(), 'own-')); fs.writeFileSync(path.join(d, 'codex'), '#!/bin/sh\\necho mine\\n', { mode: 0o755 }); console.log(require('child_process').execFileSync(path.join(d, 'codex'), [], { encoding: 'utf8' }).trim(), require('./src/cli-lines').findAgent('codex', { env: { PATH: d }, version: () => '' }) === path.join(d, 'codex'));`);
    assert.strictEqual(own.stdout.trim(), 'mine true', own.stderr);
  } finally { p.over(); }
});
test('what a test file has started ends with it, also when it is ended from outside', { skip: win && 'signals' }, async () => {
  const p = person(); const there = (pid) => { try { process.kill(pid, 0); return true; } catch (_) { return false; } }; const gone = async (pid) => { for (let i = 0; i < 100 && there(pid); i++) await new Promise((r) => setTimeout(r, 20)); return !there(pid); };
  const child = `${SEAL} const c = require('child_process').spawn('/bin/sleep', ['60'], { stdio: 'ignore' }); console.log(c.pid);`;
  try {
    const r = p.run(`${child} process.exit(0);`); assert.ok(await gone(Number(r.stdout)), 'it left without ending it');
    const c = spawn(process.execPath, ['-e', `${child} setInterval(() => {}, 1000);`], { cwd: root, env: { ...p.env, NODE_TEST_CONTEXT: 'child' }, stdio: ['ignore', 'pipe', 'ignore'] }); const pid = Number(await new Promise((ok) => c.stdout.once('data', (d) => ok(String(d))))); assert.ok(there(pid)); c.kill('SIGTERM'); assert.ok(await gone(pid), 'it was ended, and what it started went on');
  } finally { p.over(); }
});
test('every test file that can reach the code that starts AI programs is sealed first', () => {
  const memo = new Map(); const needs = (f) => { if (memo.has(f)) return memo.get(f); const out = []; memo.set(f, out); let t = ''; try { t = fs.readFileSync(f, 'utf8'); } catch (_) { return out; } for (const m of t.matchAll(/require\(\s*['"](\.{1,2}(?:\/[^'"]*)?)['"]\s*\)/g)) { const p = path.resolve(path.dirname(f), m[1]); const at = [p, `${p}.js`, path.join(p, 'index.js')].find((x) => { try { return fs.statSync(x).isFile(); } catch (_) { return false; } }); if (at) out.push(at); } return out; };
  const tree = (f, seen = new Set()) => { if (!seen.has(f)) { seen.add(f); for (const x of needs(f)) tree(x, seen); } return seen; };
  const starts = ['src/cli-lines.js', 'src/claude-driver.js', 'src/agent-asker.js', 'app/lib/sign-in.js'].map((f) => path.join(root, f)); for (const f of starts) assert.ok(fs.existsSync(f), f); const guard = path.join(__dirname, 'helpers', 'no-ai.js');
  const open = fs.readdirSync(__dirname).filter((n) => n.endsWith('.test.js')).filter((n) => { const s = tree(path.join(__dirname, n)); return starts.some((f) => s.has(f)) && !s.has(guard); }); assert.deepStrictEqual(open, [], "begin them with require('./helpers/seal') or require('./helpers/no-ai')");
});
