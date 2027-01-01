'use strict';
/** Small questions that are answered at once, its loudness, and that nothing is dropped because of the language it was said in. */
require('./helpers/seal');
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const os = require('os'); const path = require('path');
const { asked, answer } = require('../app/lib/everyday'); const { understand } = require('../app/lib/own-settings'); const { createStore } = require('../app/lib/store'); const quick = require('../app/lib/quick'); const { createService } = require('../app/lib/service');
const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'everyday-')); const rest = (ms = 0) => new Promise((r) => setTimeout(r, ms)); const HOUR = 3600000;
const cipher = { encrypt: (s) => Buffer.from(s).toString('hex'), decrypt: (s) => Buffer.from(s, 'hex').toString() };

/** The app without windows; the AI is made up. */
function desk({ dir = temp(), past = [], settings = {}, more = {} } = {}) {
  const x = { dir, runs: [], events: [], steers: [] }; let end = null; let on = null; x.store = createStore({ dir, cipher }); x.store.set({ historyDays: 0, ...settings });
  for (const [ago, task, message] of past) x.store.past({ at: Date.now() - ago * HOUR, ms: 60000, task, app: '', status: 'done', message, by: 'claude' });
  const core = { secrets: require('../src/secrets'), memory: require('../src/memory'), sending: require('../src/sending'), gate: { isBrowser: () => false }, createAgent: () => ({ native: {}, close: async () => {}, hold: async () => true }),
    createClaudeDriver: (o1) => ({ installed: () => true, here: () => true, warm() {}, close() {}, busy: () => !!end, steer: (t) => { x.steers.push(t); return { ok: true }; }, stop: () => { x.finish({ status: 'stopped', message: 'You stopped it.' }); return true; },
      run: (o) => { o1.tools(); x.runs.push({ ...o, hint: o.before() }); on = o.onEvent; on({ kind: 'started', task: o.task }); return new Promise((r) => { end = r; }); } }) };
  x.finish = (e) => { const f = end; end = null; const r = { actions: 2, ms: 900, status: 'done', message: 'Done.', ...e }; on({ kind: 'ended', ...r }); f(r); };
  const tools = { createBadge: () => ({ hide() {} }), createSign: () => ({ hud: {} }), askWithDialog: async () => false, createSwoopDiveTools: () => ({ hold: async () => true, call: async () => ({ content: [{ type: 'text', text: 'Done. Picture 1, 100×100 pixels.' }] }), close: async () => {} }) };
  x.service = createService({ ...more, core, tools, store: x.store, cipher, dir, platform: 'darwin', browserMs: 20, installed: async () => true, emit: (e) => x.events.push(e), access: { list: () => [], open() {} }, entry: { command: 'c', args: [], env: {} }, claudeFile: path.join(dir, 'c.json') });
  x.idle = async () => { for (let i = 0; i < 400 && x.service.busy(); i++) await rest(3); assert.ok(!x.service.busy()); };
  x.job = async (t, message = 'Done.') => { const n = x.runs.length; const r = await x.service.say(t); assert.ok(r.ok, r.error); for (let i = 0; i < 500 && x.runs.length === n; i++) await rest(2); assert.ok(x.runs.length > n, `no job for “${t}”: ${JSON.stringify(r)}`); x.finish({ message }); await x.idle(); return x.runs[n]; };
  x.tasks = () => x.store.jobs().past.map((j) => j.task); return x;
}

test('small questions are known in eight languages, and an order that only begins like one stays a job', () => {
  for (const [t, what] of [['are you there?', 'there'], ['Hey SwoopDive, say that again', 'again'], ['what are you doing', 'doing'], ['how much longer?', 'doing'], ['never mind', 'never'], ['what can you do?', 'help'], ['What time is it?', 'time'], ["what's the date", 'day'], ['hide yourself', 'hide'],
    ['Was machst du gerade?', 'doing'], ['Wie spät ist es?', 'time'], ['Qu’est-ce que tu fais ?', 'doing'], ['¿Qué hora es?', 'time'], ['¿Estás ahí?', 'there'], ['Que horas são?', 'time'], ['Cosa stai facendo?', 'doing'], ['तुम क्या कर रहे हो?', 'doing'], ['कितने बजे हैं?', 'time'], ['তুমি কী করছো?', 'doing'], ['কয়টা বাজে?', 'time'], ['আবার বলো', 'again']]) assert.strictEqual((asked(t) || {}).what, what, t);
  for (const t of ['say that again in German to Kim', 'help me write a letter', 'how long will it take to Bern', 'what time is it in Tokyo', 'what are you doing tonight, write that to Kim', 'hide the window', 'repeat the song', 'repeat that', 'once more, please', 'again', 'wiederhole das', 'répète', 'otra vez', 'status of my order', 'forget it was me who wrote that']) assert.strictEqual(asked(t), null, t);
});

test('it says what it is doing, how far it is, and what it said last', () => {
  const job = { steps: 7, ms: 130000, now: 'I am filling in the form.' }; assert.strictEqual(answer(asked('what are you doing?'), { job }), 'Right now: I am filling in the form. 7 steps done so far, in 2 minutes.');
  assert.strictEqual(answer(asked('what are you doing?')), 'Nothing is running. Tell me what to do.'); assert.strictEqual(answer(asked('Was machst du?'), { job: { steps: 1, ms: 20000, now: '' } }), '1 Schritt bisher erledigt, in weniger als einer Minute.');
  assert.strictEqual(answer(asked('say that again'), { last: 'The mail is sent.' }), 'The mail is sent.'); assert.strictEqual(answer(asked('say that again')), 'I have not said anything yet.');
  const now = new Date(2027, 0, 5, 9, 7); assert.match(answer(asked('Wie spät ist es?'), { now }), /^0?9:07$/); assert.match(answer(asked("what's the date"), { now }), /Tuesday.*5|5.*Tuesday/);
});

