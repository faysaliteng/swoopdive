'use strict';
/** The hands of a job without an AI (src/own/hands.js): whose window the job works in, when other programs come to the front. The screen is made up. */
const test = require('node:test'); const assert = require('node:assert'); const { createHands } = require('../src/own/hands'); const { createScreen } = require('./helpers/own-screen');
/** `front`: the program in front; `opens(name)`: what an "open" of the engine does to it. */
function desk({ front = 'Notes', opens = null, usual = 'Safari' } = {}) {
  const s = createScreen({ items: [{ label: 'Go' }, { label: 'Name', kind: 'text field' }] }); const d = { s, front, opened: [] }; s.agent.native.front = async () => ({ front: { name: d.front } }); s.press = (n, x) => { if (x.action === 'open') { d.opened.push(n); if (opens) opens(n, d); else d.front = n; } if (x.action === 'click' && d.click) d.click(n); };
  d.hands = createHands({ tools: s.tools, agent: () => s.agent, allow: () => {}, platform: 'darwin', isBrowser: (f) => /Safari|Chrome/.test(f.name), files: { place: (p) => p, stat: async () => ({ isDirectory: () => false, isSymbolicLink: () => false }) }, usualApp: async () => usual, browserMs: 300 }); d.do = (x) => d.hands.do(x); return d;
}
test('own hands: another program that comes to the front does not get the clicks and letters', async () => {
  const d = desk(); assert.ok((await d.do({ kind: 'open', what: 'app', to: 'TextEdit' })).ok); d.front = 'Chat'; assert.ok((await d.do({ kind: 'type', text: 'Good morning' })).ok); assert.deepStrictEqual(d.opened, ['TextEdit', 'TextEdit'], 'brought back first'); assert.strictEqual(d.front, 'TextEdit');
  d.front = 'Chat'; assert.ok((await d.do({ kind: 'click', name: 'Go' })).ok, 'after letters it goes on where it is'); assert.strictEqual(d.opened.length, 2);
});
test('own hands: when it does not come back, nothing is clicked and the step says so', async () => {
  const d = desk({ opens: (n, x) => { if (x.opened.length === 1) x.front = n; } }); await d.do({ kind: 'open', what: 'app', to: 'TextEdit' }); d.front = 'Chat'; const n = d.s.did.length; const r = await d.do({ kind: 'click', name: 'Go' }); assert.strictEqual(r.ok, false); assert.strictEqual(r.why, '“Chat” came to the front, and “TextEdit” did not come back.'); assert.ok(!d.s.did.slice(n).some((x) => x.action === 'click'));
});
test('own hands: a click of the job may lead into another program, and there it goes on', async () => {
  const d = desk(); await d.do({ kind: 'open', what: 'app', to: 'Mail' }); d.click = () => { d.front = 'Safari'; }; await d.do({ kind: 'click', name: 'Go' }); assert.ok((await d.do({ kind: 'scroll', way: 'down' })).ok); assert.deepStrictEqual(d.opened, ['Mail']); d.front = 'Chat'; await d.do({ kind: 'copy' }); assert.deepStrictEqual(d.opened, ['Mail', 'Safari'], 'from then on that one is its window');
  d.hands.free(); d.front = 'Preview'; await d.do({ kind: 'copy' }); assert.strictEqual(d.opened.length, 2, 'where the user has led it, it stays');
});
test('own hands: a file whose program is covered at once is called once more, and not opened twice', async () => {
  const d = desk({ front: 'Chat', opens: (n, x) => { if (x.opened.length > 1) x.front = 'Safari'; } }); assert.ok((await d.do({ kind: 'open', what: 'file', to: '/x/Form.html' })).ok); assert.deepStrictEqual(d.opened, ['/x/Form.html', 'Safari']); assert.strictEqual(d.front, 'Safari');
  const e = desk({ front: 'Safari', opens: () => {} }); const t = Date.now(); await e.do({ kind: 'open', what: 'file', to: '/x/Chair.html' }); assert.deepStrictEqual(e.opened, ['/x/Chair.html'], 'the browser was there already'); assert.ok(Date.now() - t < 700, `${Date.now() - t} ms`);
  const u = desk({ usual: '', opens: () => {} }); await u.do({ kind: 'open', what: 'file', to: '/x/a.xyz' }); assert.strictEqual(u.opened.length, 1, 'a program nobody knows by name is not guessed');
});
test('own hands: a step without a number takes the key of a calculator, and not the display that shows the same', async () => {
  const k = require('./helpers/world')();
  for (const y of [60, 300]) { const w = k.screen([{ kind: 'text', label: '7', x: 700, y }, { kind: 'button', label: '7', x: 100, y: 200 }]); await w.tools.call('swoopdive_start', { task: 'Sum' }); await w.tools.call('swoopdive_steps', { steps: [{ action: 'click', name: '7' }] }); assert.deepStrictEqual(w.did.map((d) => [d[0], d[2].x, d[2].y]), [['click', 100, 200]]); await w.tools.close(); }
});
