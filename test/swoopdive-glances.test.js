'use strict';
/** The second pair of eyes: a quick AI looks along, several looks under way at once, and what it sees calls for the line that was made ready for it. */
require('./helpers/seal');
const test = require('node:test'); const assert = require('node:assert'); const { createGlances, askFor, numbers } = require('../src/glances'); const { readLine } = require('../src/hand-lines'); const { createClaudeLines } = require('../src/claude-lines');
const { EventEmitter } = require('events'); const { PassThrough } = require('stream');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** A screen on which things happen by the clock; the quick AI needs `late` ms for its answer. */
const film = ({ shows = () => '0', stands = () => [], late = 60, ...more }) => {
  const t0 = Date.now(); const did = []; const talks = []; let id = 0; const at = () => Date.now() - t0;
  const g = createGlances({ every: 20, open: (rules) => { const k = { rules, closed: false, asked: 0 }; talks.push(k); return { ask: async (jpeg) => { k.asked++; await sleep(late); return jpeg; }, close() { k.closed = true; } }; }, look: async () => ({ jpeg: String(shows(at())), id: ++id }), reads: async () => stands(at()), act: async (r) => { did.push([r.id, at()]); return { ok: true }; }, ...more }); return { g, did, talks, at };
};
const between = (t, a, b) => t >= a && t < b;

test('glances: the numbers of an answer', () => { assert.deepStrictEqual(numbers('2', 3), [2]); assert.deepStrictEqual(numbers('1, 3', 3), [1, 3]); assert.deepStrictEqual(numbers('0', 3), []); assert.deepStrictEqual(numbers('0.', 3), []); assert.strictEqual(numbers('I see nothing', 3), null); assert.strictEqual(numbers('7', 3), null); });
test('glances: a thing that comes calls for its line once, however long it stays, and again when it comes anew', async () => {
  const { g, did, talks } = film({ shows: (t) => (between(t, 500, 900) || between(t, 1500, 1800) ? '2' : '0') }); g.rule({ id: 'a', seen: 'a red lamp', left: 1000 }); g.rule({ id: 'b', seen: 'a green lamp', left: 1000 }); await sleep(2100); g.stop();
  assert.deepStrictEqual(did.map((d) => d[0]), ['b', 'b']); assert.ok(did[0][1] >= 500 && did[0][1] < 800, String(did[0][1])); const late = g.wentOff().map((x) => x.late); assert.ok(late.length === 2 && late.every((x) => x >= 50 && x < 250), `how long the look took is told: ${late}`); assert.ok(did[1][1] >= 1500 && did[1][1] < 1800); assert.ok(talks.length <= 3 && talks.every((k) => k.rules === talks[0].rules && k.closed), 'the lines came together, so they are told once'); assert.match(talks[0].rules, /1 {2}a red lamp\n2 {2}a green lamp/);
});
test('glances: with a sign the thing is made out beforehand and done when the sign comes, the first with the first', async () => {
  const w = (x) => ({ x, y: 60, w: 80, h: 20 }); const { g, did } = film({ shows: (t) => (between(t, 500, 1000) ? '1' : between(t, 1000, 1500) ? '1 2' : '0'), stands: (t) => [...(between(t, 1100, 1400) ? [w(300)] : []), ...(between(t, 1300, 1700) ? [w(500)] : [])] });
  for (const [id, seen] of [['a', 'the lid opens'], ['b', 'the light goes out']]) g.rule({ id, seen, at: 'Now', left: 1000, region: { x: 0, y: 0, w: 1000, h: 400 } }); await sleep(1900); g.stop();
  assert.deepStrictEqual(did.map((d) => d[0]), ['a', 'b']); assert.ok(did[0][1] >= 1100 && did[0][1] < 1200, `at the sign: ${did[0][1]}`); assert.ok(did[1][1] >= 1300 && did[1][1] < 1420, `at its own sign: ${did[1][1]}`);
});
test('glances: a sign that came first still counts while it stands there, and none counts twice', async () => {
  const { g, did } = film({ late: 200, shows: (t) => (between(t, 500, 900) ? '1' : '0'), stands: (t) => (between(t, 450, 1200) ? [{ x: 300, y: 60, w: 80, h: 20 }] : []) }); g.rule({ id: 'a', seen: 'the lid opens', at: 'Now', left: 5, region: { x: 0, y: 0, w: 1000, h: 400 } }); await sleep(1500); g.stop();
  assert.strictEqual(did.length, 1); assert.ok(did[0][1] < 1000, String(did[0][1]));
});
test('glances: a line for once is done once, and what has gone wrong with the quick AI is told', async () => {
  const { g, did } = film({ shows: (t) => (Math.floor(t / 500) % 2 ? '1' : '0') }); g.rule({ id: 'a', seen: 'a lamp', left: 1 }); await sleep(1800); assert.strictEqual(did.length, 1); assert.strictEqual(g.wentOff()[0].over, true); assert.strictEqual(g.on(), false, 'nothing is looked for any more');
  const bad = createGlances({ every: 5, open: () => ({ ask: async () => { throw new Error('the limit is reached'); }, close() {} }), look: async () => ({ jpeg: 'x', id: Math.random() }), act: async () => ({ ok: true }) }); bad.rule({ id: 'a', seen: 'a lamp', left: 1 }); await sleep(2200); assert.strictEqual(bad.able(), false); assert.match(bad.lost(), /limit is reached/);
});
test('glances: the line', () => {
  const x = readLine('when seen the gate opens in 100 200 > 700 500 at "Now" always: key g'); assert.deepStrictEqual([x.when.seen, x.when.area, x.when.at, x.when.left, x.when.quick], ['the gate opens', [100, 200, 700, 500], 'Now', 1000, true]); assert.strictEqual(x.steps[0].when, 'armed');
  assert.strictEqual(readLine('when seen a train at "Go" in 1 2 300 400 x3: click Stop').when.left, 3); assert.strictEqual(readLine('when seen a train'), null); assert.match(askFor([{ seen: 'a train', at: 'Go' }]), /1 {2}a train \(also when it is just beginning\)/);
});
test('glances: the official program is asked in a talk of its own, one picture after the other', async () => {
  const sent = []; const c = Object.assign(new EventEmitter(), { stdin: new PassThrough(), stdout: new PassThrough(), stderr: new PassThrough(), kill() {} }); let rules = '';
  const say = (o) => c.stdout.write(`${JSON.stringify(o)}\n`); c.stdin.on('data', (d) => { for (const l of String(d).split('\n').filter(Boolean)) { sent.push(JSON.parse(l)); const n = sent.length; say({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: String(n) } } }); say({ type: 'stream_event', event: { type: 'message_stop' } }); setTimeout(() => say({ type: 'result', subtype: 'success', result: String(n) }), 40); } });
  const k = createClaudeLines({ command: 'claude', tools: () => null, spawnFn: () => c, open: (o) => { rules = o.rules; return c; } }).glance('You are the eyes'); const t = Date.now(); assert.strictEqual(await k.ask('QUJD'), '1'); assert.ok(Date.now() - t < 35, 'not a moment longer than the answer takes'); await k.rest(); assert.ok(Date.now() - t >= 35); assert.strictEqual(await k.ask('QUJE'), '2'); assert.strictEqual(rules, 'You are the eyes'); assert.strictEqual(sent[1].message.content[0].source.data, 'QUJE'); k.close();
});
