'use strict';
/** A television or other people beside the speaker: they do not keep a sentence open, their words are not in it, and they do not count as "somebody speaks". Nobody near the microphone is cut off for that. All sound is made here, none is played. */
const test = require('node:test'); const assert = require('node:assert');
const { createEars } = require('../app/lib/ears'); const { createNear } = require('../app/lib/near'); const { createVoice } = require('../app/lib/voice');
const RATE = 16000; const dB = (x) => 10 ** (x / 20); const calm = () => new Promise((r) => setImmediate(r));

/** Two voices of noise: one near, and one from a loudspeaker in a room, which has less of the high parts. Each word is 240 ms, with 80 ms between them; every word has its own loudness, as in speech. */
function noise(seed) { let x = seed; return () => { x = (x * 1103515245 + 12345) % 2147483648; return x / 1073741824 - 1; }; }
const LIVE = [0, -2, 1.5, -3, 0.5, -1, 2, -2.5];
function voice(out, from, words, level, { dull = false, seed = 7, fade = 0 } = {}) { const r = noise(seed); let lp = 0; const all = words * 0.32; for (let i = Math.round(from * RATE); i < Math.min(out.length, Math.round((from + all) * RATE)); i++) { const t = i / RATE - from; const w = Math.floor(t / 0.32); const p = t - w * 0.32; const n = r(); lp = 0.82 * lp + 0.18 * n; if (p < 0.24) out[i] += (dull ? lp * 3.3 : n - 0.4 * lp) * dB(level + LIVE[(w + seed) % 8] - fade * (t / all)) * Math.sin((Math.PI * p) / 0.24) ** 0.5; } return from + all - 0.08; }
/** The ears with a detector that hears every voice above the hiss, and a writer that tells how many words of the speaker (`marks`: [from, to, word]) and of the others lie in the sound it gets, by what is left of them there. */
function hears({ secs, build, gain = 0, agc = null }) {
  const mine = new Float32Array(secs * RATE); const theirs = new Float32Array(secs * RATE); const hiss = noise(3); build(mine, theirs); const s = mine.map((x, i) => (x + theirs[i]) * dB(gain) + hiss() * dB(gain - 62)); if (agc) agc(s);
  const x = { got: [], at: 0, asked: [] }; let quiet = 9; const vad = { accept(f) { let e = 0; for (const v of f) e += v * v; if (Math.sqrt(e / f.length) > dB(gain - 48)) quiet = 0; else quiet++; return quiet < 3; }, reset() {} };
  x.ears = createEars({ platform: 'darwin', clock: () => x.at / 16, emit: (e) => x.got.push({ ...e, t: x.at / RATE }), vad, write: async (w) => { x.asked.push(w); return x.text(w); } });
  /** Where the piece lies is found by its own samples, and each word of it counts when half of its sound is still there; a word of the film under one of the speaker is not heard by anybody. */
  x.text = (w) => { let off = -1; for (let k = Math.floor(w.length / 2); k > 0 && off < 0; k -= 777) if (w[k]) for (let i = Math.max(0, x.at - 14 * RATE); i < x.at; i++) if (s[i] === w[k] && s[i + 1] === w[k + 1]) { off = i - k; break; } if (off < 0) return ''; const left = (src, a, b) => { let e = 0; let q = 0; for (let i = a; i < b; i++) { const v = src[i]; e += v * v; const g = s[i] ? (w[i - off] || 0) / s[i] : 0; q += (v * g) ** 2; } return e > 0 ? q / e : 0; };
    return [...(x.me || []).map((m) => [m, mine, 'word']), ...(x.others || []).filter((m) => !(x.me || []).some((q) => Math.abs(q - m) < 0.14)).map((m) => [m, theirs, 'film'])].filter(([m, src]) => left(src, Math.round(m * RATE), Math.round((m + 0.24) * RATE)) > 0.5).map(([m, , t]) => [m, t]).sort((a, b) => a[0] - b[0]).map((m) => m[1]).join(' '); };
  x.play = async (from, to) => { for (let i = Math.floor((from * RATE) / 512); (i + 1) * 512 <= Math.min(s.length, to * RATE); i++) { x.at = (i + 1) * 512; x.ears.hear(s.slice(i * 512, i * 512 + 512)); await calm(); if (x.got.some((e) => e.kind === 'final')) return x; } return x; };
  x.end = () => x.got.find((e) => e.kind === 'final'); x.near = () => x.got.filter((e) => e.kind === 'near'); return x;
}
const x0 = { end: 0 };
const at = (from, n) => Array.from({ length: n }, (_, i) => from + i * 0.32);
/** The microphone is open for the name, somebody taps at 3 s and speaks at 3.8 s. */
async function scene({ words = 8, me = -20, tv = null, film = 40, fade = 0, second = null, gain = 0, agc = null, secs = 16 }) {
  let end = 0; const more = []; const x = hears({ secs, gain, agc, build: (a, b) => { end = voice(a, 3.8, words, me, { fade }); if (second !== null) { more.push(...at(end + 0.5, 6)); end = voice(a, end + 0.5, 6, second, { seed: 5 }); } if (tv !== null) voice(b, 0.2, film, tv, { dull: true, seed: 11 }); } });
  x.me = [...at(3.8, words), ...more]; x.others = tv === null ? [] : at(0.2, film); x.ears.wake(true); await x.play(0, 3); x.got.length = 0; x.ears.begin('tap', 1); await x.play(3, secs); x.last = end; return x;
}

