'use strict';
require('./helpers/seal');
/**
 * A program that plays has eyes and a hand of its own (src/plays.js). They must not wait while the loop has the whole screen read: that takes half a second and more, and a game goes on meanwhile.
 * What acts keeps its order, though: nothing is pressed before the look that was asked for first is over, and no look is taken in the middle of a press.
 */
const test = require('node:test'); const assert = require('node:assert'); const { EventEmitter } = require('node:events');
const { createHelperClient } = require('../src/helper-client');
/** A helper that answers only when it is told to. `lost`: it leaves the numbers out, as a very old one did. */
function made({ lost = false, ...o } = {}) {
  const got = []; let out = null; let started = 0;
  const spawnFn = () => { started++; const c = new EventEmitter(); c.stdin = new EventEmitter(); c.stdin.write = (l) => { if (l.trim()) got.push(JSON.parse(l)); return true; }; c.stdin.end = () => {}; c.stdout = new EventEmitter(); c.stderr = new EventEmitter(); c.kill = () => {}; out = c.stdout; return c; };
  const h = createHelperClient({ platform: 'darwin', binPath: '/made/up', spawnFn, ...o });
  const answer = (cmd, more = {}) => { const i = got.findIndex((g) => g.cmd === cmd && !g.done); assert.ok(i >= 0, `${cmd} was not sent: ${got.map((g) => g.cmd)}`); got[i].done = true; out.emit('data', `${JSON.stringify({ ok: true, ...(lost ? {} : { id: got[i].id }), cmd, ...more })}\n`); };
  return { h, answer, sent: () => got.map((g) => g.cmd), open: () => got.filter((g) => !g.done).map((g) => g.cmd), started: () => started };
}
const soon = () => new Promise((r) => setImmediate(r));

test('the eyes and the hand of a program go on while the whole screen is read', async () => {
  const { h, answer, open } = made(); const tree = h.call('ax_tree'); const eyes = h.call('eyes', { after: 1 }); const hand = h.call('hand', { do: 'move', x: 1, y: 2 });
  assert.deepStrictEqual(open(), ['ax_tree', 'eyes', 'hand']); answer('hand', { at: 7 }); assert.strictEqual((await hand).at, 7); answer('eyes', { frame: 2 }); assert.strictEqual((await eyes).frame, 2);
  const again = h.call('eyes', { after: 2 }); answer('eyes', { frame: 3 }); assert.strictEqual((await again).frame, 3); answer('ax_tree', { nodes: [1] }); assert.deepStrictEqual((await tree).nodes, [1]);
});

test('each answer goes to the one who asked, whatever comes first', async () => {
  const { h, answer } = made(); const all = [h.call('ax_tree'), h.call('eyes'), h.call('ocr', { aside: true, part: {} }), h.call('hand', { do: 'off' })];
  for (const c of ['ocr', 'hand', 'eyes', 'ax_tree']) answer(c); assert.deepStrictEqual((await Promise.all(all)).map((r) => r.cmd), ['ax_tree', 'eyes', 'ocr', 'hand']);
});

test('what acts keeps its order: a click waits for the look before it, a look for the click before it, and hands follow one another', async () => {
  const { h, answer, open } = made(); const all = [h.call('ax_tree'), h.call('click', { x: 1, y: 1 }), h.call('ax_tree'), h.call('hand', { do: 'down', x: 1, y: 1 })];
  assert.deepStrictEqual(open(), ['ax_tree']); answer('ax_tree'); await soon(); assert.deepStrictEqual(open(), ['click'], 'the look and the hand wait for the click'); answer('click'); await soon(); assert.deepStrictEqual(open(), ['ax_tree', 'hand']);
  const up = h.call('hand', { do: 'up', x: 1, y: 1 }); await soon(); assert.deepStrictEqual(open(), ['ax_tree', 'hand'], 'the button does not come up before it went down'); answer('hand'); await soon(); assert.deepStrictEqual(open(), ['ax_tree', 'hand']); answer('hand'); answer('ax_tree'); await Promise.all([...all, up]);
});

test('a hand that was asked for after a click does not go past it, and the next look does not go past the hand\'s click either', async () => {
  const { h, answer, open } = made(); const all = [h.call('click', { x: 1, y: 1 }), h.call('hand', { do: 'off' }), h.call('eyes')]; assert.deepStrictEqual(open(), ['click', 'eyes']); answer('eyes'); answer('click'); await soon(); assert.deepStrictEqual(open(), ['hand']); answer('hand'); await Promise.all(all);
});

test('a helper that does one thing after the other gets one thing at a time (Linux), and one that leaves the numbers out is understood', async () => {
  const one = made({ lanes: false }); const all = [one.h.call('ax_tree'), one.h.call('eyes'), one.h.call('hand', { do: 'off' })]; assert.deepStrictEqual(one.open(), ['ax_tree']); for (const c of ['ax_tree', 'eyes', 'hand']) { one.answer(c); await soon(); } await Promise.all(all);
  const old = made({ lost: true }); const p = old.h.call('front'); old.answer('front'); assert.strictEqual((await p).cmd, 'front');
});

test('when the helper ends, everyone who waits is told, and the next one starts a new one', async () => {
  const { h, answer, started } = made(); const all = [h.call('ax_tree'), h.call('eyes'), h.call('hand', { do: 'off' })].map((p) => p.then(() => 'answered', (e) => e.transport ? 'told' : String(e))); h.stop(); assert.deepStrictEqual(await Promise.all(all), ['told', 'told', 'told']);
  const p = h.call('front'); answer('front'); await p; assert.strictEqual(started(), 2);
});
