'use strict';
require('./helpers/seal');
/** The natural voices for the languages of India: whose voice it is, what is written for them, which part is loaded, and how they come to the computer. */
const test = require('node:test'); const assert = require('node:assert');
const { prepared, SPEAKERS } = require('../app/lib/indian-voices'); const { createMouth, SPEAKS, needsIndia } = require('../app/lib/mouth'); const { INDIA } = require('../app/lib/models'); const { createVoice } = require('../app/lib/voice'); const { createOwnSettings } = require('../app/lib/own-settings');
const rest = (ms = 0) => new Promise((r) => setTimeout(r, ms));
function desk({ parts = ['talk', 'india'], ...settings } = {}) {
  const x = { posts: [], events: [], killed: 0 }; const s = { talks: 'always', talkVoice: 'F5', talkSpeed: 1, talkTone: 'natural', answerLanguage: '', ...settings };
  x.mouth = createMouth({ store: { settings: () => s }, models: { has: (id) => parts.includes(id), config: (id) => ({ part: id }) }, emit: (e) => x.events.push(e), idleMs: 40, waitMs: 60, spawn: () => ({ postMessage: (m) => x.posts.push(m), on() {}, kill() { x.killed++; } }) });
  return x;
}

test('indian voices: numbers become words, English names the letters of the language, and no sign is left that would only be noise', () => {
  assert.strictEqual(prepared('দুপুর ৩টায় আপনার ২টি মিটিং আছে।', 'bn'), 'দুপুর তিনটায় আপনার দুইটি মিটিং আছে'); assert.strictEqual(prepared('1,250 টাকা, 2,50,000', 'bn'), 'এক হাজার দুইশো পঞ্চাশ টাকা, দুই লাখ পঞ্চাশ হাজার'); assert.strictEqual(prepared('আমি Facebook খুলেছি।', 'bn'), 'আমি ফেসবুক খুলেছি');
  for (const [lang, script] of [['bn', /\p{Script=Bengali}/u], ['as', /\p{Script=Bengali}/u], ['mr', /\p{Script=Devanagari}/u], ['ne', /\p{Script=Devanagari}/u], ['pa', /\p{Script=Gurmukhi}/u], ['ta', /\p{Script=Tamil}/u], ['te', /\p{Script=Telugu}/u], ['kn', /\p{Script=Kannada}/u], ['ml', /\p{Script=Malayalam}/u]]) {
    const t = prepared('SwoopDive, Report.pdf, McKinsey, 129 MB, 3.5%, 10:30, https://example.com/a_b?', lang); assert.ok(!/[A-Za-z0-9]/.test(t), `${lang}: ${t}`); assert.ok([...t].every((c) => /[\s,.]/.test(c) || script.test(c) || /\p{Script=Inherited}/u.test(c)), `${lang}: ${t}`); assert.ok(!/undefined|NaN/.test(t));
  }
  assert.strictEqual(prepared('…', 'bn'), ''); assert.strictEqual(prepared('મેં તમારા માટે ખોલ્યું છે', 'gu'), 'में तमारा माटे खोल्युं छे');
});

test('indian voices: a woman or a man as chosen, each part in its own process, and the first word is not waited for longer than before', () => {
  const x = desk(); assert.strictEqual(x.mouth.say({ text: 'মেইল তৈরি। পাঠাব?', lang: 'bn' }), true); assert.deepStrictEqual(x.posts.map((p) => p.op), ['load', 'say']); assert.strictEqual(x.posts[0].model.part, 'india'); assert.deepStrictEqual([x.posts[1].sid, x.posts[1].lang], [SPEAKERS.bn[0], 'bn']); assert.ok(x.posts[1].pieces.every((p) => !/[।?]$/.test(p)));
  x.mouth.say({ text: 'The mail is ready now.', lang: 'en' }); assert.deepStrictEqual(x.posts.slice(2).map((p) => p.op), ['load', 'say']); assert.strictEqual(x.posts[2].model.part, 'talk'); x.mouth.say({ text: 'মেইল গেছে।', lang: 'bn' }); assert.strictEqual(x.posts.length, 5, 'both stay loaded for a while');
  const m = desk({ talkVoice: 'M2' }); m.mouth.say({ text: 'মেইল তৈরি।', lang: 'bn' }); assert.strictEqual(m.posts[1].sid, SPEAKERS.bn[1]); m.mouth.say({ text: 'મેઇલ તૈયાર છે.', lang: 'gu' }); assert.deepStrictEqual([m.posts[2].model.part, m.posts[3].lang], ['talk', 'hi']);
  const w = desk({ answerLanguage: 'bn' }); w.mouth.warm(); assert.strictEqual(w.posts[0].model.part, 'india'); x.mouth.close(); m.mouth.close(); w.mouth.close();
});

