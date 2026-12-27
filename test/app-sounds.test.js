'use strict';
require('./helpers/seal');
/** Sounds that are no words: when one begins, how high it is, the beat, and a tune that was heard before. The sounds are made here. */
const test = require('node:test'); const assert = require('node:assert'); const { createSounds } = require('../app/lib/sounds'); const { beatOf, tuneIn, same, leads } = require('../src/tunes'); const RATE = 16000;
/** Tones, each { at, tone, ms }, played as `wave` with a little noise behind. */
function play(notes, { long = 0, wave = 'soft', noise = 0.0002, gain = 0.2 } = {}) { const end = long || Math.max(...notes.map((n) => n.at + (n.ms || 200))) + 300; const x = new Float32Array(Math.round((end * RATE) / 1000)); let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 1073741823 - 1; }; for (let i = 0; i < x.length; i++) x[i] = rnd() * noise; for (const n of notes) { const f = 440 * 2 ** ((n.tone - 69) / 12); const a = Math.round((n.at * RATE) / 1000); const len = Math.round(((n.ms || 200) * RATE) / 1000); for (let i = 0; i < len && a + i < x.length; i++) { const t = i / RATE; const env = Math.min(1, i / 60) * Math.exp(-t * 5); const s = wave === 'soft' ? Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(4 * Math.PI * f * t) : [1, 2, 3, 4, 5].reduce((q, k) => q + Math.sin(2 * Math.PI * f * k * t) / k, 0); x[a + i] += gain * env * s; } } return x; }
const hears = (x) => { const out = []; const s = createSounds({ emit: (m) => out.push(m) }); for (let i = 0; i < x.length; i += 512) s.hear(x.subarray(i, i + 512)); return out; };
const row = (tones, gaps, start = 500, k = 1, up = 0) => { let at = start; return tones.map((tone, i) => { const n = { at, tone: tone + up, ms: 180 * k }; at += (gaps[i] || 0) * k; return n; }); };

test('sounds: each tone is heard once, at its time and with its height; silence and a hum in the background are nothing', () => {
  const notes = row([60, 64, 67, 72, 67], [300, 300, 300, 450]); const got = hears(play(notes)); assert.strictEqual(got.length, 5, JSON.stringify(got)); got.forEach((g, i) => { assert.ok(Math.abs(g.from * 1000 - notes[i].at) < 25, `${g.from} for ${notes[i].at}`); assert.ok(Math.abs(g.tone - notes[i].tone) < 0.3, `${g.tone} for ${notes[i].tone}`); }); assert.ok(got[0].fresh && !got[1].fresh); assert.deepStrictEqual(hears(play([], { long: 3000 })), []);
});

test('sounds: the beat is found from what was heard, at any speed in the middle, and says when the next one comes', () => {
  for (const ms of [400, 500, 640]) { const at = Array.from({ length: 10 }, (_, i) => 1000 + i * ms + (i % 3) * 6 - 6); const b = beatOf(at); assert.ok(b && Math.abs(b.ms - ms) <= 8, `${b && b.ms} for ${ms}`); const next = b.next(at[9] + 40); assert.ok(Math.abs(next - (1000 + 10 * ms)) < 25, `${next}`); } assert.strictEqual(beatOf([0, 130, 700, 820]), null); assert.strictEqual(beatOf([0, 310, 777, 1500, 1690, 2511, 2903, 3650]), null, 'no beat in speech');
});

test('sounds: a tune is known again on another instrument, higher and faster, and another tune is not taken for it', () => {
  const [a, b] = [[[60, 62, 64, 60, 67, 65], [250, 250, 250, 500, 250]], [[67, 65, 60, 62, 60, 64], [250, 500, 250, 250, 250]]]; const tunes = { one: hears(play(row(...a))).map((x) => ({ at: x.from * 1000, tone: x.tone })), two: hears(play(row(...b))).map((x) => ({ at: x.from * 1000, tone: x.tone })) }; assert.strictEqual(tunes.one.length, 6);
  const again = (t, k, up) => hears(play(row(...t, 500, k, up), { wave: 'bright' })).map((x) => ({ at: x.from * 1000, tone: x.tone })); assert.strictEqual(tuneIn(again(a, 1.3, 5), tunes).name, 'one'); assert.strictEqual(tuneIn(again(b, 0.8, -4), tunes).name, 'two'); assert.strictEqual(tuneIn(again([[60, 60, 60, 60, 60, 60], [250, 250, 250, 250, 250]], 1, 0), tunes), null); assert.strictEqual(tuneIn(again([[72, 60, 71, 61, 70, 62], [250, 250, 500, 250, 250]], 1, 0), tunes), null);
});

