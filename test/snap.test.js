'use strict';
require('./helpers/seal');
/** A snap of the fingers sets off a prepared line. The sounds are made here: a snap, a clap in a room that rings, a voice, a thud, keys. */
const test = require('node:test'); const assert = require('node:assert'); const { createSnaps } = require('../app/lib/snap'); const { createListening } = require('../src/listening'); const { readLine } = require('../src/hand-lines'); const { computer } = require('./helpers/computer');
const rest = (ms = 0) => new Promise((r) => setTimeout(r, ms));
let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed / 2147483647) * 2 - 1; };
const still = (s, a = 0.002) => Float32Array.from({ length: Math.round(s * 16000) }, () => rnd() * a);
/** Noise around `f` Hz that dies away in `ms`. */
const knock = (f, ms, loud, s = 0.4) => { let a = 0; let b = 0; const w = (2 * Math.PI * f) / 16000; const q = 0.8; const x = Float32Array.from({ length: Math.round(s * 16000) }, (_, i) => { const y = rnd() * Math.exp((-i / 16) / ms) + 2 * q * Math.cos(w) * a - q * q * b; b = a; a = y; return y; }); const top = Math.max(...x.map(Math.abs)); return x.map((v) => (v / top) * loud + rnd() * 0.002); };
const voice = (s) => Float32Array.from({ length: Math.round(s * 16000) }, (_, i) => { const t = i / 16000; const env = 0.5 + 0.5 * Math.sin(2 * Math.PI * 4 * t); let v = 0; for (let k = 1; k < 20; k++) v += Math.sin(2 * Math.PI * 130 * k * t) / k; return v * 0.12 * env + rnd() * 0.002; });
const heard = (...parts) => { const hits = []; const s = createSnaps({ emit: (e) => hits.push(e.at) }); const all = [].concat(...parts.map((p) => [...p])); for (let i = 0; i < all.length; i += 1000) s.hear(Float32Array.from(all.slice(i, i + 1000))); return hits; };

test('a snap and a clap are heard once each, soon and at the right place; a voice, a thud and keys are none', () => {
  const one = heard(still(1), knock(2800, 6, 0.3), still(0.5)); assert.strictEqual(one.length, 1, 'a snap'); assert.ok(Math.abs(one[0] - 1) < 0.03, String(one[0]));
  assert.strictEqual(heard(still(1), knock(2200, 25, 0.8, 0.6), still(0.5)).length, 1, 'a clap in a room'); assert.strictEqual(heard(still(1), knock(2800, 6, 0.3), still(1), knock(2800, 6, 0.3), still(1)).length, 2, 'two');
  assert.deepStrictEqual(heard(still(0.5), voice(3), still(0.5)), [], 'a voice'); assert.deepStrictEqual(heard(still(1), knock(150, 30, 0.8), still(0.5)), [], 'a thud'); assert.deepStrictEqual(heard(still(1), knock(3000, 5, 0.012), still(0.5)), [], 'too soft'); assert.deepStrictEqual(heard(still(4)), [], 'a quiet room'); assert.deepStrictEqual(heard(still(4, 0.1)), [], 'a loud fan');
  const keys = []; for (let i = 0; i < 12; i++) keys.push(knock(3000, 4, 0.05, 0.13)); assert.ok(heard(still(1), ...keys, still(0.5)).length <= 1, 'keys come in rows');
});

test('a snap is told while it still counts: within a fifth of a second', () => {
  const s = createSnaps({ emit: () => { at = n; } }); let at = 0; let n = 0; const x = [...still(1), ...knock(2800, 6, 0.3), ...still(1)]; for (; n < x.length && !at; n += 160) s.hear(Float32Array.from(x.slice(n, n + 160))); assert.ok(at > 16000 && at - 16000 < 0.2 * 16000, `${(at - 16000) / 16} ms`);
});

