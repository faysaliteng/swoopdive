'use strict';
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const os = require('os'); const path = require('path'); const { spawnSync } = require('child_process');
const root = path.join(__dirname, '../..'); const RULES = path.join(root, 'phones/rules.js'); const { compare, engine } = require('../cases/run'); const node = (...a) => spawnSync(process.execPath, a, { encoding: 'utf8' });
const fresh = () => { const f = engine(RULES); return (q) => JSON.parse(f(JSON.stringify(q))); };

test('every case gets the answer that stands beside it', async () => { const { n, wrong } = await compare(RULES); assert.ok(n > 2900, `only ${n}`); assert.deepEqual(wrong, []); });
test('a rule that is taken out is noticed by the cases', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rules-')); const t = fs.readFileSync(RULES, 'utf8'); const f = path.join(dir, 'rules.js');
  for (const [is, was, least] of [["const w = un.stance(texts, !!job.typed); if (!w)", 'const w = null; if (!w)', 4], ['if (!job.store) return { is };', 'return { is };', 8], ["if (job.agreed && job.agreed === key)", 'if (job.agreed)', 1], ["job.agreed = ''; return { is: 'goes' };", "return { is: 'goes' };", 1], ["(!!text(q.words).trim() && !!sending.lets(text(q.words), { waits: true }))", 'true', 2], ['if (pays) return', 'if (false) return', 3]]) {
    assert.equal(t.split(is).length, 2, is); fs.writeFileSync(f, t.replace(is, was)); const { wrong } = await compare(f); assert.ok(wrong.length >= least, `${is}: ${wrong.length}`);
  }
});
test('the rule file is the one that the computer\'s files make, and a change in any of them is noticed', () => {
  const tool = path.join(root, 'phones/tools/rules.js'); const same = node(tool, '--check'); assert.equal(same.status, 0, same.stderr); const names = [...fs.readFileSync(RULES, 'utf8').split('*/')[0].matchAll(/src\/([\w-]+)\.js/g)].map((m) => m[1]);
  for (const n of ['sending', 'keeps', 'doubt', 'unsent', 'gate']) assert.ok(names.includes(n), n);
  for (const n of names) { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'src-')); for (const f of names) fs.copyFileSync(path.join(root, 'src', `${f}.js`), path.join(dir, `${f}.js`)); fs.appendFileSync(path.join(dir, `${n}.js`), '// x\n'); const r = node(tool, '--check', '--src', dir); assert.equal(r.status, 1, n); assert.match(r.stderr, new RegExp(`src/${n}\\.js`)); }
});
test('the cases are the ones that the computer\'s tests give', () => { const r = node(path.join(root, 'phones/tools/cases.js'), '--check'); assert.equal(r.status, 0, r.stderr); });
test('the computer\'s code stands in it unchanged', () => { const t = fs.readFileSync(RULES, 'utf8'); for (const n of ['sending', 'keeps', 'doubt', 'unsent', 'changes', 'writing-field', 'language']) assert.ok(t.includes(fs.readFileSync(path.join(root, 'src', `${n}.js`), 'utf8').trimEnd()), n); });
test('the AI is told of no line that a phone does not have', () => {
  const ask = fresh(); ask({ do: 'begin', order: 'Write a post about the ferry, check the time in it before you post it' }); ask({ do: 'wrote', text: 'The ferry leaves at nine on Sunday.', at: 'p', field: { label: 'Post text', many: true } }); const a = ask({ do: 'may', texts: ['The ferry leaves at nine on Sunday.'] });
  assert.equal(a.is, 'doubt'); assert.doesNotMatch(a.tell, /where you write lines|yes send </); assert.match(a.tell, /do the same press again now, and it goes through\./);
});
test('what cannot be read is an error and never a yes', () => { const f = engine(RULES); for (const q of ['', '{', 'null', '[]', '{}', '{"do":"constructor"}', '{"do":"may"}', '{"do":"more"}', '{"do":"ends","say":"x"}']) { const a = JSON.parse(f(q)); assert.ok(a.error, q); assert.equal(a.is, undefined); } });
test('a job does not hear what the one before it was asked', () => {
  const ask = fresh(); const order = 'Write a post about the ferry, check the time in it before you post it'; const text = 'The ferry leaves at nine on Sunday.'; const one = () => { ask({ do: 'begin', order }); ask({ do: 'wrote', text, at: 'p', field: { many: true } }); return ask({ do: 'may', texts: [text] }).is; };
  assert.equal(one(), 'doubt'); assert.equal(one(), 'doubt');
});
