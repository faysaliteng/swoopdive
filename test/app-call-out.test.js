'use strict';
require('./helpers/seal');
/** A call that SwoopDive was asked to make, and in which it speaks itself. Nothing here can be heard, and nobody is called. */
const { test } = require('node:test'); const assert = require('node:assert'); const { createOutCall } = require('../app/lib/call-voice'); const words = require('../src/call-words'); const { readLine } = require('../src/hand-lines');
const rest = (ms) => new Promise((r) => { setTimeout(r, ms); });
/** `theirs`: what the other side says after each of our sentences; `states`: what the screen shows, look by look (the last one stays). */
function line({ theirs = [], states = ['on'], answers = [], able = true, lost = '', pause = 60 }) {
  const x = { said: [], asked: [], hung: 0, own: [] }; let on = null; let n = 0; let k = 0; let look = 0;
  const speak = (t) => { if (t && on) { on.onSpeech(true); setTimeout(() => { on.onPiece({ text: t }); on.onSpeech(false); }, 20); } };
  x.hear = speak; x.on = () => on; x.ear = { able: () => able, start: async (o) => { on = o; if (lost) setTimeout(() => o.onLost(lost), 40); return { ok: true }; }, own: (v) => x.own.push(v), close() { on = null; } };
  x.speaker = { say: async ({ text, lang }) => { x.said.push(text); x.lang = lang; await rest(5); setTimeout(() => speak(theirs[n++]), 30); return true; }, hush() {} };
  x.hands = { state: async () => ({ ok: true, state: states[Math.min(look++, states.length - 1)] }), hangUp: async () => { x.hung++; return { ok: true }; } };
  x.call = createOutCall({ speaker: x.speaker, ear: x.ear, hands: x.hands, pause, still: Math.max(400, pause * 6), rings: 1500, sleep: rest });
  x.run = (o = {}) => x.call.run({ place: { app: 'WhatsApp', page: '' }, person: { name: 'Hotel Seeblick' }, name: 'Alex', me: 'Nora', lang: 'en', ask: async (q) => { x.asked.push(q); await rest(o.slow || 5); const a = answers[k++]; if (a instanceof Error) throw a; return a; }, ...o }); return x;
}
test('it rings, somebody answers, it says who it is, talks until it is settled, says goodbye and hangs up', async () => {
  const x = line({ states: ['dials', 'on'], theirs: ['Yes, we have one for 120 euros. Which name?', 'Thank you, it is booked. Goodbye.'], answers: ['Hello, this is Alex, the AI assistant of Nora. Do you have a room for Friday?', 'Wonderful. Nora Weber, please.', 'Thank you, goodbye. GOODBYE'] });
  const r = await x.run(); assert.deepStrictEqual([r.answered, r.why], [true, 'over']); assert.deepStrictEqual(x.said, ['Hello, this is Alex, the AI assistant of Nora. Do you have a room for Friday?', 'Wonderful. Nora Weber, please.', 'Thank you, goodbye.']); assert.strictEqual(x.hung, 1);
  assert.deepStrictEqual(r.heard.map((h) => h.me), [true, false, true, false, true]); assert.ok(x.asked[0].open); assert.deepStrictEqual(x.own, [true, false, true, false, true, false], 'its own voice is not written down');
});
test('they speak first: what they said is known before the first words are, and no word is lost', async () => {
  const x = line({ states: ['dials'], theirs: ['Goodbye.'], answers: ['Good morning, this is Alex, the AI assistant of Nora.', 'Goodbye. GOODBYE'] }); const p = x.run(); await rest(100); x.hear('Hotel Seeblick, good morning.'); const r = await p; assert.strictEqual(r.heard[0].text, 'Hotel Seeblick, good morning.'); assert.strictEqual(r.answered, true);
});
test('nobody answers, or the call is gone: it says so, hangs up and does not talk to the ringing', async () => {
  const x = line({ states: ['dials'], answers: ['Hello'] }); const r = await x.run(); assert.deepStrictEqual([r.answered, r.why, x.said.length, x.hung], [false, 'nobody answered', 0, 1]);
  const y = line({ states: ['dials', ''], answers: ['Hello'] }); y.call = createOutCall({ speaker: y.speaker, ear: y.ear, hands: y.hands, rings: 9000, sleep: rest }); const r2 = await y.call.run({ place: { app: 'A' }, person: { name: 'B' }, ask: async () => 'x' }); assert.deepStrictEqual([r2.answered, r2.why], [false, 'the call ended before anybody answered']);
  const z = line({ able: false }); assert.match((await z.run()).why, /no speech model/);
});
test('when they go on speaking, the answer to the first half is dropped', async () => {
  const x = line({ pause: 400, answers: ['Hello, Alex here.', 'to the half', 'Both, please. GOODBYE'] }); const p = x.run({ slow: 150 }); while (!x.said.length) await rest(5); await rest(80); x.hear('With breakfast'); await rest(200); x.hear('or without?'); const r = await p; assert.deepStrictEqual(x.said, ['Hello, Alex here.', 'Both, please.']); assert.strictEqual(r.heard[1].text, 'With breakfast or without?');
});
test('without an answer of the AI nobody is left without a word, and the call ends; the user stops it at once', async () => {
  const x = line({ theirs: ['Hello?'], answers: [new Error('no AI'), new Error('no AI')] }); await x.run(); assert.match(x.said[0], /^Hello, this is Alex, the AI assistant of Nora\. One moment/); assert.match(x.said[1], /pass that on to Nora/); assert.strictEqual(x.hung, 1);
  const y = line({ answers: ['Hello.'] }); const p = y.run(); await rest(60); y.call.stop(); assert.strictEqual((await p).why, 'the user stopped it'); assert.strictEqual(y.hung, 0);
  const z = line({ lost: 'the sound went away', answers: ['Hello.', 'I have to go, goodbye.'] }); assert.match((await z.run()).why, /could not be heard any more/); assert.deepStrictEqual(z.said, ['Hello.', 'I have to go, goodbye.']);
});
test('the line for it is read, and what the talking AI is told holds what counts', () => {
  assert.deepStrictEqual(readLine('talk Hotel Seeblick | For Nora Weber: a double room on Friday, up to 150 euros. In English.'), { steps: [], skill: { op: 'talk', name: 'Hotel Seeblick', about: 'For Nora Weber: a double room on Friday, up to 150 euros. In English.' } }); assert.ok(!(readLine('talk to him') || {}).skill);
  for (const t of ['call the hotel and book a room', 'Ruf Anna an und frag sie', 'হোটেলে কল করে একটা রুম বুক করো', 'होटल को फ़ोन करो', 'réserve une table', 'llama al hotel']) assert.ok(words.asks(t), t); for (const t of ['write a mail to Anna', 'make the text bold']) assert.ok(!words.asks(t), t);
  const t = words.turn({ me: '', name: 'Alex', person: 'Hotel', about: 'a room', heard: [], open: true }); assert.match(t, /Alex, an AI assistant/); assert.match(words.turn({ me: 'Nora', name: 'Alex', person: 'Hotel', about: 'a room', heard: [{ me: false, text: 'Yes?' }] }), /Hotel: Yes\?[\s\S]*say that you are an AI assistant[\s\S]*GOODBYE/);
});
test('the answer is thought of as soon as they pause, once, and said when what they said is written down', async () => {
  const x = line({ states: ['on'], pause: 200, answers: ['Hello, Alex here.', 'For Friday, please. GOODBYE', 'too many'] }); const p = x.run({ slow: 100 }); while (!x.said.length) await rest(5); await rest(60); const on = x.on(); on.onSpeech(true); on.onPartial({ text: 'Which day', pause: false }); await rest(80); assert.strictEqual(x.asked.length, 1, 'not in the middle of a word');
  on.onPartial({ text: 'Which day is it for', pause: true }); await rest(80); assert.strictEqual(x.asked.length, 2, 'thought of already'); assert.strictEqual(x.said.length, 1); on.onPiece({ text: 'Which day is it for?' }); on.onSpeech(false); const r = await p; assert.strictEqual(x.asked.length, 2, 'the same words are not asked twice'); assert.deepStrictEqual(x.said, ['Hello, Alex here.', 'For Friday, please.']); assert.strictEqual(r.heard[1].text, 'Which day is it for?');
});
test('on the phone the first piece is short, so that it is heard soon', () => { const { pieces } = require('../app/lib/mouth'); assert.deepStrictEqual(pieces('Thank you. We would like a double room for one night, please.', true), ['Thank you.', 'We would like a double room for one night, please.']); assert.strictEqual(pieces('Thank you. We would like a double room.').length, 1, 'elsewhere as before'); assert.deepStrictEqual(pieces('We would like to stay for one night, from Friday the eighth of January to Saturday the ninth.', true), ['We would like to stay for one night,', 'from Friday the eighth of January to Saturday the ninth.']); });
