'use strict';
/** Small questions that are answered at once, and "only listen to my English": what is said in another language was not meant for SwoopDive. */
require('./helpers/seal');
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const os = require('os'); const path = require('path');
const { asked, answer } = require('../app/lib/everyday'); const { foreign } = require('../src/language'); const { understand, opens, createOwnSettings } = require('../app/lib/own-settings'); const { createStore } = require('../app/lib/store'); const quick = require('../app/lib/quick'); const { createService } = require('../app/lib/service');
const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'everyday-')); const rest = (ms = 0) => new Promise((r) => setTimeout(r, ms)); const HOUR = 3600000;
const cipher = { encrypt: (s) => Buffer.from(s).toString('hex'), decrypt: (s) => Buffer.from(s, 'hex').toString() };

/** The app without windows; the AI is made up. */
function desk({ dir = temp(), past = [], settings = {} } = {}) {
  const x = { dir, runs: [], events: [], steers: [] }; let end = null; let on = null; x.store = createStore({ dir, cipher }); x.store.set({ historyDays: 0, ...settings });
  for (const [ago, task, message] of past) x.store.past({ at: Date.now() - ago * HOUR, ms: 60000, task, app: '', status: 'done', message, by: 'claude' });
  const core = { secrets: require('../src/secrets'), memory: require('../src/memory'), sending: require('../src/sending'), gate: { isBrowser: () => false }, createAgent: () => ({ native: {}, close: async () => {}, hold: async () => true }),
    createClaudeDriver: (o1) => ({ installed: () => true, here: () => true, warm() {}, close() {}, busy: () => !!end, steer: (t) => { x.steers.push(t); return { ok: true }; }, stop: () => { x.finish({ status: 'stopped', message: 'You stopped it.' }); return true; },
      run: (o) => { o1.tools(); x.runs.push({ ...o, hint: o.before() }); on = o.onEvent; on({ kind: 'started', task: o.task }); return new Promise((r) => { end = r; }); } }) };
  x.finish = (e) => { const f = end; end = null; const r = { actions: 2, ms: 900, status: 'done', message: 'Done.', ...e }; on({ kind: 'ended', ...r }); f(r); };
  const tools = { createBadge: () => ({ hide() {} }), createSign: () => ({ hud: {} }), askWithDialog: async () => false, createSwoopDiveTools: () => ({ hold: async () => true, call: async () => ({ content: [{ type: 'text', text: 'Done. Picture 1, 100×100 pixels.' }] }), close: async () => {} }) };
  x.service = createService({ core, tools, store: x.store, cipher, dir, platform: 'darwin', browserMs: 20, installed: async () => true, emit: (e) => x.events.push(e), access: { list: () => [], open() {} }, entry: { command: 'c', args: [], env: {} }, claudeFile: path.join(dir, 'c.json') });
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

test('"only listen to my English" is understood in many words and languages, and taken back', () => {
  for (const [t, l] of [['only respond to my English commands', ['en']], ['only response to my english command', ['en']], ['ignore other languages', ['en']], ['only listen to English and German', ['en', 'de']], ['Hör nur auf Deutsch', ['de']], ['ignoriere andere Sprachen', ['de']], ["n'écoute que l'anglais", ['en']], ['ignore les autres langues', ['fr']], ['escucha solo español', ['es']], ['ouça só português', ['pt']], ['ignora le altre lingue', ['it']], ['सिर्फ़ हिंदी सुनो', ['hi']], ['শুধু আমার ইংরেজি কমান্ড শোনো', ['en']], ['অন্য ভাষা উপেক্ষা করো', ['bn']]]) assert.deepStrictEqual((understand(t) || {}).only, l, t);
  for (const t of ['listen to every language again', 'stop ignoring other languages', 'hör wieder auf alle Sprachen']) { assert.strictEqual((understand(t) || {}).hear, '', t); assert.ok(opens(t), t); }
  for (const t of ['only listen to the English podcast', 'write the answer in English', 'listen to the English song', 'translate this into English']) assert.ok(!(understand(t) || {}).only, t);
});

test('it is remembered, and "every language" opens it again', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'only-')); const cipher = { encrypt: (s) => Buffer.from(s).toString('hex'), decrypt: (s) => Buffer.from(s, 'hex').toString() }; let store = createStore({ dir, cipher }); const own = () => createOwnSettings({ settings: () => store.settings(), set: async (p) => { store.set(p); return { ok: true }; } });
  try {
    const r = await own().said('only listen to my English'); assert.ok(r.ok); assert.match(r.why, /only listen to English/); store = createStore({ dir, cipher }); assert.deepStrictEqual(store.settings().onlyLanguages, ['en'], 'after a restart');
    await own().said('listen for German'); assert.deepStrictEqual(store.settings().onlyLanguages, ['en', 'de'], 'a language that is asked for is heard'); assert.match((await own().said('listen to every language again')).why, /every language/); assert.deepStrictEqual(store.settings().onlyLanguages, []);
    store.set({ onlyLanguages: ['en', 'en', 'x!', 7, 'de'] }); assert.deepStrictEqual(store.settings().onlyLanguages, ['en', 'de']); store.set({ onlyLanguages: 'en' }); assert.deepStrictEqual(store.settings().onlyLanguages, []);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('what is said in another language is told from an order in the user’s own', () => {
  for (const t of ['open the calculator', 'louder', 'yes', 'Spotify', 'call Marta', 'New York', 'book a table at La Traviata for two', 'write Guten Morgen to Anna', 'play La Vie en rose', 'text Anna ich komme heute später', 'Marta Kowalska', 'dark mode', 'merge both spreadsheets', 'who is Karl Lagerfeld']) assert.strictEqual(foreign(t, ['en']), false, t);
  for (const t of ['Kannst du mir bitte das Salz geben', 'Was gibt es heute zum Essen', 'তুমি কেমন আছো', 'खाना खा लिया क्या', 'Oggi andiamo al mare con la mamma', '¿Dónde está mi teléfono?', 'On mange quoi ce soir', 'Привет, как дела', '今天天气很好', 'Waar is mijn telefoon', 'مرحبا كيف حالك']) assert.strictEqual(foreign(t, ['en']), true, t);
  for (const [t, f] of [['such einen Zug nach Bern', false], ['spiel La Vie en rose', false], ['Dienstag um neun', false], ['what are we having for dinner', true], ['Je ne sais pas où il est', true]]) assert.strictEqual(foreign(t, ['de']), f, t);
  for (const [t, f] of [['ক্যালকুলেটর খোলো', false], ['open the door please', true]]) assert.strictEqual(foreign(t, ['bn']), f, t); assert.strictEqual(foreign('Was gibt es heute zum Essen', []), false, 'every language'); assert.strictEqual(foreign('Was gibt es heute zum Essen', ['en', 'de']), false);
});

test('its own voice becomes quieter and louder; at its loudest the computer is turned up', () => {
  assert.deepStrictEqual(understand('speak quieter', { talkLoud: 100 }).set, { talkLoud: 75 }); assert.deepStrictEqual(understand('speak louder', { talkLoud: 50 }).set, { talkLoud: 75 }); assert.strictEqual(understand('speak louder', { talkLoud: 100 }), null); assert.ok(quick.parse('speak louder', 'darwin').every((s) => s.combo === 'volumeup'));
  assert.deepStrictEqual(understand('shut up').set, { talks: 'off' }); assert.deepStrictEqual(understand("only write, don't speak").set, { talks: 'off' });
});

test('"only my language" is understood in that language too, and so is the way back; an order about music or a page is none', () => {
  const only = (t) => (understand(t, {}) || {}).only; const all = (t) => (understand(t, {}) || {}).hear;
  for (const [t, l] of Object.entries({ 'only respond to my Bengali commands': 'bn', 'only response to my chinese': 'zh', 'respond only to Chinese and Arabic': 'ar zh', 'শুধু আমার বাংলা কথা শোনো': 'bn', '只听我的中文': 'zh', '請只聽中文': 'zh', '只听中文和英文': 'en zh', 'استمع فقط إلى العربية': 'ar', 'استجب فقط للعربية': 'ar', 'اسمع العربية والانجليزية فقط': 'en ar', 'لا تستمع إلا إلى العربية': 'ar', 'sadece Türkçe komutlarımı dinle': 'tr', 'слушай только русский': 'ru', 'только слушай русский': 'ru', '日本語と英語だけ聞いてください': 'en ja', '내 한국어 명령만 들어줘': 'ko' })) assert.deepStrictEqual((only(t) || []).slice().sort(), l.split(' ').sort(), t);
  for (const t of ['听所有语言', 'استمع إلى كل اللغات', 'tüm dilleri dinle', 'слушай все языки', 'すべての言語を聞いて', '모든 언어를 들어', 'সব ভাষা শোনো', 'सभी भाषाएँ सुनो', 'écoute toutes les langues', 'escucha todos los idiomas', 'ouça todos os idiomas', 'ascolta tutte le lingue']) assert.strictEqual(all(t), '', t);
  for (const t of ['استمع إلى العربية', 'اسمع موسيقى عربية', '听音乐', '只听中文歌', '打开中文网站', 'only listen to Arabic music', 'sadece bir dosya aç', 'слушай русский рок', '日本語のサイトを開いて', '한국어 사이트 열어']) assert.strictEqual(understand(t, {}), null, t);
  const { foreign } = require('../src/language'); for (const [t, a, is] of [['打开计算器', 'zh', false], ['打开计算器', 'ar', true], ['افتح الآلة الحاسبة', 'ar', false], ['کیلکولیٹر کھولو', 'ar', true], ['کیلکولیٹر کھولو', 'ur', false], ['ক্যালকুলেটর খোলো', 'bn', false], ['open the calculator', 'bn', true], ['calculator open koro', 'bn', false], ['mail kholo aur dikhao', 'hi', false], ['WhatsApp', 'zh', false], ['計算機を開いて', 'zh', true]]) assert.strictEqual(foreign(t, [a]), is, `${t} / ${a}`);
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

test('voice: another language is passed over in silence, a stop word counts in every one, and the way back is always open', async () => {
  const { createVoice } = require('../app/lib/voice'); const x = { said: [], events: [], posts: [], busy: false, stops: 0 }; const store = createStore({ dir: temp(), cipher }); store.set({ voice: true, voiceStay: false, voiceWake: true, talks: 'off', onlyLanguages: ['en'] }); let hears = null;
  const models = { home: (id) => `/${id}`, has: () => true, config: (id) => ({ id }), vadFile: 'v', list: () => [{ id: 'quick', has: true }], busy: () => null, stop() {}, drop() {}, get: async () => {}, whoFile: 'w', hasWho: () => false, getWho: async () => {}, dropWho() {} };
  const service = { busy: () => x.busy, stop: async () => { x.stops++; x.busy = false; return { ok: true }; }, say: async (t) => { x.said.push(t); return { ok: true, did: 'run' }; } };
  const v = createVoice({ store, service, models, spawn: () => ({ postMessage: (m) => x.posts.push(m), on: (k, f) => { if (k === 'message') hears = f; }, kill() {} }), emit: (e) => x.events.push(e), mic() {}, idleMs: 30 }); const heard = async (text, id) => { hears({ kind: 'wake', id }); hears({ kind: 'partial', id, text }); hears({ kind: 'final', id, text }); await rest(5); }; v.apply();
  await heard('Was gibt es heute zum Essen', 'a'); assert.deepStrictEqual(x.said, []); assert.ok(!x.events.some((e) => /Essen/.test(e.text || '')), 'it does not even stand on the screen'); assert.match(x.events.filter((e) => e.passed).pop().passed, /English.*every language/s);
  await heard('open the calculator', 'b'); assert.deepStrictEqual(x.said, ['open the calculator']); x.busy = true; await heard('Stopp', 'c'); assert.strictEqual(x.stops, 1, 'a stop word in another language'); await heard('hör wieder auf alle Sprachen', 'd'); assert.deepStrictEqual(x.said, ['open the calculator', 'hör wieder auf alle Sprachen']);
  store.set({ onlyLanguages: [] }); await heard('Was gibt es heute zum Essen', 'e'); assert.strictEqual(x.said.length, 3, 'every language again'); v.close();
});

test('voice: a language that the listening part does not know: another part is fetched, everything is heard as before until it is here, and from then on only that language', async () => {
  const { createVoice } = require('../app/lib/voice'); const { createOwnSettings } = require('../app/lib/own-settings'); const x = { said: [], events: [], posts: [] }; const store = createStore({ dir: temp(), cipher }); store.set({ voice: true, voiceStay: false, voiceWake: true, talks: 'off', voiceModel: 'quick' }); let hears = null; let here = null; const got = new Set(['quick']);
  const list = () => [{ id: 'quick', name: 'Quick', bytes: 3e8, languages: ['en', 'de'] }, { id: 'precise', name: 'Precise', bytes: 56e7, languages: ['en', 'de', 'bn', 'zh', 'ar'] }, { id: 'world', name: 'Worldwide', bytes: 78e7, languages: null }].map((m) => ({ ...m, has: got.has(m.id) }));
  const models = { home: (id) => `/${id}`, has: (id) => got.has(id), config: (id) => ({ id }), vadFile: 'v', list, busy: () => null, stop() {}, drop() {}, get: (id) => { x.wants = id; return new Promise((r) => { here = () => { got.add(id); r(); }; }); }, whoFile: 'w', hasWho: () => false, getWho: async () => {}, dropWho() {} };
  let v = null; const service = { busy: () => false, stop: async () => ({ ok: true }), say: async (t) => { x.said.push(t); return { ok: true, did: 'run' }; }, call: async (op, patch) => { if (op === 'set') { store.set(patch); v.apply(); } return { ok: true }; } };
  v = createVoice({ store, service, models, spawn: () => ({ postMessage: (m) => x.posts.push(m), on: (k, f) => { if (k === 'message') hears = f; }, kill() {} }), emit: (e) => x.events.push(e), mic() {}, idleMs: 30 }); const heard = async (text, id) => { hears({ kind: 'wake', id }); hears({ kind: 'partial', id, text }); hears({ kind: 'final', id, text }); await rest(5); }; v.apply();
  const own = createOwnSettings({ settings: () => store.settings(), set: (p) => service.call('set', p), hears: (l, least) => v.learns(l, least) }); const r = await own.said('only listen to my Bengali'); assert.strictEqual(r.ok, true); assert.match(r.why, /only listen to Bengali.*“Precise”.*downloaded.*Until then I listen as before/s); assert.strictEqual(x.wants, 'precise'); assert.deepStrictEqual(store.settings().onlyLanguages, ['bn']);
  await heard('open the calculator', 'a'); assert.deepStrictEqual(x.said, ['open the calculator'], 'nobody is left without ears');
  here(); for (let i = 0; i < 200 && store.settings().voiceModel !== 'precise'; i++) await rest(5); assert.strictEqual(store.settings().voiceModel, 'precise', 'it is in use as soon as it is here'); await heard('open the calculator', 'b'); assert.strictEqual(x.said.length, 1, 'English is ignored now'); await heard('ক্যালকুলেটর খোলো', 'c'); assert.deepStrictEqual(x.said, ['open the calculator', 'ক্যালকুলেটর খোলো']);
  const load = () => x.posts.filter((p) => p.op === 'load' || p.op === 'language').pop().lang; assert.strictEqual(load(), '', 'Bengali: it finds out by itself what is spoken'); await own.said('only listen to my Chinese'); assert.strictEqual(load(), 'zh', 'Chinese is told'); const two = await own.said('respond only to Chinese and Arabic'); assert.strictEqual(load(), ''); assert.ok(two.ok && !/download/.test(two.why)); assert.strictEqual(store.settings().voiceModel, 'precise'); const urdu = await own.said('only listen to Urdu'); assert.match(urdu.why, /Worldwide/); v.close();
});
