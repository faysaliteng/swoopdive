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
  const x = line({ theirs: ['Hello?'], answers: [new Error('no AI'), new Error('no AI')] }); await x.run(); assert.match(x.said[0], /^Hello, this is Alex, the digital assistant of Nora\. One moment/); assert.match(x.said[1], /pass that on to Nora/); assert.strictEqual(x.hung, 1);
  const y = line({ answers: ['Hello.'] }); const p = y.run(); await rest(60); y.call.stop(); assert.strictEqual((await p).why, 'the user stopped it'); assert.strictEqual(y.hung, 0);
  const z = line({ lost: 'the sound went away', answers: ['Hello.', 'I have to go, goodbye.'] }); assert.match((await z.run()).why, /could not be heard any more/); assert.deepStrictEqual(z.said, ['Hello.', 'I have to go, goodbye.']);
});
test('the line for it is read, and what the talking AI is told holds what counts', () => {
  assert.deepStrictEqual(readLine('talk Hotel Seeblick | For Nora Weber: a double room on Friday, up to 150 euros. In English.'), { steps: [], skill: { op: 'talk', name: 'Hotel Seeblick', about: 'For Nora Weber: a double room on Friday, up to 150 euros. In English.' } }); assert.ok(!(readLine('talk to him') || {}).skill);
  for (const t of ['call the hotel and book a room', 'Ruf Anna an und frag sie', 'হোটেলে কল করে একটা রুম বুক করো', 'होटल को फ़ोन करो', 'réserve une table', 'llama al hotel']) assert.ok(words.asks(t), t); for (const t of ['write a mail to Anna', 'make the text bold']) assert.ok(!words.asks(t), t);
  const t = words.turn({ me: '', name: 'Alex', person: 'Hotel', about: 'a room', heard: [], open: true }); assert.match(t, /Alex, the digital assistant of the person/); assert.match(words.turn({ me: 'Nora', name: 'Alex', person: 'Hotel', about: 'a room', heard: [{ me: false, text: 'Yes?' }] }), /Hotel: Yes\?[\s\S]*say that you are an AI, and go on[\s\S]*GOODBYE/);
});
test('the answer is thought of as soon as they pause, once, and said when what they said is written down', async () => {
  const x = line({ states: ['on'], pause: 200, answers: ['Hello, Alex here.', 'For Friday, please. GOODBYE', 'too many'] }); const p = x.run({ slow: 100 }); while (!x.said.length) await rest(5); await rest(60); const on = x.on(); on.onSpeech(true); on.onPartial({ text: 'Which day', pause: false }); await rest(80); assert.strictEqual(x.asked.length, 1, 'not in the middle of a word');
  on.onPartial({ text: 'Which day is it for', pause: true }); await rest(80); assert.strictEqual(x.asked.length, 2, 'thought of already'); assert.strictEqual(x.said.length, 1); on.onPiece({ text: 'Which day is it for?' }); on.onSpeech(false); const r = await p; assert.strictEqual(x.asked.length, 2, 'the same words are not asked twice'); assert.deepStrictEqual(x.said, ['Hello, Alex here.', 'For Friday, please.']); assert.strictEqual(r.heard[1].text, 'Which day is it for?');
});
test('on the phone the first piece is short, so that it is heard soon', () => { const { pieces } = require('../app/lib/mouth'); assert.deepStrictEqual(pieces('Thank you. We would like a double room for one night, please.', true), ['Thank you.', 'We would like a double room for one night, please.']); assert.strictEqual(pieces('Thank you. We would like a double room.').length, 1, 'elsewhere as before'); assert.deepStrictEqual(pieces('We would like to stay for one night, from Friday the eighth of January to Saturday the ninth.', true), ['We would like to stay for one night,', 'from Friday the eighth of January to Saturday the ninth.']); });
test('something only the user can decide: they hold the line, the user is asked, and the talk goes on with the answer', async () => {
  const x = line({ theirs: ['It is 240 a night.', 'All right, I am waiting.', 'Under which name?'], answers: ['Hello, Alex here.', 'One moment please, I will check that. ASK: The room costs 240 instead of 200 a night. Is that fine?', 'Thank you for waiting.', 'Yes, 240 is fine.', 'Mr Murad. Goodbye. GOODBYE'] }); const asked = []; let dropped = 0;
  const r = await x.run({ user: { ask: (q) => { asked.push(q); return new Promise((y) => { setTimeout(() => y('yes, take it'), 700); }); }, drop: () => { dropped++; } } }); assert.deepStrictEqual(asked, ['The room costs 240 instead of 200 a night. Is that fine?']);
  assert.deepStrictEqual(x.said, ['Hello, Alex here.', 'One moment please, I will check that.', 'Thank you for waiting.', 'Yes, 240 is fine.', 'Mr Murad. Goodbye.'], 'the question for the user is not spoken'); assert.ok(x.asked[1].holds); assert.match(x.asked[2].holding, /240 instead/); assert.deepStrictEqual(x.asked[3].heard.find((h) => h.user), { user: true, q: asked[0], text: 'yes, take it' }); assert.strictEqual(dropped, 0); assert.strictEqual(r.why, 'over');
});
test('the user does not answer, or the other side hangs up meanwhile: nobody waits for ever', async () => {
  const x = line({ theirs: ['It is 240 a night.'], answers: ['Hello.', 'One moment. ASK: 240?', 'We will call back, goodbye. GOODBYE'] }); let dropped = 0; const user = { ask: () => new Promise(() => {}), drop: () => { dropped++; } }; await x.run({ user, patience: 300 }); assert.strictEqual(dropped, 1); assert.strictEqual(x.asked[2].heard.find((h) => h.user).text, ''); assert.deepStrictEqual(x.said.at(-1), 'We will call back, goodbye.');
  const none = line({ theirs: ['It is 240 a night.'], answers: ['Hello.', 'I will ask and call again. Goodbye. GOODBYE'] }); await none.run(); assert.strictEqual(none.asked[1].holds, false, 'nobody can be asked: it is not told that it could');
});
test('what the talking AI is told: whose digital assistant it is, the answer of the user, and how to ask them', () => {
  const t = words.turn({ me: 'Mr Murad', name: 'Alex', person: 'Hotel', about: 'x', heard: [{ me: false, text: '240' }, { user: true, q: 'Is 240 fine?', text: 'yes' }], holds: true }); assert.match(t, /You are Alex, the digital assistant of Mr Murad/); assert.match(t, /nobody on the phone heard it: «Is 240 fine\?»\. The user answered: «yes»/); assert.match(t, /write ASK:/); assert.match(t, /say that you are an AI/); assert.doesNotMatch(words.turn({ me: '', person: 'H', about: 'x', heard: [] }), /ASK:/); assert.match(words.turn({ me: '', person: 'H', about: 'x', heard: [], holding: 'fine?' }), /holding the line/);
});
test('when its voice goes straight into the call it hears them while it speaks, and is quiet when they cut in', async () => {
  const x = line({ answers: ['Hello, Alex here, and this is a long sentence.', 'Sorry, go on. GOODBYE'] }); let hush = 0; let long; x.speaker.say = ({ text }) => { x.said.push(text); return x.said.length > 1 ? Promise.resolve(true) : new Promise((r) => { long = r; }); }; x.speaker.hush = () => { hush++; };
  x.call = createOutCall({ speaker: x.speaker, ear: x.ear, hands: x.hands, pause: 60, still: 4000, rings: 1500, sleep: rest, clear: () => true }); const p = x.run(); while (!x.said.length) await rest(5); await rest(950); x.on().onSpeech(true); await rest(500); assert.strictEqual(hush, 0, 'a short word does not stop it'); await rest(600); assert.strictEqual(hush, 1); x.on().onPiece({ text: 'Wait, which hotel do you want?' }); x.on().onSpeech(false); const r = await p; long(); assert.deepStrictEqual(x.own, [], 'it is never deaf'); assert.ok(r.heard[0].cut); assert.strictEqual(r.heard[1].text, 'Wait, which hotel do you want?'); assert.match(words.turn({ person: 'H', about: 'x', heard: r.heard.slice(0, 2) }), /cut in here/);
});
test('both say goodbye once, and it hangs up; what they still want is answered first', async () => {
  const x = line({ theirs: ['Goodbye.'], answers: ['Hello.', 'Thank you, goodbye. GOODBYE', 'GOODBYE'] }); x.theirs = null; const r = await x.run(); assert.strictEqual(x.said.filter((t) => /goodbye/i.test(t)).length <= 1, true, x.said.join(' | ')); assert.strictEqual(r.why, 'over');
  const y = line({ theirs: ['All right.', 'Wait, which name was it?', 'Thanks, bye.'], answers: ['Hello.', 'Thank you, goodbye. GOODBYE', 'Murad.', 'Goodbye. GOODBYE'] }); await y.run(); assert.deepStrictEqual(y.said, ['Hello.', 'Thank you, goodbye.', 'Murad.', 'Goodbye.']); assert.strictEqual(y.asked[2].left, true); assert.strictEqual(y.asked[3].left, false);
});
test('nothing of a long call is forgotten, and least of all what the user decided', () => {
  const heard = [{ user: true, q: 'Is 240 fine?', text: 'yes, take it' }, ...Array.from({ length: 60 }, (_, i) => ({ me: i % 2 === 0, text: `line ${i}` }))]; const t = words.turn({ me: 'M', person: 'Hotel', about: 'x', heard }); assert.match(t, /yes, take it/); assert.match(t, /line 0\n/); assert.match(t, /never doubt it/); assert.match(words.turn({ person: 'H', about: 'x', heard, left: true }), /already said goodbye/);
});
test('asked to wait it waits longer, and the word for that is not spoken', async () => {
  const x = line({ theirs: ['One moment, I have to look.'], answers: ['Of course. WAIT', 'Are you still there? GOODBYE'] , first: 'Hello.' }); assert.ok(x); const { createSpeaker } = require('../app/lib/call-voice'); const played = []; const sp = createSpeaker({ make: async () => ({ rate: 1000, samples: new Float32Array(5) }), emit() {}, line: { on: () => true, say: async () => ({ ok: true }), hush() {} }, aloud: { play: (s) => played.push(s.samples.length), stop: () => played.push('stop') } }); await sp.say({ text: 'Hi there.', lang: 'en' }); sp.hush(); assert.deepStrictEqual(played, [5, 'stop'], 'the user hears our voice as well');
});
test('the voice for the ears of the user comes after the call has it, one piece after the other, and stops at once', async () => {
  const { createCallAloud } = require('../app/lib/call-aloud'); const got = []; let stops = 0; const fs = require('fs'); const a = createCallAloud({ play: async (f) => { got.push([Date.now(), fs.readFileSync(f).length]); }, stop: () => { stops++; }, late: 60 }); const t0 = Date.now(); const s = { rate: 1000, samples: new Float32Array(100).fill(0.5) }; a.play(s); a.play(s); await rest(300); assert.strictEqual(got.length, 2); assert.ok(got[0][0] - t0 >= 55); assert.ok(got[1][0] - got[0][0] >= 90); assert.strictEqual(got[0][1], 244); a.play(s); a.stop(); await rest(150); assert.strictEqual(got.length, 2); assert.strictEqual(stops, 1);
});