test('the line: when snap, when I snap my fingers, when clap always', () => {
  for (const t of ['when snap: click Send', 'when I snap my fingers: click Send', 'when clap: click Send', 'when I clap my hands: click Send', 'when I hear a snap: click Send', 'when you hear a clap: click Send', 'when the user snaps their fingers: click Send']) { const x = readLine(t); assert.ok(x && x.when && x.when.snap, t); assert.strictEqual(x.when.left, 1, t); assert.strictEqual(x.when.quick, false, `${t}: a click is no reflex, it may send`); assert.strictEqual(x.steps.length, 0, t); assert.strictEqual(x.when.steps[0].name, 'Send', t); }
  assert.strictEqual(readLine('when snap always: key right').when.left, 1000); assert.strictEqual(readLine('when snap always: key right').when.quick, true); assert.strictEqual(readLine('when snap x3: key right').when.left, 3); assert.ok(readLine('when heard snap: click Send').when.any, 'the word is no snap'); assert.ok(!readLine('when sound: click Send').when.snap); assert.strictEqual(readLine('when snap click Send').when.snap, true);
});

const ears = (o = {}) => { const x = { on: 0, off: 0, ear: 0 }; x.ears = { able: () => true, start: async () => { x.ear++; return { ok: true }; }, stop: async () => {}, snaps: { start: async (e) => { x.e = e; if (o.no) return { ok: false, error: o.no }; x.on++; return { ok: true }; }, stop: async () => { x.off++; } } }; return x; };
test('a prepared line: the microphone opens for it, the snap does it once, then the microphone is off again; the sound of the computer is left alone', async () => {
  const x = ears(); const did = []; let typed = false; const l = createListening({ ear: x.ears, pressed: async () => typed, act: async (r) => { did.push(r.says); return { ok: true }; } });
  assert.strictEqual(l.rule({ id: 'a', snap: true, says: 'click Send' }), ''); assert.ok(l.on(), 'it waits from the first moment'); assert.ok(!l.hears()); await rest(5); assert.deepStrictEqual([x.on, x.ear], [1, 0]);
  typed = true; await x.e.onSnap({}); assert.deepStrictEqual(did, [], 'a key was pressed at that moment: no snap'); typed = false; let woke = false; l.next(5000).then(() => { woke = true; }); await x.e.onSnap({}); await rest(5); assert.deepStrictEqual(did, ['click Send']); assert.ok(woke); assert.strictEqual(l.wentOff().length, 1);
  await x.e.onSnap({}); await rest(5); assert.strictEqual(did.length, 1, 'once'); assert.strictEqual(x.off, 1, 'nobody waits: it is off'); assert.ok(!l.on());
  l.rule({ id: 'b', snap: true, left: 1000, says: 'key right' }); await rest(5); for (let i = 0; i < 3; i++) await x.e.onSnap({}); await rest(5); assert.strictEqual(did.length, 4); assert.strictEqual(x.off, 1); l.drop(); await rest(5); assert.strictEqual(x.off, 2); l.rule({ id: 'c', snap: true, says: 'key left' }); await rest(5); await l.stop(); await rest(5); assert.strictEqual(x.off, 3, 'the end of the job turns it off');
});

test('a microphone that cannot be opened is told, and nobody waits for ever', async () => {
  const x = ears({ no: 'macOS does not let SwoopDive use the microphone' }); const l = createListening({ ear: x.ears }); l.rule({ id: 'a', snap: true, says: 'click Send' }); let woke = false; l.next(5000).then(() => { woke = true; }); await rest(5); assert.ok(woke); assert.ok(!l.on()); const [n] = l.wentOff(); assert.ok(!n.ok); assert.match(n.why, /cannot be heard: macOS does not let/);
  assert.match(createListening({ ear: { able: () => true } }).rule({ id: 'a', snap: true, says: 'x' }), /only in the SwoopDive app/);
});