for (const gain of [0, -30]) test(`near: a television goes on, 12 to 24 dB softer, and the sentence ends as in a quiet room, without its words${gain ? '; the same with a microphone that is 30 dB softer' : ''}`, async () => {
  const still = await scene({ gain }); assert.ok(still.end(), 'alone it ends'); const alone = still.end().t - still.last; assert.ok(alone < 2.3, `${alone}`); // the two seconds that it waits after a pause
  for (const tv of [-32, -38, -44]) { const x = await scene({ tv, gain }); assert.ok(x.end(), `it ends beside a television at ${tv + 20} dB`); assert.ok(x.end().t - x.last < alone + 0.3, `${tv}: ${x.end().t - x.last} against ${alone}`); assert.match(x.end().text, /^(?:word ?){8}(?:film)?$/, 'all of theirs, and of the film at most the word that began as they ended'); }
});
test('near: others whose loudness is known are not the speaker who got softer, neither in a pause of theirs nor when they have finished', () => {
  const run = (know) => { const n = createNear(); let i = 0; const say = (db, k) => { for (let q = 0; q < k; q++) { n.level(db + [0, -2, 1.5, -3, 0.5, -1, 2, -2.5][i++ % 8], true); } }; say(-31, 400); for (let q = 0; q < 170; q++) n.level(-70, false); const others = n.others(-13); n.begin(); if (know) n.know(others); say(-13, 30); say(-31, 36); const pause = n.only(); say(-31, 12); say(-13, 40); const end = n.only(); say(-31, 36); return { others, pause, end, after: n.only(), beside: n.beside() }; }; // they had been silent for five seconds when they were called
  const x = run(true); assert.ok(x.others > -32 && x.others < -27, String(x.others)); assert.deepStrictEqual([x.pause, x.end, x.after], [true, false, true]); assert.ok(x.beside && x.beside.pauses.length === 1, 'their pause is known, and what the others said in it is left out'); const y = run(false); assert.ok(!y.pause && !y.after, 'by the last five seconds alone that cannot be told');
  const still = createNear(); for (let i = 0; i < 400; i++) still.level(-70, false); assert.strictEqual(still.others(-13), null, 'nobody was there');
  const soft = createNear(); for (let i = 0; i < 60; i++) soft.level(-70, false); for (let i = 0; i < 40; i++) soft.level(-16, true); for (let i = 0; i < 60; i++) soft.level(-70, false); assert.strictEqual(soft.others(-13), null, 'the same person, a little softer a moment ago, is nobody else');
});