test('indian voices: without that part the computer’s own voice reads, and "system" stays "system"', () => {
  const x = desk({ parts: ['talk'] }); assert.strictEqual(x.mouth.say({ text: 'মেইল তৈরি।', lang: 'bn' }), false); assert.strictEqual(x.mouth.can('bn'), false); assert.strictEqual(x.mouth.can('gu'), true); assert.strictEqual(desk({ talkVoice: 'system' }).mouth.say({ text: 'মেইল তৈরি।', lang: 'bn' }), false);
  assert.ok(SPEAKS.has('bn') && SPEAKS.has('gu') && !SPEAKS.has('ur') && needsIndia('ta') && !needsIndia('hi') && !needsIndia('gu')); assert.match(INDIA.credit, /AI4Bharat.*CC BY 4\.0/); assert.match(INDIA.sha256, /^[0-9a-f]{64}$/); assert.deepStrictEqual(Object.keys(INDIA.config('/x').vits).sort(), ['lengthScale', 'model', 'noiseScale', 'noiseScaleW', 'tokens']);
});

/** The voice service with parts that are there or are "downloaded" at once. */
function voice({ here = [], fails = [], stopped = false, ...settings } = {}) {
  const x = { events: [], got: [], sent: [], hears: () => {}, here: new Set(here) }; const s = { voice: false, talks: 'off', talkVoice: 'system', talkSpeed: 1, talkTone: 'natural', answerLanguage: '', voiceLanguage: '', voiceModel: 'precise', callName: 'SwoopDive', ...settings }; x.s = s;
  const part = (id, bytes) => () => ({ has: x.here.has(id), bytes, credit: id, licence: 'https://example.com' });
  const models = { list: () => [{ id: 'precise', bytes: 560e6, has: x.here.has('precise'), name: 'Precise', languages: ['en', 'bn', 'hi'] }, { id: 'world', bytes: 787e6, has: x.here.has('world'), name: 'Worldwide', languages: null }], vadFile: '/none', config: () => ({}), has: (id) => x.here.has(id), home: (id) => id, talk: part('talk', 129e6), india: part('india', 117e6), busy: () => null, waits: () => [], stop() {}, drop: (id) => x.here.delete(id), hasWho: () => false, get: async (id) => { x.got.push(id); await rest(1); if (fails.includes(id)) throw new Error('The download broke off.'); if (stopped) throw Object.assign(new Error('stopped'), { stopped: true }); x.here.add(id); } };
  const store = { settings: () => s, set: (p) => Object.assign(s, p), voice: () => null, setVoice() {} }; x.voice = createVoice({ store, models, service: { call: async (op, p) => { assert.strictEqual(op, 'set'); Object.assign(s, p); return { ok: true }; }, state: () => ({}), busy: () => false, say: async () => ({ ok: true, did: 'nothing' }) }, spawn: () => ({ postMessage: (m) => x.sent.push(m), on: (k, f) => { if (k === 'message') x.hears = f; }, kill() {} }), emit: (e) => x.events.push(e), mic: () => {} });
  return x;
}

