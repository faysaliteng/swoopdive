'use strict';
require('./helpers/seal');
/** What goes on until the user says so: the page scrolls by itself, what is said is written down, and what they ask to hear is read aloud. No AI is asked for any of it. */
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const os = require('os'); const path = require('path'); const { EventEmitter } = require('events');
const { createStore } = require('../app/lib/store'); const { createService } = require('../app/lib/service'); const { createVoice } = require('../app/lib/voice'); const { createEars, RATE } = require('../app/lib/ears'); const onward = require('../app/lib/onward'); const { isStop, paceOf } = require('../app/lib/words');
const rest = (ms = 0) => new Promise((r) => setTimeout(r, ms)); const until = async (f, ms = 4000) => { for (const t = Date.now(); !f();) { if (Date.now() - t > ms) throw new Error(`not in time: ${f}`); await rest(5); } }; const cipher = { encrypt: (s) => Buffer.from(s).toString('base64'), decrypt: (s) => Buffer.from(s, 'base64').toString() };

/** The app without windows; the hands write down what they are told. `says`: what the screen answers to a step. */
function app({ settings = {}, says = () => 'Screen 2, 800×500 pixels.', ai = false } = {}) {
  const x = { did: [], events: [], runs: [], dir: fs.mkdtempSync(path.join(os.homedir(), 'onward-')) }; x.store = createStore({ dir: x.dir, cipher }); x.store.set({ agreed: true, ...settings }); const said = (t, isError = false) => ({ content: [{ type: 'text', text: t }], ...(isError ? { isError } : {}) }); let end = null;
  const hands = { call: async (name, a = {}) => { if (name === 'swoopdive_start') return said('Job started, 800×500 pixels.'); if (name === 'swoopdive_stop') { x.stops = (x.stops || 0) + 1; return said('Job ended (stopped)'); } for (const s of a.steps || [a]) x.did.push(s); const w = says(a, x.did.length); return typeof w === 'string' ? said(w) : w; }, close: async () => {}, hush: async () => {} };
  const driver = () => ({ installed: () => ai, here: () => true, warm() {}, close() {}, busy: () => !!end, steer: () => ({ ok: true }), stop() { if (end) end({ status: 'stopped', message: '', actions: 0, ms: 1 }); }, run: (o) => { x.runs.push(o.task); o.onEvent({ kind: 'started', task: o.task }); return new Promise((r) => { end = (e) => { end = null; o.onEvent({ kind: 'ended', ...e }); r(e); }; x.end = end; }); } });
  const core = { sending: require('../src/sending'), secrets: require('../src/secrets'), memory: require('../src/memory'), gate: { isBrowser: () => true }, createRealtime: () => ({}), createClaudeDriver: driver, createAgent: () => ({ native: {}, close: async () => {}, hold: async () => true, warm() {}, stop() {} }) };
  const tools = { createBadge: () => ({ hide() {}, pointer() {}, show() {}, dim() {} }), createSign: () => ({ hud: {}, emit() {} }), askWithDialog: async () => true, createSwoopDiveTools: () => hands };
  x.service = createService({ core, tools, store: x.store, cipher, dir: x.dir, platform: 'darwin', installed: async () => true, emit: (e) => { x.events.push(e); if (x.voice) x.voice.aloud(e); }, access: { list: () => [], open() {} }, entry: { command: 'c', args: [], env: {} }, claudeFile: path.join(x.dir, 'c.json') });
  x.last = (k) => x.events.filter((e) => e.kind === k).pop(); return x;
}

test('the words: what goes on by itself, and what is a job for an AI', () => {
  for (const [t, dir, pace] of [['Start scrolling down', 1, 2], ['keep scrolling', 1, 2], ['scroll up by itself, please', -1, 2], ['scroll down slowly', 1, 1], ['start scrolling fast', 1, 4], ['fang an nach oben zu scrollen', -1, 2], ['নিচে স্ক্রল করতে থাকো', 1, 2], ['ऊपर स्क्रॉल करते रहो', -1, 2]]) assert.deepStrictEqual(onward.asked(t), { action: 'roll', dir, pace }, t);
  for (const t of ['start dictation', "keep listening while I'm dictating a tweet", 'write everything I say', 'Diktat starten', 'আমি যা বলি লেখো']) assert.deepStrictEqual(onward.asked(t), { action: 'write' }, t);
  for (const t of ['scroll down', 'scroll down until you find the price', 'keep scrolling until you see the comments', 'dictate a letter to my landlord', 'write what I say to Anna in the chat', 'start Spotify', 'open Calculator']) assert.strictEqual(onward.asked(t), null, t);
  for (const t of ['stop scrolling', 'Stop the scrolling, please.', 'stop dictating', 'hör auf zu scrollen', 'স্ক্রল বন্ধ করো']) assert.ok(isStop(t), t); assert.deepStrictEqual(['Faster!', 'a bit slower please', 'up', 'scroll down', 'faster cars'].map(paceOf), ['faster', 'slower', 'up', 'down', '']); assert.strictEqual(paceOf('Scroll out'), 'up', 'what the speech model writes for a short “scroll up”');
  for (const t of ['read this aloud', 'Read it to me', 'read me the newest tweet', 'lies mir das vor', 'এটা পড়ে শোনাও']) assert.ok(onward.aloud(t), t); for (const t of ["don't read it aloud", 'read this and answer', 'read the tweet and send it to me', 'open the read me file']) assert.ok(!onward.aloud(t), t);
});

