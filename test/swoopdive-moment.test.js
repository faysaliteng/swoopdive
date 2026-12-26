'use strict';
require('./helpers/seal');
/** What stood on the screen only for a moment, and lines with a thought behind them. */
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const path = require('path');
const { createLineReader } = require('../src/hand-lines'); const { meanwhile } = require('../src/screen-words');
const read = (text) => { const r = createLineReader(); r.feed(text, true); return { did: r.steps.map((s) => (s.x != null ? `${s.button || ''}${s.x} ${s.y}` : s.name)), talk: r.odd.length }; };

test('a place with a thought behind it is that place; what the thought takes back is not clicked, and the lines after it are done', () => {
  for (const l of ['click 610 429 - the red one', 'click 610 429 — river', 'click 610 429 (the last of them)', 'click 610 429 # river', 'click (610, 429) - Lantern', 'click 610 429. It is the last.']) assert.deepStrictEqual(read(l), { did: ['610 429'], talk: 0 }, l);
  assert.deepStrictEqual(read('click 610 429 x2 - twice').did, ['610 429', '610 429']); assert.deepStrictEqual(read('right 300 200 - its menu').did, ['right300 200']);
  // Taken back. The place that the thought names is a reason, not an order: it was clicked before.
  for (const l of ['click 727 194? No — that one was seen at 260 194', 'click 727 194 - no, wait, it is at 260 194', 'click 727 194: actually the other one, 260 194', 'click 727 194? Yes']) assert.deepStrictEqual(read(`${l}\nclick 610 311`), { did: ['610 311'], talk: 1 }, l);
  // It may be taken back: nothing is clicked, and the AI hears that this line was not done.
  for (const l of ['click 727 194 - not the one at 260 194', 'click 727 194 - if it is still there', 'click 727 194 - let me look at it first']) assert.deepStrictEqual(read(l).did, [l.slice(6)], l);
  // Names that begin with numbers, and the lines that were understood before, are what they were.
  assert.deepStrictEqual(read('click 12 15 - 13 00 Meeting').did, ['12 15 - 13 00 Meeting']); assert.deepStrictEqual(read('click Save - all').did, ['Save - all']); assert.deepStrictEqual(read('click 260 194, then click 377 194').did, ['260 194', '377 194']); assert.deepStrictEqual(read('click 260 194, type abc').did, ['260 194, type abc']);
});