test('its own voice becomes quieter and louder; at its loudest the computer is turned up', () => {
  assert.deepStrictEqual(understand('speak quieter', { talkLoud: 100 }).set, { talkLoud: 75 }); assert.deepStrictEqual(understand('speak louder', { talkLoud: 50 }).set, { talkLoud: 75 }); assert.strictEqual(understand('speak louder', { talkLoud: 100 }), null); assert.ok(quick.parse('speak louder', 'darwin').every((s) => s.combo === 'volumeup'));
  assert.deepStrictEqual(understand('shut up').set, { talks: 'off' }); assert.deepStrictEqual(understand("only write, don't speak").set, { talks: 'off' });
});

test('in the middle of a job a small question is answered, and the job hears nothing of it', async () => {
  const x = desk(); let going = null; try {
    assert.match((await x.service.say('are you there?')).why, /I am here/); assert.strictEqual(x.runs.length, 0, 'no AI was needed'); assert.match((await x.service.say('what are you doing?')).why, /Nothing is running/);
    going = x.service.say('write a mail to Kim that I am late'); for (let i = 0; i < 500 && !x.runs.length; i++) await rest(2); assert.strictEqual(x.runs.length, 1);
    const r = await x.service.say('what are you doing?'); assert.strictEqual(r.did, 'everyday'); assert.match(r.why, /steps? done so far|0 steps/); assert.strictEqual((await x.service.say('what time is it?')).did, 'everyday'); assert.deepStrictEqual(x.steers, []); assert.ok(x.service.busy(), 'it goes on');
    await x.service.say('never mind the subject, only write late'); assert.strictEqual(x.steers.length, 1, 'a word about the job reaches the job'); x.finish({ message: 'The mail is sent.', ms: 1 }); await going; await x.idle();
    assert.strictEqual((await x.service.say('say that again')).why, 'The mail is sent.'); assert.strictEqual((await x.service.say('say that again')).why, 'The mail is sent.', 'also a second time'); const day = await x.service.say('what day is it?'); assert.strictEqual((await x.service.say('say that again')).why, day.why, 'whatever it said last'); const h = await x.service.say('hide yourself'); assert.ok(h.ok); for (let i = 0; i < 400 && !x.events.some((e) => e.kind === 'hide_box'); i++) await rest(10); assert.ok(x.events.some((e) => e.kind === 'hide_box')); assert.strictEqual(x.runs.length, 1);
  } finally { if (x.service.busy()) x.finish({}); await going; await x.service.close?.(); fs.rmSync(x.dir, { recursive: true, force: true }); }
});

test('"never mind" after the question whether to delete a session leaves everything where it is', async () => {
  const x = desk({ past: [[2, 'write to Anna about the garden', 'It is sent.']] }); try {
    assert.match((await x.service.say('delete the session with Anna')).why, /Do you mean/); await x.service.say('never mind'); const n = x.tasks().length; assert.strictEqual(n, 1); const r = x.service.say('yes'); await rest(30); assert.strictEqual(x.tasks().filter((t) => /Anna/.test(t)).length, 1, 'still there'); if (x.service.busy() && x.runs.length) x.finish({}); await r; await x.idle();
  } finally { await x.service.close?.(); fs.rmSync(x.dir, { recursive: true, force: true }); }
});

test('no order is dropped because of its language, also when an earlier version was told to listen to one only', async () => {
  const { createVoice } = require('../app/lib/voice'); const dir = temp(); fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ voice: true, voiceStay: false, voiceWake: true, talks: 'off', onlyLanguages: ['en'] })); const x = { said: [], events: [], posts: [] }; const store = createStore({ dir, cipher }); let hears = null; assert.strictEqual(store.settings().voice, true); assert.strictEqual(store.settings().onlyLanguages, undefined);
  const models = { home: (id) => `/${id}`, has: () => true, config: (id) => ({ id }), vadFile: 'v', list: () => [{ id: 'quick', has: true }], busy: () => null, stop() {}, drop() {}, get: async () => {}, whoFile: 'w', hasWho: () => false, getWho: async () => {}, dropWho() {} };
  const v = createVoice({ store, service: { busy: () => false, stop: async () => ({ ok: true }), say: async (t) => { x.said.push(t); return { ok: true, did: 'run' }; } }, models, spawn: () => ({ postMessage: (m) => x.posts.push(m), on: (k, f) => { if (k === 'message') hears = f; }, kill() {} }), emit: (e) => x.events.push(e), mic() {}, idleMs: 30 }); v.apply();
  const all = ['open the calculator', 'Was gibt es heute zum Essen', 'ক্যালকুলেটর খোলো', 'call may gee pee', 'calculator open koro']; for (const [i, text] of all.entries()) { const id = `n${i}`; hears({ kind: 'wake', id }); hears({ kind: 'partial', id, text }); hears({ kind: 'final', id, text }); await rest(5); } assert.deepStrictEqual(x.said, all); v.close(); fs.rmSync(dir, { recursive: true, force: true });
});

test('"can you hear me?" is not answered with a yes while the microphone is out of order', async () => {
  let out = ''; const x = desk({ more: { whyDeaf: () => out } }); try {
    assert.strictEqual((await x.service.say('can you hear me')).why, 'Yes, I am here.'); out = 'I cannot hear you: the microphone “Desk” is muted.';
    assert.strictEqual((await x.service.say('Can you hear me?')).why, 'Yes, I am here. I cannot hear you: the microphone “Desk” is muted.'); assert.strictEqual(x.runs.length, 0);
  } finally { x.service.close && x.service.close(); }
});