test('"start scrolling down": it goes on without an AI, other words change it, and "stop scrolling" ends it at once', async () => {
  const x = app(); const r = await x.service.say('Start scrolling down'); assert.deepStrictEqual([r.ok, r.quick], [true, true]); await until(() => x.did.length >= 2); assert.ok(x.did.every((s) => s.action === 'scroll' && s.dy === 2)); assert.strictEqual(x.service.onward(), 'roll');
  assert.deepStrictEqual((({ ok, did }) => ({ ok, did }))(await x.service.say('faster')), { ok: true, did: 'roll' }); const n = x.did.length; await until(() => x.did.length > n + 1); assert.strictEqual(x.did[x.did.length - 1].dy, 3); await x.service.say('up'); const m = x.did.length; await until(() => x.did.length > m + 1); assert.ok(x.did[x.did.length - 1].dy < 0);
  const t0 = Date.now(); assert.strictEqual((await x.service.say('stop scrolling')).did, 'stop'); await until(() => !x.service.busy()); assert.ok(Date.now() - t0 < 300, `${Date.now() - t0} ms`); const k = x.did.length; await rest(1100); assert.strictEqual(x.did.length, k, 'nothing moves after that'); assert.strictEqual(x.service.onward(), ''); assert.strictEqual(x.runs.length, 0); await x.service.close();
});

test('the page is at its end: the scrolling ends by itself; another order ends it too, and is done', async () => {
  let x = app({ says: () => 'Screen 3, 800×500 pixels. Nothing visible changed on the screen after that.' }); await x.service.say('keep scrolling fast'); await until(() => !x.service.busy(), 6000); assert.match(x.last('ended').message, /end of the page/); await x.service.close();
  x = app(); await x.service.say('keep scrolling'); await until(() => x.did.length); await x.service.say('new tab'); await until(() => x.did.some((s) => s.combo === 'cmd+t')); await until(() => !x.service.busy()); await x.service.close();
});

test('dictation: every piece is written where the cursor is, a pause ends nothing, and orders inside it are only words', async () => {
  const x = app(); await x.service.say('start dictation'); await until(() => x.last('say') && x.service.onward() === 'write'); for (const t of ['Hello everybody.', 'Open Calculator is what I said.', 'new line', 'Talk slower', 'scratch that', 'Bye.']) { assert.strictEqual((await x.service.say(t)).did, 'write'); await rest(30); }
  await until(() => x.did.some((s) => s.text === 'Bye.')); const typed = x.did.filter((s) => s.action === 'type').map((s) => s.text); assert.deepStrictEqual(typed, ['Hello everybody.', ' Open Calculator is what I said.', 'Talk slower', 'Bye.']); assert.strictEqual(x.did.filter((s) => s.combo === 'shift+return').length, 1); const back = x.did.filter((s) => s.combo === 'backspace'); assert.deepStrictEqual(back.map((s) => s.row.length), ['Talk slower'.length], 'all of it in one step'); assert.strictEqual(x.store.settings().talkSpeed, 1);
  x.service.say('And one more.'); x.service.say('And the last.'); await x.service.say('stop dictating'); await until(() => !x.service.busy()); assert.deepStrictEqual(x.did.filter((s) => s.action === 'type').map((s) => s.text).slice(-2), [' And one more.', ' And the last.'], 'what was said before the end is still written'); assert.match(x.last('ended').message, /Written down: 5 pieces/); await x.service.close();
});

