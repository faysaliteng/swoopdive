'use strict';
require('./helpers/seal');
/** The natural voices: what is said with them, in which pieces, how it is stopped, and when the computer's own voice reads instead. */
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const os = require('os'); const path = require('path');
const { createMouth, pieces, VOICES, TONES, SPEAKS, noVoice } = require('../app/lib/mouth'); const { TALK, createModels } = require('../app/lib/models'); const { createStore, DEFAULTS } = require('../app/lib/store'); const { createVoice } = require('../app/lib/voice');
const rest = (ms = 0) => new Promise((r) => setTimeout(r, ms)); const temp = () => fs.mkdtempSync(path.join(os.homedir(), 'mouth-'));
function desk({ has = true, ...settings } = {}) {
  const x = { posts: [], events: [], spawned: 0, killed: 0 }; const s = { talks: 'always', talkVoice: 'F5', talkSpeed: 1, talkTone: 'natural', voice: true, voiceLanguage: '', callName: 'SwoopDive', ...settings }; x.s = s;
  const models = { has: (id) => id === 'talk' && has, config: () => ({ supertonic: {} }) };
  x.mouth = createMouth({ store: { settings: () => s }, models, emit: (e) => x.events.push(e), idleMs: 40, waitMs: 60, spawn: () => { x.spawned++; const on = {}; x.gives = (m) => on.message(m); x.dies = () => on.exit(1); return { postMessage: (m) => x.posts.push(m), on: (k, f) => { on[k] = f; }, kill: () => { x.killed++; } }; } });
  return x;
}

test('mouth: a text is said sentence by sentence; numbers, dates and titles do not end one', () => {
  assert.deepStrictEqual(pieces('The mail to Lena is ready to go. Shall I send it now, or later?'), ['The mail to Lena is ready to go.', 'Shall I send it now, or later?']);
  assert.deepStrictEqual(pieces('Done. The total is 39.36 euros on the 25. Januar for Dr. Kim.'), ['Done. The total is 39.36 euros on the 25. Januar for Dr. Kim.']); assert.deepStrictEqual(pieces('第一封邮件已经写好了，现在就放在屏幕上等你确认之后再发出去。要现在发送吗？').length, 2); assert.deepStrictEqual(pieces('  '), []);
  const long = pieces(`${'one two three, '.repeat(60)}end.`); assert.ok(long.every((p) => p.length <= 220) && long.join(' ').replace(/\s+/g, ' ').length > 850);
});

test('mouth: the chosen voice says it in the language of the text; other languages are for the computer’s own voice', () => {
  assert.strictEqual(VOICES.length, 10); assert.deepStrictEqual(['Female', 'Male'].map((s) => VOICES.filter((v) => v.sex === s).length), [5, 5]); assert.strictEqual(new Set(VOICES.map((v) => v.sid)).size, 10); assert.strictEqual(SPEAKS.size, 46);
  const x = desk({ talkVoice: 'M2', talkSpeed: 1.15, talkTone: 'calm' }); assert.strictEqual(x.mouth.say({ text: 'Die Mail ist fertig. Soll ich sie jetzt senden?', lang: 'de' }), true); assert.deepStrictEqual(x.posts.map((p) => p.op), ['load', 'say']); const p = x.posts[1]; assert.deepStrictEqual([p.lang, p.sid, p.pieces.length], ['de', 6, 1]); assert.ok(Math.abs(p.speed - 1.05 * 1.15 * TONES.calm[1]) < 1e-9);
  assert.strictEqual(x.mouth.say({ text: 'মেইল তৈরি।', lang: 'bn' }), false); assert.strictEqual(desk({ has: false }).mouth.say({ text: 'Hi there.', lang: 'en' }), false); assert.strictEqual(desk({ talkVoice: 'system' }).mouth.say({ text: 'Hi there.', lang: 'en' }), false); x.mouth.close();
});

test('mouth: sound that comes after a hush is not heard; the last piece is marked; the memory comes back', async () => {
  const x = desk(); const s = new Float32Array(8); x.mouth.say({ text: 'The first sentence is this one here. The second one is a little longer.', lang: 'en' }); x.gives({ kind: 'sound', id: 1, samples: s, rate: 44100, last: false }); x.gives({ kind: 'sound', id: 1, samples: s, rate: 44100, last: true }); assert.deepStrictEqual(x.events.map((e) => [e.kind, e.last]), [['sound', false], ['sound', true]]);
  x.mouth.say({ text: 'Something else that is long enough.', lang: 'en' }); x.mouth.hush(); assert.deepStrictEqual(x.posts.pop(), { op: 'hush', from: 3 }); x.gives({ kind: 'sound', id: 2, samples: s, rate: 44100, last: true }); assert.strictEqual(x.events.length, 2); await rest(70); assert.strictEqual(x.killed, 1); x.mouth.say({ text: 'It is there again.', lang: 'en' }); assert.strictEqual(x.spawned, 2); x.mouth.close();
});