test('near: called while others talk without a break, in a train or beside a television: the nearer voice begins a sentence of its own, is understood, and ends although the others go on', async () => {
  for (const tv of [-34, -40]) {
    const x = hears({ secs: 20, build: (a, b) => { voice(b, 0.2, 60, tv, { dull: true, seed: 11 }); x0.end = voice(a, 7, 8, -20); } }); x.me = at(7, 8); x.others = at(0.2, 60); const text = x.text; x.text = (w) => text(w).replace(/^((?:film ?)*)word/, '$1Hey SwoopDive,');
    x.ears.wake(true); await x.play(0, 20); const woke = x.got.find((e) => e.kind === 'wake'); assert.ok(woke && woke.t > 7 && woke.t < x0.end + 1.2, `${tv}: called at 7 s, heard at ${woke && woke.t}`);
    assert.ok(x.end(), 'the order has an end'); assert.ok(x.end().t - x0.end < 2.6, `${x.end().t - x0.end} s after the last word`); assert.match(x.end().text, /^(?:word ?){7}(?:film)?$/, x.end().text);
    const first = x.asked.length; assert.ok(first < 30, `${first} looks at the sound`);
  }
});
test('near: nobody is cut off who gets softer, whispers in a still room, or answers more softly', async () => {
  for (const [what, o] of [['ten dB softer towards the end', { fade: 10, words: 12 }], ['the same beside a television', { fade: 8, words: 12, tv: -44 }], ['soft all along', { me: -36, words: 12 }], ['a second person, 5 dB less', { second: -25 }]]) {
    const x = await scene(o); assert.ok(x.end(), what); assert.ok(x.end().t > x.last - 0.02, `${what}: ended ${x.end().t - x.last} s after the last word`); }
});
test('near: automatic gain that turns down with the first word and up again in the pauses cuts nobody off', async () => {
  const agc = (s) => { let g = 14; for (let i = 0; i < s.length; i += 160) { let e = 0; for (let k = i; k < i + 160 && k < s.length; k++) e += s[k] * s[k]; const want = -20 - (10 * Math.log10(e / 160 + 1e-10) + g); g = Math.max(0, Math.min(14, g + Math.max(-0.6, Math.min(0.08, want)))); for (let k = i; k < i + 160 && k < s.length; k++) s[k] *= dB(g); } };
  for (const tv of [null, -44, -38]) { const x = await scene({ words: 12, tv, agc }); assert.ok(!x.end() || x.end().t > x.last - 0.02, `${tv}: ended ${x.end() && x.end().t - x.last}`); }
});
test('near: "somebody speaks" is told for a voice that was not there before, for the button held down and after the name; never for the television that is on', async () => {
  const tv = await scene({ words: 0, tv: -20 }); assert.ok(tv.got.some((e) => e.kind === 'speech'), 'a voice there is'); assert.strictEqual(tv.near().length, 0, 'but nobody who speaks to us');
  const x = await scene({ tv: -34 }); assert.strictEqual(x.near().length, 1, 'once'); assert.ok(x.near()[0].t > 3.8 && x.near()[0].t < 4.2, `with their first word: ${x.near()[0].t}`);
  const still = await scene({}); assert.ok(still.near()[0].t < 4.2, 'also where it was still');
  const held = hears({ secs: 4, build: (a) => voice(a, 0.5, 6, -20) }); held.me = at(0.5, 6); held.ears.begin('hold', 2); await held.play(0, 2); assert.strictEqual(held.near().length, 1);
});
test('near: while a card asks, its time stands still for that voice and for words that are an answer, not for a film', () => {
  const events = []; let hears1 = null; const posts = []; const store = { settings: () => ({ voice: true, voiceModel: 'quick', voiceWake: false, voiceAuto: true, talks: 'asked', callName: 'SwoopDive', nameSpelled: [] }), voice: () => null };
  const v = createVoice({ store, service: { busy: () => true, stop: async () => {}, say: async () => ({ ok: true }) }, models: { has: () => true, home: (id) => id, config: () => ({}), vadFile: 'v', busy: () => null, stop() {} }, spawn: () => ({ postMessage: (m) => posts.push(m), on: (k, f) => { if (k === 'message') hears1 = f; }, kill() {} }), emit: (e) => events.push(e), mic() {}, card: { is: (t) => /^(allow|don.t)$/i.test(t), answer: async () => null } });
  v.asks(true); const id = posts.filter((p) => p.op === 'begin').pop().args[1]; const spoke = () => events.splice(0).some((e) => e.speaks); hears1({ kind: 'speech', id }); assert.strictEqual(spoke(), false, 'a voice alone may be the television'); hears1({ kind: 'partial', id, text: 'and now the weather' }); assert.strictEqual(spoke(), false);
  hears1({ kind: 'partial', id, text: 'Allow' }); assert.strictEqual(spoke(), true, 'an answer counts from any voice'); hears1({ kind: 'near', id }); assert.strictEqual(spoke(), true, 'and somebody near it at once'); hears1({ kind: 'partial', id, text: 'please wait' }); assert.strictEqual(spoke(), true); v.close();
});
test('near: only numbers are kept, and an hour of listening does not make them more', () => {
  const n = createNear(); const f = new Float32Array(512); const r = noise(9); for (let i = 0; i < 9000; i++) { for (let k = 0; k < 512; k += 8) f[k] = r() * (i % 40 < 25 ? 0.1 : 0.001); n.hear(f, i % 40 < 25); if (i % 1000 === 0) n.begin(); } assert.ok(n.state.n <= 4096); assert.strictEqual(typeof n.state.speaker, 'number');
});

test('near: whoever speaks up, nearer than somebody who has been talking for a while, is heard as a new voice, also when the word swells; the same person getting louder in their first second is not', () => {
  const run = (talked, rise, swell = 0) => { const n = createNear(); let i = 0; const say = (db, k, on = true) => { for (let q = 0; q < k; q++) n.level(db + (on ? [0, -1, 0.5, -1.5][i++ % 4] : 0), on); }; say(-70, 120, false); say(-36, talked); assert.ok(n.rose() > 0, 'the first one speaks up out of a still room'); for (let q = 1; q <= swell; q++) say(-36 + (rise * q) / (swell + 1), 3); say(-36 + rise, 24); return n.rose(); };
  for (const swell of [0, 3]) { const at = run(110, 10, swell); assert.ok(at > 0 && at < 1.4 * RATE, `10 dB nearer, swelling in ${swell} steps: ${at}`); } assert.strictEqual(run(110, 5), null, 'a louder word of the same person'); assert.strictEqual(run(22, 10), null, 'they have only just begun');
});
