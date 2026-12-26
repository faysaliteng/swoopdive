'use strict';
const { test } = require('node:test'); const assert = require('node:assert'); const { createLiveLog } = require('../app/lib/live-log');
const step = (did, more = {}) => ({ at: 1, kind: 'step', did, ok: true, ...more }); const action = (text, more = {}) => ({ at: 9, kind: 'action', command: text, text, ms: null, ok: true, ...more });
test('a step stands in the log when it is done, and only once', () => {
  const log = createLiveLog(); assert.equal(log({ kind: 'started' }).kind, 'started'); assert.equal(log({ kind: 'step', now: 'Click “Count up”' }), null); assert.equal(log({ kind: 'step', next: [] }), null);
  const said = [step('Click “Count up”'), step('Click “Count up”'), step('Type 7 characters')].map(log); assert.deepEqual(said.map((e) => [e.kind, e.text, e.at]), [['action', 'Click “Count up”', 1], ['action', 'Click “Count up”', 1], ['action', 'Type 7 characters', 1]]);
  assert.deepEqual(['Click “Count up”', 'Click “Count up”', 'Type 7 characters'].map((t) => log(action(t))), [null, null, null]); assert.equal(log(action('Click “Count up”')).at, 9, 'a third one was not told yet');
});
test('a step that failed says why, and is not told twice when the answer words it another way', () => { const log = createLiveLog(); const e = log(step('Click “Pay”', { ok: false, why: 'waits for your yes', held: true })); assert.deepEqual([e.ok, e.why, e.held], [false, 'waits for your yes', true]); assert.equal(log(action('Click “Pay now”', { ok: false, why: 'x' })), null); });
test('what the engine tells only once still comes, and a new job begins anew', () => { const log = createLiveLog(); log(step('Click “A”')); assert.equal(log(action('Planned 3')).text, 'Planned 3'); log({ kind: 'started' }); assert.equal(log(action('Click “A”')).text, 'Click “A”'); assert.equal(log({ kind: 'ended', status: 'done' }).kind, 'ended'); });
