'use strict';
require('./helpers/seal');
/**
 * In the app every look at the disk goes over to another process and back, and while it does, the app hears nothing and answers nothing. On Windows that is two milliseconds each time: the window asked 500 times for
 * everything that happened, and stood still for a second. What is asked here is how often it asks.
 */
const { test } = require('node:test'); const assert = require('node:assert'); const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const { createModels } = require('../app/lib/models'); const { findAgent } = require('../src/cli-lines'); const { findClaude } = require('../src/claude-driver');

/** Counts what is asked while `f` runs: of many files at once (as in the app), and one by one. */
function counting(f) {
  const was = { stat: fs.statSync, dir: fs.readdirSync, sizes: fs.sizesSync, now: Date.now }; const n = { many: 0, one: 0, folders: 0 }; let late = 0;
  fs.sizesSync = (all) => { n.many++; return all.map((p) => { try { return was.stat(p).size; } catch (_) { return -1; } }); }; fs.statSync = (...a) => { n.one++; return was.stat(...a); }; fs.readdirSync = (...a) => { n.folders++; return was.dir(...a); }; Date.now = () => was.now() + late;
  try { return f(n, (ms) => { late += ms; }); } finally { fs.statSync = was.stat; fs.readdirSync = was.dir; Date.now = was.now; if (was.sizes) fs.sizesSync = was.sizes; else delete fs.sizesSync; }
}

test('few questions: whether the speech models are there is one question for all their files, and not asked again a moment later', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'swd-few-')); const vad = { file: 'vad.onnx', bytes: 3, sha256: '' }; const files = (id) => Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`x/${id}${i}`, i + 1])); const model = (id) => ({ name: id, file: `${id}.tar.bz2`, bytes: 1, sha256: '', files: files(id) });
  const put = (id) => { fs.mkdirSync(path.join(dir, id), { recursive: true }); for (const [f, n] of Object.entries(files(id))) fs.writeFileSync(path.join(dir, id, f.slice(2)), 'x'.repeat(n)); }; fs.writeFileSync(path.join(dir, 'vad.onnx'), 'xxx'); for (const id of ['a', 'b', 'c']) put(id);
  counting((n, later) => {
    const m = createModels({ dir, fetch: null, vad, models: { a: model('a'), b: model('b'), c: model('c') } });
    for (let i = 0; i < 10; i++) { assert.deepStrictEqual(m.list().map((x) => x.has), [true, true, true]); assert.ok(m.has('a') && m.has('b') && m.has('c')); } assert.strictEqual(n.one, 0); assert.strictEqual(n.many, 1, 'one question, for 37 files');
    m.drop('b'); assert.strictEqual(m.has('b'), false, 'what it takes away itself is gone at once'); assert.deepStrictEqual(m.list().map((x) => x.has), [true, false, true]);
    fs.rmSync(path.join(dir, 'c', 'c3')); later(2100); assert.strictEqual(m.has('c'), false, 'and what somebody else took away is noticed soon'); put('c'); assert.strictEqual(m.has('c'), true, 'what comes is there at once'); fs.writeFileSync(path.join(dir, 'a', 'a5'), 'wrong'); later(2100); assert.strictEqual(m.has('a'), false, 'a file of the wrong size is not the model');
  });
  const w = createModels({ dir, fetch: null, vad, models: { c: model('c') } }); assert.strictEqual(w.has('c'), true, 'outside the app the files are looked at one by one'); assert.strictEqual(w.has('nothing'), false); fs.rmSync(dir, { recursive: true, force: true });
});

test('few questions: the programs of the other AIs are looked for in the same folders, and each folder is read once', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'swd-few-')); const at = path.join(home, '.vscode', 'extensions', 'openai.chatgpt-1.2.3', 'bin', 'mac'); fs.mkdirSync(at, { recursive: true }); fs.writeFileSync(path.join(at, 'codex'), ''); const env = { PATH: '' };
  counting((n, later) => {
    const look = () => { const all = ['codex', 'grok', 'copilot', 'cursor', 'kimi', 'opencode'].map((k) => findAgent(k, { env, home, platform: 'linux', version: () => '1.2.3' })); findClaude({ env, home, platform: 'linux' }); return all; };
    const first = look(); assert.ok(/codex$/.test(first[0]), first[0]); const once = n.folders; look(); look(); assert.strictEqual(n.folders, once, `${once} folders, then none`); assert.ok(once <= 6, `${once}`);
    later(1100); look(); assert.ok(n.folders > once, 'a second later it looks again: something may have been installed');
  });
  fs.rmSync(home, { recursive: true, force: true });
});