test('mouth: never silent: when the voices break, or do not answer, the computer’s own voice says it', async () => {
  const x = desk(); x.mouth.say({ text: 'Your mail is ready.', lang: 'en' }); x.gives({ kind: 'broken', text: 'no file' }); assert.deepStrictEqual(x.events, [{ kind: 'speak', text: 'Your mail is ready.', lang: 'en' }]);
  x.mouth.say({ text: 'Your mail is sent.', lang: 'en' }); x.dies(); assert.strictEqual(x.events.pop().text, 'Your mail is sent.'); x.mouth.say({ text: 'Nobody answers here.', lang: 'en' }); await rest(90); assert.strictEqual(x.events.pop().text, 'Nobody answers here.'); x.mouth.close();
});

test('mouth: off by default; whoever heard it answer before goes on hearing it; the files are checked like the others', async () => {
  assert.deepStrictEqual([DEFAULTS.talks, DEFAULTS.talkVoice, DEFAULTS.talkTone], ['off', 'F5', 'natural']);
  const from = (was) => { const dir = temp(); fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify(was)); return createStore({ dir, cipher: null }).settings().talks; };
  assert.deepStrictEqual([from({}), from({ speak: true }), from({ voice: true }), from({ voice: true, voiceWhy: false }), from({ voice: true, talks: 'off' })], ['off', 'always', 'asked', 'off', 'off']);
  assert.match(TALK.sha256, /^[0-9a-f]{64}$/); assert.match(TALK.licence, /^https:/); const m = createModels({ dir: temp(), waits: [1], fetch: async (u) => { assert.ok(u.endsWith(TALK.file)); return new Response(Buffer.from('not it')); } }); assert.strictEqual(m.has('talk'), false); assert.ok(!m.list().some((x) => x.id === 'talk'), 'it is no model that hears'); await assert.rejects(m.get('talk'), /broke off|expected/); assert.strictEqual(m.has('talk'), false);
});

test('mouth: in the app: said with the natural voice, stopped when the user talks, and the sample is heard at once', () => {
  const dir = temp(); const store = createStore({ dir, cipher: null }); store.set({ talks: 'always' }); const said = []; const events = []; let hushed = 0; const mouth = { say: (e) => { said.push(e); return e.lang !== 'bn'; }, hush: () => { hushed++; }, warm() {}, quit() {}, close() {} };
  const voice = createVoice({ store, service: { busy: () => false, say: async () => ({}), stop: async () => {} }, models: { stop() {}, has: () => false, list: () => [], busy: () => null, config: () => ({}) }, spawn: () => ({ postMessage() {}, on() {}, kill() {} }), emit: (e) => events.push(e), mic() {}, mouth });
  voice.aloud({ kind: 'started', task: 't' }); voice.aloud({ kind: 'ended', status: 'done', message: 'The mail is ready. Shall I send it?' }); assert.deepStrictEqual(said, [{ text: 'The mail is ready. Shall I send it?', lang: 'en' }]); assert.ok(!events.some((e) => e.kind === 'speak'));
  voice.aloud({ kind: 'started', task: 't' }); assert.strictEqual(hushed, 1, 'the next job silences it'); voice.aloud({ kind: 'ended', status: 'done', message: 'মেইল তৈরি হয়েছে।' }); assert.strictEqual(events.filter((e) => e.kind === 'speak').length, 1); store.set({ talks: 'off' }); assert.ok(voice.sample().ok); assert.match(said.pop().text, /Shall I send it\?/); voice.close();
});

test('talking back: a language the computer has no voice for is said in writing, once, and never read by another language\'s voice', () => {
  assert.match(noVoice('bn'), /no voice for Bangla|no voice for Bengali/); const ui = fs.readFileSync(path.join(__dirname, '../app/ui/app.js'), 'utf8'); const src = ui.slice(ui.indexOf('function speak('), ui.indexOf('/** The natural voices come as sound'));
  const run = (voices, lang) => { const calls = []; const said = []; const synth = { getVoices: () => voices, speak: (u) => said.push(u), pending: false };
    new Function('speechSynthesis', 'SpeechSynthesisUtterance', 'api', 'quietAgain', `${src}; speak({ text: 'x', lang: ${JSON.stringify(lang)} });`)(synth, function U(text) { this.text = text; }, { call: (...a) => calls.push(a) }, () => {}); return { calls, said }; };
  const en = { localService: true, lang: 'en-US', default: true }; const fil = { localService: true, lang: 'fil-PH' }; const nb = { localService: true, lang: 'nb-NO' }; const far = { localService: false, lang: 'bn-IN' };
  assert.deepStrictEqual(run([en, far], 'bn'), { calls: [['speaking', { text: '', none: 'bn' }]], said: [] }); assert.strictEqual(run([en, nb], 'no').said[0].voice, nb); assert.strictEqual(run([en, fil], 'fi').calls[0][1].none, 'fi');
  assert.strictEqual(run([], 'bn').said.length, 1, 'the list of voices comes a moment late: then the system chooses'); assert.strictEqual(run([en], 'en').said[0].voice, en);
});
