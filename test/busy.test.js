'use strict';
require('./helpers/seal');
/** A computer that is very busy: the hands answer too late a few times. The next job waits for them instead of failing at once. */
const test = require('node:test'); const assert = require('node:assert'); const { EventEmitter } = require('events');
const { createHelperClient } = require('../src/helper-client'); const { createWatcher } = require('../src/watch');

function made({ restMs }) {
  let mute = true; let started = 0;
  const helper = createHelperClient({ platform: 'darwin', binPath: '/made/up', restMs, spawnFn: () => {
    started++; const c = new EventEmitter(); c.stdout = new EventEmitter(); c.stderr = new EventEmitter(); c.kill = () => {}; c.stdin = Object.assign(new EventEmitter(), { end() {}, write(l) { const q = JSON.parse(l); if (!mute) setImmediate(() => c.stdout.emit('data', `${JSON.stringify({ id: q.id, ok: true, cmd: q.cmd })}\n`)); return true; } }); return c;
  } });
  return { helper, started: () => started, wake: () => { mute = false; } };
}
test('three late answers in a minute: the hands rest for a moment, and a job that begins meanwhile waits for them', async () => {
  const m = made({ restMs: 700 }); for (let i = 0; i < 3; i++) await assert.rejects(m.helper.call('diary', {}, { timeoutMs: 500 }), /timed out/);
  assert.strictEqual(m.helper.available(), false); await assert.rejects(m.helper.call('diary'), /disabled after repeated failures/); m.wake();
  const w = createWatcher({ native: { watchStart: (a) => m.helper.call('watch_start', a) } }); const t0 = Date.now(); const r = await w.start({}); assert.ok(r.ok, JSON.stringify(r)); assert.ok(Date.now() - t0 > 250 && Date.now() - t0 < 4000); assert.strictEqual(m.started(), 4);
});
test('another error of the eyes is told at once, and a busy computer in plain words', async () => {
  const w = createWatcher({ native: { watchStart: async () => { throw Object.assign(new Error('-3801'), { code: 'error' }); } } }); const t0 = Date.now(); assert.strictEqual((await w.start({})).ok, false); assert.ok(Date.now() - t0 < 300);
});
test('a helper that the system ends or that is not there is told as that, not as a busy computer', () => {
  const { streamError } = require('../src/live-loop'); const said = (t) => streamError(t).message;
  for (const t of ['helper exited (null, SIGKILL)', 'helper disabled after repeated failures (exit null SIGKILL)', 'helper disabled after repeated failures (exit 1)', 'helper disabled after repeated failures (spawn EACCES)', 'helper did not start: spawn ENOENT', 'helper binary not found']) { assert.match(said(t), /helper, the small program/, t); assert.doesNotMatch(said(t), /busy/, t); }
  for (const t of ['helper disabled after repeated failures (watch_start timed out after 8000 ms)', 'watch_start timed out after 8000 ms']) assert.match(said(t), /very busy just now/, t);
  assert.match(said('-3801'), /does not let SwoopDive see the screen/); assert.match(said('no display'), /did not start: no display/);
});
test('a helper that holds a button or a key down is not killed at once: its input ends, it lets go, and only then it may go', async () => {
  for (const platform of ['darwin', 'win32']) for (const [sent, waits] of [[[], false], [[{ do: 'down', x: 1, y: 1 }], true], [[{ do: 'down', x: 1, y: 1 }, { do: 'up' }], false], [[{ do: 'keydown', key: 'w' }, { do: 'keydown', key: 'd' }, { do: 'keyup', key: 'w' }], true], [[{ do: 'keydown', key: 'w' }, { do: 'off' }], false]]) {
    const did = []; const h = createHelperClient({ platform, platforms: [platform], binPath: '/made/up', spawnFn: () => { const c = new EventEmitter(); c.stdout = new EventEmitter(); c.stderr = new EventEmitter(); c.kill = () => { did.push('killed'); }; c.stdin = Object.assign(new EventEmitter(), { end() { did.push('input ends'); }, write(l) { const q = JSON.parse(l); setImmediate(() => c.stdout.emit('data', `${JSON.stringify({ id: q.id, ok: true })}\n`)); } }); return c; } });
    await h.call('diary'); for (const q of sent) await h.call('hand', q); h.stop(); assert.deepStrictEqual(did, waits ? ['input ends'] : ['input ends', 'killed'], `${platform} ${JSON.stringify(sent)}`); if (waits) { await new Promise((r) => { setTimeout(r, 850); }); assert.deepStrictEqual(did, ['input ends', 'killed'], 'one that does not go by itself is ended after all'); }
  }
});