/** What plays along: a stroke of a drum and a hiss on every beat, a bass on every other, a chord that is held. */
function along(x, g, what) { let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 1073741823 - 1; }; const hz = (t) => 440 * 2 ** ((t - 69) / 12); const add = (at, ms, fn) => { const a = Math.round(at * 16); const n = Math.round(ms * 16); for (let i = 0; i < n && a + i < x.length; i++) x[a + i] += fn(i / RATE) * Math.min(1, i / 80, (n - i) / 80); }; const end = x.length / 16;
  if (/drum/.test(what)) for (let t = 0; t < end; t += g) { add(t, 140, (s) => 0.12 * Math.sin(2 * Math.PI * (50 + 60 * Math.exp(-s * 30)) * s) * Math.exp(-s * 18)); add(t + g / 2, 50, (s) => 0.05 * rnd() * Math.exp(-s * 60)); }
  if (/bass/.test(what)) for (let t = 0, i = 0; t < end; t += 2 * g, i++) add(t, 1.7 * g, (s) => 0.07 * [1, 2, 3].reduce((q, k) => q + Math.sin(2 * Math.PI * hz([41, 46, 48][i % 3]) * k * s) / k, 0)); if (/chord/.test(what)) for (const p of [53, 57, 60]) add(0, end, (s) => 0.025 * Math.sin(2 * Math.PI * hz(p) * s)); return x; }

test('sounds: a tune is heard and known again while drums, a bass or a held chord play with it; with one other tone it is another tune', () => {
  const own = [[65, 69, 72, 70, 67, 74], [400, 400, 400, 600, 600]]; const heard = (tones, k, up, what) => leads(hears(along(play(row(tones, own[1], 800, k, up), { gain: 0.14, long: 4200 * k }), 400 * k, what)).map((x) => ({ at: x.from * 1000, tone: x.tone, size: x.size }))); const first = heard(own[0], 1, 0, ''); assert.strictEqual(first.length, 6);
  const comes = (l) => l.some((_, i) => same(l.slice(0, i + 1), first)); for (const what of ['drum', 'bass', 'chord', 'drum bass']) for (const [k, up] of [[1, 0], [1.15, 5], [0.9, -3]]) { const l = heard(own[0], k, up, what); assert.ok(comes(l), `${what} ${k} ${up}: ${l.map((x) => Math.round(x.tone)).join(' ')}`); assert.ok(!comes(heard([65, 69, 72, 71, 67, 74], k, up, what)), `another tune over ${what}`); }
});

test('sounds: what plays along alone is no tune', () => { for (const what of ['drum', 'chord']) assert.ok(leads(hears(along(new Float32Array(RATE * 5), 400, what)).map((x) => ({ at: x.from * 1000, tone: x.tone, size: x.size }))).length < 3, what); });

test('sounds: a tone keeps its place in the tune when a softer bass strikes the same tone an octave below', () => {
  const tune = [59, 64, 67, 59, 62, 66, 64]; const beat = 330; const x = new Float32Array(RATE * 4); const add = (at, tone, ms, vol) => { const f = 440 * 2 ** ((tone - 69) / 12); const n = Math.round(ms * 16); for (let i = 0; i < n; i++) { const t = i / RATE; const g = t < 0.025 ? 1e-4 * (vol / 1e-4) ** (t / 0.025) : vol * (1e-4 / vol) ** ((t - 0.025) / (ms / 1000 - 0.025)); x[Math.round(at * 16) + i] += g * Math.sin(2 * Math.PI * f * t); } };
  tune.forEach((t, i) => { add(500 + i * beat, t, beat * 1.4, 0.18); add(500 + i * beat, t - 12, beat * 0.95, 0.09); }); const l = leads(hears(x).filter((s) => s.tone != null)); assert.deepStrictEqual(l.map((s) => Math.round(s.tone)), tune);
});