test('indian voices: one wish brings all that is needed for the language, says how much it is, and speaks when it is here', async () => {
  const x = voice(); const r = await x.voice.brings('talk', { lang: 'bn' }); assert.ok(r.ok); assert.match(r.why, /246 MB, once/); assert.match(r.why, /licence/); await rest(20); assert.deepStrictEqual(x.got.sort(), ['india', 'talk']); assert.deepStrictEqual([x.s.talks, x.s.talkVoice], ['always', 'F5']); const did = x.events.filter((e) => e.kind === 'voice_did'); assert.strictEqual(did.length, 1); assert.match(did[0].why, /\p{Script=Bengali}/u);
  const y = voice({ here: ['talk'], talkVoice: 'M1', talks: 'always' }); const q = await y.voice.brings('talk', { lang: 'ta', only: true }); assert.match(q.why, /natural voice for Tamil now, 117 MB/); await rest(20); assert.deepStrictEqual(y.got, ['india']); assert.strictEqual(y.s.talkVoice, 'M1'); assert.deepStrictEqual(await y.voice.brings('talk', { lang: 'ta', only: true }), { ok: true, why: '' });
  const z = voice({ here: ['talk'] }); assert.match((await z.voice.brings('talk', { lang: 'ur' })).why, /In Urdu the voice of this computer goes on reading/); assert.deepStrictEqual(z.got, []); for (const v of [x, y, z]) v.voice.close();
});

test('indian voices: whoever hears a natural voice gets one for the new language with the same sentence; whoever chose the computer’s voice keeps that', async () => {
  const asked = []; const s = { talks: 'always', answerLanguage: '' }; const make = (natural) => createOwnSettings({ settings: () => s, set: async (p) => { Object.assign(s, p); return { ok: true }; }, natural: () => natural, brings: async (id, o) => { asked.push([id, o]); return { ok: true, why: 'I am downloading it.' }; } });
  const r = await make(true).said('talk to me in Bengali'); assert.ok(r && r.ok); assert.deepStrictEqual(asked, [['talk', { lang: 'bn', only: true }]]); assert.match(r.why, /downloading/); asked.length = 0; await make(false).said('talk to me in Bengali'); assert.deepStrictEqual(asked, []);
});

test('the first page: with a name and one press everything that hears and talks comes by itself, and it says when it is ready', async () => {
  const x = voice(); assert.deepStrictEqual(x.voice.info().whole, { on: false, left: [], bytes: 806e6 }); const r = await x.voice.hello({ name: ' Kiri ' }); assert.ok(r.ok); assert.deepStrictEqual([x.s.welcomed, x.s.voiceAll, x.s.talks, x.s.voiceWake], [true, true, 'always', true]); assert.deepStrictEqual(x.voice.info().whole.left, ['talk', 'precise', 'india']);
  await rest(40); assert.deepStrictEqual(x.got.filter((id) => id !== 'spot'), ['talk', 'precise', 'india'], 'and what hears the own name'); assert.deepStrictEqual([x.s.voice, x.s.voiceModel], [true, 'precise']); assert.match(x.events.filter((e) => e.kind === 'voice_did').at(-1).why, /^I am ready\. Say “Hey /); assert.ok(x.events.some((e) => e.kind === 'speak' && /I am ready/.test(e.text)), 'it is said aloud, too'); assert.deepStrictEqual(x.voice.info().whole.left, []); x.voice.close();
  const q = voice(); await q.voice.hello({ name: 'Minu', voices: false }); await rest(10); assert.deepStrictEqual([q.got, q.s.welcomed, q.s.voiceAll, q.s.talks, q.s.voice], [[], true, false, 'off', false]); q.voice.close();
});

test('the first page: what listens already stays; what is stopped or removed does not come back; what breaks off is said once and goes on by itself', async () => {
  const x = voice({ here: ['quick'], voice: true, voiceModel: 'quick' }); await x.voice.hello({}); await rest(30); assert.deepStrictEqual(x.got, ['talk', 'india']); assert.strictEqual(x.s.voiceModel, 'quick'); x.voice.drop('india'); assert.strictEqual(x.s.voiceAll, false); x.voice.close();
  const w = voice({ here: ['talk', 'precise'] }); await w.voice.hello({}); await rest(20); assert.deepStrictEqual([w.s.voice, w.s.voiceModel], [true, 'precise'], 'what is on the disk already is turned on'); w.voice.reply({ ok: true, did: 'setting', why: 'I talk slower now.' }); assert.strictEqual(w.events.filter((e) => e.kind === 'speak').at(-1).text, 'I talk slower now.'); w.voice.close();
  const y = voice({ stopped: true }); await y.voice.hello({}); await rest(20); assert.deepStrictEqual([y.got, y.s.voiceAll], [['talk'], false]); await y.voice.fill(); assert.deepStrictEqual(y.got, ['talk']); y.voice.close();
  const z = voice({ fails: ['precise'] }); await z.voice.hello({}); await rest(20); assert.strictEqual(z.s.voiceAll, true); await z.voice.fill(); assert.deepStrictEqual(z.got, ['talk', 'precise', 'precise']); assert.strictEqual(z.events.filter((e) => e.kind === 'voice_did' && e.error).length, 1); z.voice.close();
});

