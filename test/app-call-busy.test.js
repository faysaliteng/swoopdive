'use strict';
require('./helpers/seal');
/**
 * A call on a computer that is busy: its first look at the window is read only in part, and the next one gives every button another number. The real hands (app/lib/hands.js) and the real look (src/grounding.js) on a program
 * for chats that is made up; nobody is called. What is pressed must come from the look in which it was chosen, and a call that is on already must be seen before anything is pressed.
 */
const { test, describe } = require('node:test'); const assert = require('node:assert'); const { createHands } = require('../app/lib/hands'); const { createSwoopDive } = require('../src/grounding'); const core = require('..');
const quick = (ms) => new Promise((r) => { setTimeout(r, Math.min(ms, 10)); });
/** `late`: what a busy computer reads only when it has more time; `on`: a call with somebody is on; `comes`: the window of a new call comes so long after the press, in the time of the test. */
function program({ heads = ['Video call', 'Voice call'], late = () => false, busy = false, on = false, bar = [], comes = 0 } = {}) {
  const x = { pressed: [], looks: 0, clock: 0, call: on ? 'Ben' : '' }; let due = 0;
  const N = (i, p, role, title, px, y, w, h, d = 1) => ({ i, p, role, title, x: px, y, w, h, d, enabled: true, actions: /Button|Cell/.test(role) ? ['Press'] : [], value: role === 'AXStaticText' ? title : '' });
  const tree = () => { if (due && x.clock >= due) { x.call = 'Anna'; due = 0; } const l = [N(0, -1, 'AXWindow', 'WhatsApp', 0, 0, 1200, 800, 0), N(1, 0, 'AXGroup', '', 0, 0, 340, 800), ...bar.map((t, k) => N(40 + k, 0, 'AXButton', t, 1060 + 46 * k, 0, 46, 32)), N(2, 0, 'AXStaticText', 'Anna', 420, 60, 200, 30), ...heads.map((t, k) => N(10 + k, 0, 'AXButton', t, 800 + 50 * k, 60, 40, 30)), N(5, 0, 'AXTextArea', 'Message', 420, 760, 600, 30), N(6, 1, 'AXGroup', '', 0, 50, 340, 40, 2), N(7, 6, 'AXButton', 'New chat', 280, 60, 40, 30, 3), N(8, 1, 'AXCell', 'Ben', 0, 120, 320, 68, 3)];
    if (x.call) l.push(N(30, 0, 'AXStaticText', x.call === 'Ben' ? '1:05' : 'Ringing…', 500, 300, 100, 20, 3), N(31, 0, 'AXButton', 'End call', 560, 600, 60, 40, 3)); return l; };
  const native = { tree: async ({ budgetMs }) => { x.looks++; const all = tree(); const part = busy && budgetMs < 3000; return { ok: true, snap: 's', nodes: part ? all.filter((n) => !late(n)) : all, timedOut: part, app: { name: 'WhatsApp', pid: 1 }, focusedWindow: 'WhatsApp' }; }, clickAt: async () => {}, activate: async () => ({ ok: true }), type: async () => {}, key: async () => {},
    node: async ({ index, action }) => { const n = tree().find((z) => z.i === index); if (action === 'press') { x.pressed.push(n.title); if (heads.includes(n.title) && !x.call) due = x.clock + comes || 1; } return { ok: true, node: n }; } };
  const dive = createSwoopDive({ native }); x.hands = createHands({ core, make: () => ({ see: dive.see, act: dive.act, native, close: async () => {} }), sleep: (ms) => { x.clock += ms; return quick(0); }, now: () => x.clock, launch: async () => {} });
  x.call1 = (o = {}) => x.hands.call({ app: 'WhatsApp', page: '' }, { name: 'Anna' }, { start: true, ...o }); return x;
}
describe('the button, the look for a call that is on, and the press come from one look', () => {
  const LATE = { 'a button far above': (n) => n.i === 7, 'the list at the left': (n) => n.i === 7 || n.i === 8, 'the button for the video call': (n) => n.i === 10, 'both buttons': (n) => n.i === 10 || n.i === 11, 'the headline': (n) => n.i === 2 };
  for (const [what, late] of Object.entries(LATE)) for (const heads of [['Video call', 'Voice call'], ['Voice call', 'Video call'], ['Videoanruf', 'Sprachanruf'], ['Appel vidéo', 'Appel vocal']]) test(`${what} is read late, ${heads.join(' before ')}: the voice call is pressed`, async () => { const x = program({ heads, late, busy: true }); const r = await x.call1(); assert.deepStrictEqual(x.pressed.filter((p) => p !== 'Ben'), [heads.find((h) => !/vid/i.test(h))]); assert.ok(r.ok, r.why); });
  for (const [what, late] of Object.entries({ 'the call and the buttons': (n) => n.d === 3 || n.i === 10 || n.i === 11, 'only the call': (n) => n.i >= 30 && n.i < 40 })) test(`a call with somebody else is on, and ${what} are read late: nothing is pressed`, async () => { const x = program({ late, busy: true, on: true }); const r = await x.call1(); assert.deepStrictEqual([x.pressed, r.ok, r.busy], [[], false, true]); });
  test('on a calm computer there is no further look before the press, so it is as fast as before', async () => { const x = program({}); await x.call1(); assert.deepStrictEqual(x.pressed, ['Voice call']); assert.ok(x.looks <= 2, `${x.looks} looks`); });
});
describe('a button that says no more than "Call"', () => {
  for (const comes of [100, 1500, 3000, 5000, 7000]) test(`the window of the call comes ${comes} ms after the press: it has been called`, async () => { const x = program({ heads: ['Call'], comes }); const r = await x.call1(); assert.deepStrictEqual([r.ok, !!r.unsure, x.pressed], [true, false, ['Call']]); assert.ok(x.clock < comes + 1500, 'and it goes on as soon as it is there'); });
  test('nothing comes: then nobody claims that it rings', async () => { const x = program({ heads: ['Call'], comes: 1e9 }); const r = await x.call1(); assert.strictEqual(r.unsure, true); });
  test('a stop meanwhile is heard at once', async () => { const x = program({ heads: ['Call'], comes: 1e9 }); const r = await x.call1({ gone: () => x.pressed.length > 0 && x.clock > 600 }); assert.strictEqual(r.ok, false); assert.ok(r.pressed); assert.ok(x.clock < 1200, `${x.clock}`); });
});
