'use strict';
/** While it works, and after its own answers, only the voice it was taught counts: not another one in the room, and of a sentence in which two speak only the user's part. All sound is made here, none is played. */
require('./helpers/seal');
const test = require('node:test'); const assert = require('node:assert'); const { createOwnVoice } = require('../app/lib/own-voice'); const { createEars } = require('../app/lib/ears');
const RATE = 16000; const calm = () => new Promise((r) => setImmediate(r));
/** Two "voices": the user's sound is 0.5 everywhere, the other one's -0.5. The row of a sound turns with their share in it. */
const who = (s) => { let n = 0; let q = 0; for (const x of s) if (x) { n += x > 0 ? 1 : -1; q++; } const w = ((1 - (q ? n / q : 0)) / 2) * 1.6; return [Math.cos(w), Math.sin(w)]; };
const fill = (...parts) => { const out = new Float32Array(Math.round(parts.reduce((n, [s]) => n + s, 0) * RATE)); let i = 0; for (const [s, x] of parts) { const e = i + Math.round(s * RATE); out.fill(x, i, e); i = e; } return out; };
const ME = 0.5; const HER = -0.5;
test('own voice: without the name more is asked for than with it, once it is known how the user usually sounds', () => {
  const o = createOwnVoice({ rate: RATE, who }); assert.ok(o.is([0, 1]), 'nobody was taught: everybody counts'); o.set([1, 0]); const near = [0.45, Math.sqrt(1 - 0.45 ** 2)];
  assert.ok(!o.is(near), 'not known yet how they usually sound: rather strict'); for (let i = 0; i < 6; i++) assert.ok(o.is([0.9, Math.sqrt(1 - 0.81)], true)); assert.ok(!o.is(near), 'alike, but not enough without the name'); assert.ok(o.is(near, true), 'with the name it is let in'); assert.ok(o.is([0.7, Math.sqrt(1 - 0.49)])); assert.ok(!o.is(null), 'too short to tell');
});
test('own voice: the sentences it was learned by tell how the user usually sounds, so a voice that is like theirs stays out from the first word on; a short sentence is measured less strictly', () => {
  const o = createOwnVoice({ rate: RATE, who }); const like = (x) => [x, Math.sqrt(1 - x * x)]; o.set([1, 0], 0.93); assert.ok(!o.is(like(0.61)), 'a sister'); assert.ok(o.is(like(0.72))); assert.ok(!o.is(like(0.57), false, true)); assert.ok(o.is(like(0.61), false, true)); assert.ok(o.is(like(0.4), true), 'the name lets it in');
  o.set([1, 0], 0.7); assert.ok(o.is(like(0.45)), 'whose voice varies more is still heard'); assert.ok(!o.is(like(0.35)));
});
test('own voice: of a sentence in which two speak the part of the other one is found, and nothing of the user\'s', () => {
  const o = createOwnVoice({ rate: RATE, who }); o.set([1, 0]); const s = fill([3, ME], [3, HER], [3, ME]); const l = o.others(s); assert.strictEqual(l.length, 1); assert.ok(l[0][0] >= 3 * RATE && l[0][1] <= 6 * RATE, JSON.stringify(l)); assert.ok(l[0][1] - l[0][0] >= 1.5 * RATE);
  assert.deepStrictEqual(o.others(fill([6, ME])), []); assert.deepStrictEqual(o.others(fill([6, HER])), [], 'a sentence of somebody else is left to the check of the whole');
});
function room() {
  const x = { got: [], at: 0 }; let quiet = 9; const vad = { accept(f) { quiet = Math.abs(f[9]) > 0.1 ? 0 : quiet + 1; return quiet < 3; }, reset() {} };
  /** The writer writes one word for each second of a voice that it gets. */
  const write = async (w) => { const c = { me: 0, her: 0 }; for (const v of w) if (v > 0.1) c.me++; else if (v < -0.1) c.her++; return [...Array(Math.round(c.me / RATE)).fill('mine'), ...Array(Math.round(c.her / RATE)).fill('hers')].join(' '); };
  x.ears = createEars({ platform: 'darwin', clock: () => x.at / 16, emit: (e) => x.got.push(e), vad, write, who }); x.ears.owner([1, 0]);
  x.play = async (...parts) => { const s = fill(...parts); for (let i = 0; i + 512 <= s.length; i += 512) { x.at += 512; x.ears.hear(s.slice(i, i + 512)); await calm(); if (x.got.some((e) => e.kind === 'final')) return x; } return x; }; return x;
}
test('own voice: people who talk on after an answer of the app are never taken for the user, not even after a minute without a pause', async () => {
  const x = room(); x.ears.begin('tap', 'n1', 8000); await x.play([63, HER], [3, 0]); const end = x.got.find((e) => e.kind === 'final'); assert.ok(end, 'it stops listening at some time'); assert.strictEqual(end.text, ''); assert.ok(!x.got.some((e) => e.kind === 'partial'));
});
test('own voice: the user\'s next sentence counts without the name, and what somebody else says in the middle of it is not in it', async () => {
  const x = room(); x.ears.begin('tap', 'n1', 8000); await x.play([0.5, 0], [4, ME], [3, HER], [3, ME], [3, 0]); const end = x.got.find((e) => e.kind === 'final'); assert.ok(end); assert.match(end.text, /mine/); assert.ok((end.text.match(/hers/g) || []).length <= 1, end.text);
});