test('a key pressed by hand is told from one that our own hands pressed', async () => {
  const at = async (a) => computer({ native: { activity: async () => a } }).loop.byHand(); assert.strictEqual(await at({ keyIdleMs: 200, clickIdleMs: 9000, sincePostMs: 90000 }), true); assert.strictEqual(await at({ keyIdleMs: 200, clickIdleMs: 9000, sincePostMs: 195 }), false); assert.strictEqual(await at({ keyIdleMs: 5000, clickIdleMs: 9000, sincePostMs: 90000 }), false); assert.strictEqual(await at({ keyIdleMs: 5000, clickIdleMs: 230 }), true);
});

/** A whole job: what the AI writes is made up, the hands say what they did. */
const { createChatDriver } = require('../src/chat-driver'); const { createLiveList } = require('../src/early');
function job(answers, o = {}) {
  const x = { asked: [], done: [], e: null, ear: 0 }; const enc = new TextEncoder(); const fetchFn = async (u, q) => { x.asked.push(JSON.stringify(JSON.parse(q.body).messages.slice(-1))); const text = answers[x.asked.length - 1] || 'stop There is no more.'; return new Response(new ReadableStream({ async start(c) { for (const p of text.match(/[\s\S]{1,9}/g)) { c.enqueue(enc.encode(`data: ${JSON.stringify({ choices: [{ delta: { content: p } }] })}\n\n`)); await rest(1); } c.enqueue(enc.encode('data: [DONE]\n\n')); c.close(); } }), { status: 200, headers: { 'content-type': 'text/event-stream' } }); };
  const shown = (said) => ({ content: [{ type: 'text', text: said }], screen: `Screen ${x.done.length + 1}, all of it:\n"${x.done.length ? 'Sent' : 'Send'}" button 5,5`, whole: true, rich: true });
  const begin = () => { const list = createLiveList({}); const did = (async () => { for (let i = 0; ; i++) { const s = await list.at(i); if (s === undefined) break; list.start(i); await rest(2); x.done.push(s.name || s.combo || s.action); } return shown('1 step done.'); })(); return { push: (s) => list.push(s), end: () => { list.end(); return did; }, drop: () => list.end(), begun: () => list.begun, past: async () => true, get length() { return list.length; } }; };
  const tools = { call: async (name, a) => (name === 'swoopdive_finish' ? { content: [{ type: 'text', text: `Job ended (done): ${a.say || a.result} [1 actions, 1.0 s]` }] } : shown('Started.')), begin, moment: async () => '' };
  const snaps = { start: async (e) => { x.e = e; return { ok: true }; }, stop: async () => {} }; const ears = { able: () => false, start: async () => { x.ear++; return { ok: false, error: 'there is no speech model' }; }, stop: async () => {}, snaps }; const d = createChatDriver({ baseUrl: 'https://ai.example.org/v1', apiKey: 'svc_0123456789', model: 'm', tools: () => tools, fetchFn, retryMs: 1, hands: 'lines' });
  x.run = d.run({ task: 'Wait until I snap my fingers, then send this mail', ears }); x.stop = () => d.stop(); return x;
}
for (const first of ['listen\nwhen snap: click Send', 'when snap: click Send\nlisten', 'when snap: click Send']) test(`a whole job waits for the snap and needs no speech model: ${JSON.stringify(first)}`, async () => {
  const x = job([`${first}\n`, 'done Sent | It is sent.\n']); for (let i = 0; i < 200 && !x.e; i++) await rest(5); assert.ok(x.e, 'the microphone is open'); await rest(80); assert.deepStrictEqual(x.done, []); assert.strictEqual(x.asked.length, 1, `the AI is left alone: ${x.asked[1]}`);
  const t0 = Date.now(); await x.e.onSnap({}); for (let i = 0; i < 200 && !x.done.length; i++) await rest(2); assert.deepStrictEqual(x.done, ['Send']); assert.ok(Date.now() - t0 < 300, `${Date.now() - t0} ms`); const r = await x.run; assert.strictEqual(r.status, 'done', JSON.stringify(r).slice(0, 300)); assert.ok(!/speech model|no action line/.test(x.asked.join('')), 'nobody speaks of a speech model');
});