test('what they ask to hear is read aloud although the voice is off, and only that', async () => {
  const x = app({ settings: { talks: 'off', voice: true }, ai: true }); const spoke = []; const engine = new EventEmitter(); Object.assign(engine, { postMessage() {}, kill() {} }); const models = { home: () => '', has: () => false, config: () => ({}), list: () => [], busy: () => null, stop() {}, hasWho: () => false };
  x.voice = createVoice({ store: x.store, service: x.service, models, spawn: () => engine, emit: (e) => { if (e.kind === 'speak') spoke.push(e.text); }, mic() {}, show() {} });
  const job = async (t, message) => { const n = x.runs.length; assert.ok((await x.service.say(t)).ok); await until(() => x.runs.length > n); x.end({ status: 'done', message, actions: 1, ms: 5 }); await until(() => !x.service.busy()); };
  await job('what does this page say about parking', 'Two hours are free.'); assert.deepStrictEqual(spoke, []); await job('read this tweet aloud', 'So happy to read this, Nick!'); assert.deepStrictEqual(spoke, ['So happy to read this, Nick!']); await job('and who wrote it', 'Akron Logic did.'); assert.strictEqual(spoke.length, 1, 'only when it is asked for'); await x.service.close();
});

test('the ear: while something goes on no name is needed for its words, and everything else that is said stays unheard', async () => {
  let text = ''; const out = []; const ears = createEars({ platform: 'darwin', emit: (e) => out.push(e), write: async () => text, vad: { accept: (s) => Math.abs(s[0]) > 0.01, reset() {} } }); ears.wake(true);
  const say = async (t) => { text = t; out.length = 0; const part = (v, n) => { for (let i = 0; i < n; i++) ears.hear(new Float32Array(RATE / 10).fill(v)); }; part(0.5, 10); await rest(5); for (let i = 0; i < 30; i++) { part(0, 1); await rest(1); } return out.filter((e) => e.kind === 'onward' || e.kind === 'stop').map((e) => [e.kind, e.text]); };
  assert.deepStrictEqual(await say('faster'), []); ears.onward('roll'); assert.deepStrictEqual(await say('faster'), [['onward', 'faster']]); assert.deepStrictEqual(await say('did you see the match yesterday'), []); assert.deepStrictEqual(await say('stop scrolling'), [['stop', 'stop scrolling']]);
  ears.onward('write'); assert.deepStrictEqual(await say('Dear Anna, thank you'), [['onward', 'Dear Anna, thank you']]); assert.deepStrictEqual(await say('stop dictating'), [['stop', 'stop dictating']]); ears.onward(''); assert.deepStrictEqual(await say('Dear Anna, thank you'), []);
});

test("the user's own commands: written in the settings or made by voice, they do what stands behind them, also a stop", async () => {
  const x = app({ ai: true }); const c = (p) => x.service.call('words', p); assert.deepStrictEqual(await c({ action: 'put', say: 'Movie time!', does: 'new tab' }), { ok: true, say: 'Movie time', does: 'new tab' });
  await x.service.say('movie time'); await until(() => x.did.some((s) => s.combo === 'cmd+t') && !x.service.busy()); assert.strictEqual(x.runs.length, 0, 'no AI for that');
  for (const [say, w, does] of [['When I say good morning, open my mail and read me what is new.', 'good morning', 'open my mail and read me what is new'], ['whenever I say chup do stop', 'chup', 'stop'], ['Wenn ich Feierabend sage, dann schließ alle Fenster', 'feierabend', 'schließ alle Fenster'], ['আমি জলদি বললে তুমি faster', 'জলদি', 'faster']]) { const r = await x.service.say(say); assert.ok(r.ok, r.error); assert.strictEqual(r.did, 'setting'); assert.strictEqual(((await c({})).list.find((y) => y.say.toLowerCase() === w) || {}).does, does); }
  await x.service.say('Good morning'); await until(() => x.runs.length); assert.match(x.runs[0], /open my mail/); assert.deepStrictEqual(x.service.short(), { stop: ['chup'], pace: ['জলদি'] }); assert.strictEqual((await x.service.say('chup')).did, 'stop'); await until(() => !x.service.busy());
  for (const [p, why] of [[{ say: 'stop', does: 'new tab' }, /always stops/], [{ say: 'x', does: 'new tab' }, /what you want to say/], [{ say: 'hello there', does: '' }, /what SwoopDive is to do/], [{ say: 'Hello', does: 'hello' }, /same twice/]]) assert.match((await c({ action: 'put', ...p })).error, why);
  assert.ok((await c({ action: 'put', was: 'movie time', say: 'film time', does: 'new window' })).ok); const l = (await c({})).list.map((y) => y.say); assert.ok(l.includes('film time') && !l.includes('Movie time')); assert.ok((await c({ action: 'drop', say: 'chup' })).ok); assert.match((await x.service.say('forget the command good morning')).why, /is gone/); assert.strictEqual((await c({})).list.length, 3);
  assert.ok((await c({ action: 'put', say: 'ping one', does: 'ping two' })).ok && (await c({ action: 'put', say: 'ping two', does: 'ping one' })).ok); assert.ok(['ping one', 'ping two'].includes(x.service.means('ping one')), 'round in a circle ends'); await x.service.close();
});