test('the first page: only who is new sees it, or who has never said a name since it exists', () => {
  const fs = require('fs'); const os = require('os'); const path = require('path'); const { createStore, DEFAULTS } = require('../app/lib/store'); const from = (was) => { const dir = fs.mkdtempSync(path.join(os.homedir(), 'hello-')); if (was) fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify(was)); return createStore({ dir, cipher: null }).settings().welcomed; };
  assert.deepStrictEqual([from(null), from({ speed: 'fast' }), from({ welcomed: false }), from({ welcomed: true })], [false, true, false, true]); assert.deepStrictEqual([DEFAULTS.sends, DEFAULTS.payAsk, DEFAULTS.deleteAsk, DEFAULTS.approvals, DEFAULTS.systemQuestions], ['auto', 'never', 'never', 'task', true], 'everything is allowed from the first day');
});

test('the first page comes up by itself, also where an AI is there already and only the bar would be shown', () => {
  const main = require('fs').readFileSync(require('path').join(__dirname, '../app/main.js'), 'utf8'); const m = /let asksName = !testFile; const greets = (\(s\) => [^;]+);/.exec(main); assert(m); const greets = new Function('asksName', `return ${m[1]};`)(true);
  assert.deepStrictEqual([greets({ settings: { welcomed: false } }), greets({ settings: { welcomed: true } }), greets(null)], [true, false, true]); assert.match(main, /if \(!v \|\| !v\.who \|\| greets\(v\) \|\|.*showWindow\(\); else showBar/);
});

test('who talks with the natural voices gets the one for an Indian language by itself, the first time it is needed', async () => {
  const say = async (o, words, before) => { const v = voice({ talks: 'always', talkVoice: 'F5', ...o }); if (before) before(v.voice); for (let i = 0; i < 2; i++) { v.voice.aloud({ kind: 'ended', status: 'done', message: `${words}${i ? ' ।' : ''}` }); await rest(20); } v.voice.close(); return v.got; };
  assert.deepStrictEqual(await say({ here: ['talk'] }, 'কাজটা হয়ে গেছে'), ['india']); assert.deepStrictEqual(await say({ here: ['talk'] }, 'It is done.'), []); assert.deepStrictEqual(await say({ here: [] }, 'কাজটা হয়ে গেছে'), []);
  assert.deepStrictEqual(await say({ here: ['talk'], talkVoice: 'system' }, 'কাজটা হয়ে গেছে'), []); assert.deepStrictEqual(await say({ here: ['talk', 'india'] }, 'কাজটা হয়ে গেছে', (v) => v.drop('india')), [], 'removed by hand it does not come back');
});

test('what a person really said, written by the part with the most languages: mixed words are mended, Bengali in Hindi letters is known, and Hindi stays Hindi', () => {
  const { oneScript, meant, inLetters } = require('../app/lib/one-script'); // the first two are what the app wrote on 27 December 2026 for a person speaking Bengali
  assert.strictEqual(oneScript('তোমার নিজের s\u09c7ting থেকে দেখে না ওখানে আমাদের p\u09beসord ম\u09cd\u09beনেজাr আছে'), 'তোমার নিজের seting থেকে দেখে না ওখানে আমাদের pasord ম্যানেজার আছে');
  const said = 'फासवर्ट तुमही जान हो पासवर्ट मैनेजर थेके देखे नाओ'; assert.strictEqual(meant(said), 'bn'); assert.match(inLetters(said, 'bn'), /থেকে দেখে নাও$/); assert.doesNotMatch(inLetters(said, 'bn'), /[\u0900-\u097f]/);
  for (const hi of ['पासवर्ड मैनेजर से देख लो', 'मुझे फेसबुक खोल कर दो', 'यह बंद करो और नया टैब खोलो', 'कल सुबह नौ बजे मुझे याद दिलाना']) for (const home of ['', 'hi']) assert.strictEqual(meant(hi, home), '', `${hi} (${home})`); assert.strictEqual(meant('मुझे फेसबुक खोल कर दो', 'bn'), '', 'also after Bengali Hindi may be spoken');
  assert.strictEqual(meant('फेसबुक'), ''); assert.strictEqual(meant('फेसबुक', 'bn'), 'bn', 'one word alone is in the language of before'); assert.strictEqual(meant('আমার ফেসবুক খুলে দাও', 'hi'), ''); assert.strictEqual(meant('Open Facebook', 'bn'), '');
  for (const fine of ['Facebookে যাও', 'WhatsAppএর মেসেজ দেখাও', 'BongGo-তে যাও', 'ক্ষমা', 'Open the settings', 'रास्ता', 'ব্যাংক']) assert.strictEqual(oneScript(fine), fine);
});

test('who is heard to speak a language that “Precise” knows gets it instead of “Worldwide”, after the job and only once; a language it does not know stays', async () => {
  const run = async (text, o = {}) => { const v = voice({ here: ['precise', 'world'], voice: true, voiceModel: 'world', voiceAuto: true, ...o }); v.voice.begin({ mode: 'tap', from: 'win' }); v.sent.at(-1); v.hears({ kind: 'ready' }); v.hears({ kind: 'final', id: v.sent.filter((m) => m.op === 'begin').at(-1).args[1], text }); await rest(20); v.voice.close(); return v.s.voiceModel; };
  assert.strictEqual(await run('আমার ফেসবুক খুলে দাও'), 'precise'); assert.strictEqual(await run('Nipe habari za leo tafadhali', { voiceLanguage: 'sw' }), 'world'); assert.strictEqual(await run('আমার ফেসবুক খুলে দাও', { here: ['world'] }), 'world');
});

test('one clean alphabet for every language that was chosen, also where Arabic letters are mixed in', () => {
  const { oneScript } = require('../app/lib/one-script'); // written by the part with the most languages for Punjabi speech on 27 December 2026
  const pa = oneScript('مੈਂ ਤੁਹਾڈے ਲਈ فیسਬੁک کول لیا ਹاں', 'pa'); assert.doesNotMatch(pa, /[\u0600-\u06ff\u0900-\u0963]/); assert.match(pa, /^ਮੈਂ ਤੁਹਾਡੇ ਲਈ /); assert.strictEqual(oneScript('कम पूरा हो', 'pa'), 'ਕਮ ਪੂਰਾ ਹੋ');
  assert.strictEqual(oneScript('तमे केम छो', 'gu'), 'તમે કેમ છો'); assert.strictEqual(oneScript('پاس ورڈ کھولو', 'ur'), 'پاس ورڈ کھولو', 'Urdu stays Urdu'); assert.strictEqual(oneScript('میں توہاڈے لئی', 'pa'), 'میں توہاڈے لئی', 'all of it in Arabic letters is Punjabi as it is written in Pakistan'); assert.strictEqual(oneScript('मुझे फेसबुक', 'hi'), 'मुझे फेसबुक');
});

test('where a sentence is in doubt it is heard once more as the language they spoke before; near languages know each other', () => {
  const { doubtful, better } = require('../app/lib/one-script'); const { kin, known } = require('../src/language'); const odd = 'पाशोजार्ड तुम्ही जानो, पाशोजार्ड मैनेजर थे के देखें ना।'; const right = 'পাসওয়ার্ড তুমি জানো, পাসওয়ার্ড ম্যানেজার থেকে দেখে নাও।';
  assert.strictEqual(doubtful(odd), 'bn'); assert.strictEqual(better(odd, right, 'bn'), right); assert.strictEqual(doubtful('মুझे', ''), ''); const hi = 'मुझे फेसबुक खोल कर दो'; assert.strictEqual(doubtful(hi, 'hi'), ''); assert.strictEqual(better(hi, 'মুঝে ফেসবুক খোল কর দো', 'bn', 'bn'), hi, 'Hindi stays Hindi also after Bengali'); assert.strictEqual(doubtful('আমার ফেসবুক খুলে দাও', 'hi'), '');
  assert.ok(kin('it', 'pt') && kin('cs', 'sk') && !kin('en', 'bn') && !kin('it', 'it')); assert.ok(known('apri la finestra e mostrami i messaggi', 'it') > 1);
});

test('the language they speak is kept for the next start; one sentence in another one does not change it, and the words of the computer are known in its letters', async () => {
  const say = async (texts, o = {}) => { const v = voice({ here: ['precise', 'world'], voice: true, voiceModel: 'precise', voiceAuto: true, ...o }); for (const text of texts) { v.voice.begin({ mode: 'tap', from: 'win' }); v.hears({ kind: 'ready' }); v.hears({ kind: 'final', id: v.sent.filter((m) => m.op === 'begin').at(-1).args[1], text }); await rest(20); } v.voice.close(); return v; };
  const bn = 'আমার ফেসবুক খুলে দাও'; const v = await say([bn]); assert.strictEqual(v.s.heard, 'bn'); assert.strictEqual((await say([bn, 'mach bitte das Fenster auf'])).s.heard, 'bn'); assert.strictEqual((await say([bn, 'please open the window for me', 'please open the window for me'])).s.heard, 'bn', 'English stands between in every language'); assert.strictEqual((await say([bn, 'mach bitte das Fenster auf', 'und jetzt ist das Fenster zu'])).s.heard, 'de');
  const { namesIn } = require('../app/lib/wording'); assert.ok(namesIn('bn').includes('পাসওয়ার্ড') && namesIn('hi').includes('पासवर्ड') && !namesIn('').length);
});

test('also when it goes on listening after its answer, the better part comes as soon as nobody says more', async () => {
  const v = voice({ here: ['precise', 'world'], voice: true, voiceModel: 'world', voiceAuto: true }); v.voice.begin({ mode: 'tap', from: 'win' }); v.hears({ kind: 'ready' }); const id = v.sent.filter((m) => m.op === 'begin').at(-1).args[1]; v.hears({ kind: 'final', id, text: 'আমার ফেসবুক খুলে দাও' }); v.hears({ kind: 'wake', id: 900, free: true }); await rest(500); assert.strictEqual(v.s.voiceModel, 'world', 'not while it listens');
  v.hears({ kind: 'final', id: 900, text: '' }); await rest(500); assert.strictEqual(v.s.voiceModel, 'precise'); assert.strictEqual(v.s.heard, 'bn'); v.voice.close();
});

test('each of these voices speaks in the manner that suits it, and the engine is told so', () => {
  const { createMouth } = require('../app/lib/mouth'); const out = []; const m = createMouth({ store: { settings: () => ({ talkVoice: 'F5', talkSpeed: 1, talkTone: 'natural', answerLanguage: '', talks: 'always' }) }, models: { has: () => true, config: () => ({}) }, spawn: () => ({ postMessage: (x) => out.push(x), on() {}, kill() {} }), emit() {} });
  assert.ok(m.say({ text: 'ঠিক আছে, আমি খুলে দিচ্ছি।', lang: 'bn' })); assert.deepStrictEqual(out.at(-1).style, { emotion_id: 5 }); assert.ok(m.say({ text: 'नमस्ते, कसे आहात तुम्ही आज?', lang: 'mr' })); assert.deepStrictEqual(out.at(-1).style, { emotion_id: 5 }); assert.ok(m.say({ text: 'Hello, how are you today?', lang: 'en' })); assert.strictEqual(out.at(-1).style, undefined); m.close && m.close();
  const worker = require('fs').readFileSync(require('path').join(__dirname, '../app/lib/talk-worker.js'), 'utf8'); assert.match(worker, /extra: \{ lang, \.\.\.style \}/);
});

test('a computer that is set to a language which “Precise” does not know gets the part that does, by itself', async () => {
  const v = voice({ here: [] }); await v.voice.hello({ name: 'Kiri', voices: true, language: 'te' }); await rest(60); assert.deepStrictEqual(v.got.slice(-1), ['world']); assert.ok(v.got.includes('precise') && v.got.includes('talk')); assert.strictEqual(v.s.voiceLanguage, 'te'); v.voice.close();
  const w = voice({ here: [] }); await w.voice.hello({ name: 'Kiri', voices: true }); await rest(60); assert.ok(!w.got.includes('world')); assert.strictEqual(w.s.voiceLanguage, ''); w.voice.close();
});