test('the list of what can be said: every line of it is understood, on every system', () => {
  const { GROUPS } = require('../app/lib/voice-list'); const w = require('../app/lib/words'); const quick = require('../app/lib/quick'); const { understand } = require('../app/lib/own-settings'); const { createOwnWords } = require('../app/lib/own-words'); let kept = []; const own = createOwnWords({ get: () => kept, set: (l) => { kept = l; } });
  const by = { name: () => true, stop: w.isStop, pause: w.isPause, goon: w.isGoOn, quick: (t) => ['darwin', 'win32', 'linux'].every((p) => quick.parse(t, p)), onward: onward.asked, pace: w.paceOf, piece: onward.piece, aloud: onward.aloud, set: (t) => understand(t, { talks: 'off' }), own: (t) => (own.said(t) || {}).ok };
  let n = 0; for (const [, l] of GROUPS) for (const [say, , part] of l) { assert.ok(by[part](say), `${part}: ${say}`); n++; } assert.ok(n > 55, String(n));
  assert.deepStrictEqual([understand('only read aloud when I ask you to').set, understand("don't talk unless I ask").set, understand('only talk when I talk to you').set], [{ talks: 'off' }, { talks: 'off' }, { talks: 'asked' }]);
});

test('a sentence that only tells something makes no command, and in the middle of a job it belongs to the job; in a dictation the own words are only words', async () => {
  const x = app({ ai: true }); for (const t of ['When I say hello, the app crashes', 'when I say yes, it does nothing', 'Wenn ich ja sage, die App stürzt ab']) { const n = x.runs.length; await x.service.say(t); await until(() => x.runs.length > n); assert.deepStrictEqual((await x.service.call('words')).list, [], t); assert.match((await x.service.say('when I say go, press Send')).did, /steer/); assert.deepStrictEqual((await x.service.call('words')).list, []); x.end({ status: 'done', message: 'ok', actions: 0, ms: 1 }); await until(() => !x.service.busy()); }
  await x.service.call('words', { action: 'put', say: 'good morning', does: 'new tab' }); await x.service.call('words', { action: 'put', say: 'enough now', does: 'stop' }); await x.service.say('start dictation'); await until(() => x.service.onward() === 'write'); await x.service.say('Good morning'); await until(() => x.did.some((s) => s.text === 'Good morning')); assert.strictEqual((await x.service.say('enough now')).did, 'stop'); await until(() => !x.service.busy()); await x.service.close();
});

test('the ear: a breath in a dictation ends nothing, "new line" is taken at once, and a long sentence keeps its beginning', async () => {
  let text = ''; let longest = 0; const out = []; let at = 0; const ears = createEars({ platform: 'darwin', emit: (e) => out.push({ ...e, at }), write: async (w) => { longest = Math.max(longest, w.length / RATE); return text; }, vad: { accept: (s) => Math.abs(s[0]) > 0.01, reset() {} } }); ears.wake(true); ears.onward('write');
  const go = async (v, s) => { for (let i = 0; i < s * 10; i++) { ears.hear(new Float32Array(RATE / 10).fill(v)); at += 100; await rest(1); } }; const got = () => out.filter((e) => e.kind === 'onward').map((e) => e.text);
  text = 'Dear Anna'; await go(0.5, 1); await go(0, 0.6); assert.deepStrictEqual(got(), [], 'a breath'); text = 'Dear Anna, thank you for the flowers.'; await go(0.5, 2); await go(0, 2); assert.deepStrictEqual(got(), ['Dear Anna, thank you for the flowers.']);
  text = 'new line'; await go(0.5, 0.6); const t0 = at; await go(0, 1.5); const e = out.filter((x) => x.kind === 'onward').pop(); assert.strictEqual(e.text, 'new line'); assert.ok(e.at - t0 <= 700, `${e.at - t0} ms`);
  longest = 0; text = 'A long thought'; await go(0.5, 18); await go(0, 1.5); assert.ok(longest > 17, `${longest} s were kept`); assert.strictEqual(got().pop(), 'A long thought');
});
