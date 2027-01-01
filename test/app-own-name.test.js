'use strict';
// The user calls the app by a name of their own ("Hey Diva"). A small model hears that name by its sound (app/lib/spotter.js);
// what the speech model wrote settles whether it was somebody else's.
require('./helpers/seal');
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const os = require('os'); const path = require('path');
const { sounds, lines, bySpelling, dictionary, createSpotter } = require('../app/lib/spotter');
const { createEars, RATE } = require('../app/lib/ears'); const W = require('../app/lib/words');
const { MODELS, SPOT, createModels } = require('../app/lib/models'); const { createVoice } = require('../app/lib/voice'); const { createStore } = require('../app/lib/store');
const temp = () => fs.mkdtempSync(path.join(os.homedir(), 'name-')); const rest = (ms = 0) => new Promise((r) => setTimeout(r, ms));

test('own name: put into sounds from the dictionary, or the way it is written', () => {
  assert.deepStrictEqual(bySpelling('Minu'), ['M', 'IY1', 'N', 'UW1']); assert.deepStrictEqual(bySpelling('Zoé'), bySpelling('Zoe')); assert.deepStrictEqual(bySpelling('Otto').filter((p) => p === 'T').length, 1, 'a double letter is one sound');
  assert.strictEqual(bySpelling('মিনু'), null); assert.strictEqual(bySpelling('小美'), null);
  const file = path.join(temp(), 'en.phone'); fs.writeFileSync(file, 'DINER D AY1 N ER0\nDIVA D IY1 V AH0\nDIVAN D IH0 V AE1 N\n'); const look = dictionary(file);
  assert.strictEqual(look('nobody'), null); const l = sounds('Diva', look); assert.strictEqual(l[0], 'D IY1 V AH0', 'the dictionary comes first'); assert.ok(l.length > 5 && l.length <= 60 && new Set(l).size === l.length);
  const all = lines('Diva', look); assert.strictEqual(all[0], 'HH EY1 D IY1 V AH0 @name'); assert.ok(all.every((x) => /^(HH EY1|HH AY1|EY1) .+ @name$/.test(x)), 'never the bare name: that is said about it, not to it');
  assert.strictEqual(dictionary(path.join(temp(), 'none'))('diva'), null, 'no dictionary is no error');
});

test('own name: what is too short, or not in Latin letters, is left to the written text', () => {
  for (const n of ['Jo', 'মিনু', '', '  ']) assert.strictEqual(lines(n, () => null), null, n);
  assert.strictEqual(lines('Minu', () => null, new Set(['HH', 'EY1'])), null, 'sounds the model does not know');
  assert.ok(lines('Big Boss', () => null)[0].includes('B IY1 G B OW1 S'));
});

test('own name: the model says when the greeting began and when the name was over', () => {
  const dir = temp(); const tmp = temp(); fs.writeFileSync(path.join(dir, 'tokens.txt'), ['HH', 'EY1', 'AY1', 'M', 'IY1', 'N', 'UW1', 'UW0'].map((t, i) => `${t} ${i}`).join('\n')); let list = ''; let ready = 0; let streams = 0;
  const engine = { KeywordSpotter: class { constructor(c) { list = fs.readFileSync(c.keywordsFile, 'utf8'); } createStream() { streams++; return { acceptWaveform: ({ samples }) => { ready += samples.length / 512; } }; } isReady() { return ready > 0; } decode() { ready--; } getResult() { return streams === 1 && ready === 0 && this.told++ >= 0 ? {} : { keyword: 'name', timestamps: [0.5, 0.7, 1] }; } } }; engine.KeywordSpotter.prototype.told = 0;
  assert.strictEqual(createSpotter({ engine, dir, name: 'Jo', tmp }), null); const s = createSpotter({ engine, dir, name: 'Minu', tmp }); assert.match(list, /^HH EY1 M IY1 N UW1 @name$/m);
  assert.deepStrictEqual(fs.readdirSync(tmp).filter((f) => fs.statSync(path.join(tmp, f)).size && !/^name-\d+\.txt$/.test(f)), []);
  assert.strictEqual(s.hear(new Float32Array(512)), null); s.reset(); streams = 1; let call = null; for (let i = 0; i < 40 && !call; i++) call = s.hear(new Float32Array(512)); assert.ok(call && call.begin >= call.end && call.end >= 0);
});

/** Ears with made-up sound: the recogniser writes `text`, the name is "heard" where a test says so. */
function ears({ text = () => '', called = 'Diva', who = null } = {}) {
  W.nameIs(called); const x = { out: [], wrote: [], hit: null, resets: 0, at: 0 };
  const spotter = { reset: () => { x.resets++; }, hear: (s) => { x.at += s.length; const h = x.hit; if (!h || x.at < h.when) return null; x.hit = null; return { begin: x.at - h.begin, end: x.at - h.end }; } };
  x.ears = createEars({ platform: 'darwin', emit: (e) => x.out.push(e), write: async (s) => { x.wrote.push(s.length); return text(s, x.wrote.length); }, spot: () => spotter, vad: { accept: (s) => Math.abs(s[0]) > 0.01, reset() {} }, ...(who ? { who } : {}) });
  x.say = async (level, ms) => { for (let i = 0; i < ms / 32; i++) { x.ears.hear(new Float32Array(512).fill(level)); await rest(); } }; x.kinds = () => x.out.map((e) => e.kind); x.ears.wake(true); return x;
}
const ms = (n) => Math.round((n * RATE) / 1000);

test('own name: heard by its sound although the text has it wrong, and only what follows is the command', async () => {
  try {
    const x = ears({ text: (s, n) => (n === 1 ? 'Hey, they were' : 'Open Calculator.') }); x.hit = { when: ms(900), begin: ms(50), end: ms(700) };
    await x.say(0.5, 2200); await x.say(0, 1500); const final = x.out.find((e) => e.kind === 'final'); assert.ok(x.kinds().includes('wake')); assert.strictEqual(final && final.text, 'Open Calculator.'); assert.strictEqual(x.kinds().filter((k) => k === 'wake').length, 1);
    const y = ears({ text: (s, n) => (n === 1 ? 'Hey diver' : 'What is new?') }); y.hit = { when: ms(800), begin: ms(50), end: ms(700) };
    await y.say(0.5, 800); await y.say(0, 700); assert.ok(y.kinds().includes('wake')); assert.ok(!y.kinds().includes('final'), 'the name alone: it listens'); await y.say(0.5, 900); await y.say(0, 2600); assert.strictEqual(y.out.find((e) => e.kind === 'final').text, 'What is new?');
  } finally { W.nameIs('SwoopDive'); }
});

test('own name: "Hey David" is somebody else, and a name deep inside a sentence is talk', async () => {
  try {
    const x = ears({ text: () => 'Hey David, open the door' }); x.hit = { when: ms(800), begin: ms(50), end: ms(700) }; await x.say(0.5, 1800); await x.say(0, 1500); assert.ok(!x.kinds().includes('wake') && !x.kinds().includes('final'), x.kinds().join());
    const y = ears({ text: () => 'and then I told them about hay divers' }); y.hit = { when: ms(3000), begin: ms(2400), end: ms(2900) }; await y.say(0.5, 3600); await y.say(0, 1500); assert.ok(!y.kinds().includes('wake'), y.kinds().join());
    for (const t of ['Hey David, open it', 'Hey Dave', 'Hey Debra, come here', 'Hey mom']) assert.ok(W.calledOther(t), t);
    for (const t of ['Hey Diva', 'Hey Deeba, open it', 'Hey they were', 'open the door', '', 'Hey']) assert.ok(!W.calledOther(t), t);
    W.nameIs('David'); assert.ok(!W.calledOther('Hey David, open it'), 'unless that is what it is called'); assert.ok(W.calledOther('Hey Maria, open it'));
    W.nameIs('SwoopDive'); assert.ok(!W.calledOther('Hey David, open it'), 'its own name is only looked for in the text');
  } finally { W.nameIs('SwoopDive'); }
});

test('own name: called while others talk without a break, in a train or beside a television, it still hears you', async () => {
  try {
    const x = ears({ text: (s, n) => (n === 1 ? 'and then she said that' : s.length < ms(1600) ? 'Hey Diva' : 'Open Calculator.') }); x.hit = { when: ms(5000), begin: ms(4100), end: ms(4800) };
    await x.say(0.5, 5000); await rest(); assert.ok(x.wrote.length >= 1); await x.say(0.5, 1500); await x.say(0, 3000);
    assert.strictEqual(x.kinds().filter((k) => k === 'wake').length, 1, x.kinds().join()); const end = x.out.find((e) => e.kind === 'final'); assert.strictEqual(end && end.text, 'Open Calculator.');
    const y = ears({ text: () => 'they were all diving' }); y.hit = { when: ms(5000), begin: ms(4100), end: ms(4800) }; await y.say(0.5, 6500); await y.say(0, 3000); assert.ok(!y.kinds().includes('wake') && !y.kinds().includes('final'), 'only the sound is like it: nothing happens');
    const z = ears({ text: () => 'Hey David' }); z.hit = { when: ms(5000), begin: ms(4100), end: ms(4800) }; await z.say(0.5, 6500); await z.say(0, 3000); assert.ok(!z.kinds().includes('wake'), 'somebody else was called');
  } finally { W.nameIs('SwoopDive'); }
});

test('own name: when the moment of the call was misread, the whole sentence shows that somebody else was meant, and no job begins', async () => {
  try {
    const x = ears({ text: (s, n) => (n === 1 ? 'Hey Digley' : 'Hey David, how are you today?') }); x.hit = { when: ms(800), begin: ms(50), end: ms(700) }; await x.say(0.5, 2400); await x.say(0, 1500);
    const end = x.out.find((e) => e.kind === 'final'); assert.deepStrictEqual([x.kinds().filter((k) => k === 'wake').length, end && end.why, end && end.text], [1, 'nothing', '']); assert.strictEqual(x.out.filter((e) => e.kind === 'final' && e.text).length, 0, 'what was said to David becomes no job');
    const y = ears({ text: (s, n) => (n === 1 ? 'Hey Digley' : 'Hey David.') }); y.hit = { when: ms(700), begin: ms(50), end: ms(690) }; await y.say(0.5, 710); await y.say(0, 1500); assert.strictEqual((y.out.find((e) => e.kind === 'final') || {}).text, '', 'the name alone too');
    const late = ears({ text: (s) => (s.length < ms(1000) ? 'He run' : s.length < ms(2600) ? 'Head open the' : 'Hey Devon, open the door please.') }); late.hit = { when: ms(800), begin: ms(50), end: ms(700) }; await late.say(0.5, 3200); await late.say(0, 1500); assert.strictEqual((late.out.find((e) => e.kind === 'final') || {}).text, '', 'unclear in the middle: read once more at the end');
    const z = ears({ text: (s, n) => (n === 1 ? 'Hey Digley' : n === 2 ? 'Hey diver, open Calculator' : 'Open Calculator.') }); z.hit = { when: ms(800), begin: ms(50), end: ms(700) }; await z.say(0.5, 2400); await z.say(0, 1500); assert.strictEqual(z.out.find((e) => e.kind === 'final').text, 'Open Calculator.', 'its own name, misread, still counts');
    const c = ears({ text: (s, n) => (n === 1 ? 'Hey Diva' : 'Open Calculator.') }); c.hit = { when: ms(800), begin: ms(50), end: ms(700) }; await c.say(0.5, 2400); await c.say(0, 1500); const first = c.wrote.slice(1); assert.ok(first.every((l) => l < ms(2400)), 'read clearly the first time: no second look'); assert.strictEqual(c.out.find((e) => e.kind === 'final').text, 'Open Calculator.');
  } finally { W.nameIs('SwoopDive'); }
});

test('own name: with a voice of the user’s own, somebody else’s call does nothing', async () => {
  try {
    const x = ears({ text: () => 'Hey Diva', who: (s) => (s.reduce((n, v) => n + Math.abs(v), 0) / s.length > 0.35 ? [1, 0] : [0, 1]) }); x.ears.owner([1, 0]);
    x.hit = { when: ms(900), begin: ms(50), end: ms(800) }; await x.say(0.2, 1300); await x.say(0, 1200); assert.ok(x.kinds().includes('stranger') && !x.kinds().includes('wake'), x.kinds().join());
  } finally { W.nameIs('SwoopDive'); }
});

test('own name: its small part is pinned like the other models and is no speech model to choose', () => {
  assert.match(SPOT.sha256, /^[0-9a-f]{64}$/); assert.ok(SPOT.bytes > 1e7 && SPOT.bytes < 5e7); assert.match(SPOT.host, /^https:\/\/github\.com\/k2-fsa\//); assert.ok(!('spot' in MODELS));
  const m = createModels({ dir: temp(), fetch: async () => { throw new Error('no'); } }); assert.strictEqual(m.has('spot'), false); assert.deepStrictEqual(m.list().map((x) => x.id), Object.keys(MODELS));
});

test('own name: the part is fetched once there is such a name, and a stop is respected', async () => {
  const desk = (settings, get) => {
    const x = { got: [], posts: [], events: [], has: new Set(['quick']) }; x.store = createStore({ dir: temp() }); x.store.set({ voice: true, voiceStay: false, voiceWake: true, ...settings });
    const models = { home: (id) => `/${id}`, has: (id) => x.has.has(id), config: (id) => ({ id }), vadFile: 'v', list: () => [], busy: () => null, stop() {}, drop() {}, whoFile: 'w', hasWho: () => false, getWho: async () => {}, get: async (id, part) => { x.got.push(id); part(0.5); if (get) await get(); x.has.add(id); } };
    x.voice = createVoice({ store: x.store, service: { busy: () => false, stop: async () => ({ ok: true }), say: async () => ({ ok: true }) }, models, spawn: () => ({ postMessage: (m) => x.posts.push(m), on() {}, kill() {} }), emit: (e) => x.events.push(e), mic() {}, show() {}, idleMs: 30 }); x.spots = () => x.posts.filter((p) => p.op === 'spot'); return x;
  };
  const a = desk({}); a.voice.apply(); await rest(5); assert.deepStrictEqual([a.got, a.spots().pop().name, a.spots().pop().dir], [['spot'], '', '/spot'], '“Hey SwoopDive” is read, and “stop” is heard by its sound'); assert.strictEqual(a.voice.info().hearsName, true);
  const b = desk({ callName: 'Diva' }); assert.strictEqual(b.voice.info().hearsName, false); b.voice.apply(); await rest(5); assert.deepStrictEqual(b.got, ['spot']); assert.strictEqual(b.spots().pop().name, 'Diva'); assert.strictEqual(b.spots().pop().dir, '/spot'); assert.strictEqual(b.voice.info().hearsName, true); assert.ok(b.events.some((e) => e.kind === 'voice_get' && e.id === 'spot' && e.ok));
  b.store.set({ callName: 'Nova' }); b.voice.apply(); await rest(5); assert.deepStrictEqual(b.got, ['spot'], 'one part for every name'); assert.strictEqual(b.spots().pop().name, 'Nova'); b.store.set({ callName: 'SwoopDive' }); b.voice.apply(); assert.deepStrictEqual([b.spots().pop().name, b.spots().pop().dir], ['', '/spot'], 'back to its own name: only “stop” is heard by its sound then');
  const c = desk({ callName: 'Diva' }, async () => { throw Object.assign(new Error('Stopped.'), { stopped: true }); }); c.voice.apply(); await rest(5); c.voice.apply(); await rest(5); assert.deepStrictEqual(c.got, ['spot'], 'stopped by the user: not again for this name'); assert.ok(!c.events.some((e) => e.error)); c.store.set({ callName: 'Nova' }); c.voice.apply(); await rest(5); assert.strictEqual(c.got.length, 2);
  const d = desk({ callName: 'Diva' }, async () => { throw new Error('No network.'); }); d.voice.apply(); await rest(5); assert.ok(d.events.some((e) => e.kind === 'voice_get' && /network/.test(e.error))); d.voice.apply(); await rest(5); assert.strictEqual(d.got.length, 2, 'tried again the next time');
  const e = desk({ callName: 'Diva', voice: false }); e.voice.apply(); await rest(5); assert.deepStrictEqual(e.got, [], 'voice is off: nothing is fetched');
});

test('the name in every script: what the speech models write for "Hey SwoopDive" in other languages is known by its sound, and what follows is the order', () => {
  const { called, nameIs } = require('../app/lib/words'); const { latin } = require('../app/lib/letters'); nameIs('SwoopDive');
  for (const [t, rest] of [['हे सूपदायव मेरे बेते को फोन करो।', 'मेरे बेते को फोन करो।'], ['हेसवुपदाइव मेरे बेते को फोन करो', 'मेरे बेते को फोन करो'], ['हे स्वूप डाइव', ''], ['হে শুব দাযই আমার ছেলেকে ফোন করো', 'আমার ছেলেকে ফোন করো'], ['হে সুপ্ত ডাইগ।', ''], ['হে সুপ ডাইভ, একটা মেইল লেখো', 'একটা মেইল লেখো'], ['هاي سووب دايف، اتصل بابني', 'اتصل بابني'], ['ヘイスープダイブ、息子に電話して。', '息子に電話して。'], ['헤이스우 다이프 아들에게 전화해줘', '아들에게 전화해줘'], ['Эй, Свобдев, позвони моему сыну.', 'позвони моему сыну.']]) assert.strictEqual(called(t), rest, t);
  for (const t of ['हे भगवान, ये क्या हो गया', 'हे सुप्रिया, दादी को बुलाओ', 'हे शिव, दया करो', 'हैलो शुभम, देव कहाँ है', 'হে শুভ, দাও আমাকে', 'হে শুভ, দয়া করো', 'হাই সবাই, দেখা হবে', 'হে সুপ্রিয় বন্ধু, কেমন আছো', '헤이 수지, 다시 전화해', 'ヘイ、すぐ出して', 'Эй, Света, дай мне это', 'Эй, Софа, девочка моя', 'Эй, собака, дай лапу', 'هاي سوسن، ديري بالك', '嘿，小宝，带我去']) assert.strictEqual(called(t), null, t);
  nameIs('Diva'); assert.strictEqual(called('हे दीवा, मेरे बेटे को फोन करो'), 'मेरे बेटे को फोन करो'); assert.strictEqual(called('হে দিভা, আমার ছেলেকে ফোন করো'), 'আমার ছেলেকে ফোন করো'); nameIs('SwoopDive'); assert.strictEqual(latin('नमस्ते').text, 'namaste');
});

// The owner, 27 Dec 2026: "Hey Kiri", then an order in Bengali. The model writes the greeting in Bengali too, in several ways, and only one of them was known.
test('own name: called in Bengali and Hindi letters, with every greeting people use there', () => {
  try {
    W.nameIs('Kiri'); for (const hey of ['হে', 'হেই', 'এই', 'ওহে', 'হ্যালো', 'হাই']) assert.strictEqual(W.called(`${hey} কিরি, আমাকে ইউটিউব খুলে দাও।`), 'আমাকে ইউটিউব খুলে দাও।', hey);
    for (const hey of ['हे', 'हेय', 'हैलो', 'हाय']) assert.strictEqual(W.called(`${hey} किरी, यूट्यूब खोलो।`), 'यूट्यूब खोलो।', hey); assert.strictEqual(W.called('হেই কিরি।'), '', 'the name alone: a full stop of that script is no order');
    for (const t of ['আজকে আকাশটা খুব সুন্দর, চলো বাইরে যাই।', 'এই কথাটা কি ঠিক?', 'হেই মিরা, দরজা খোলো।']) assert.strictEqual(W.called(t), null, t);
  } finally { W.nameIs('SwoopDive'); }
});

test('own name: a site asked for in Bengali or Hindi, with "for me" before it, is opened without an AI; the speech model is told the well-known names in those letters', () => {
  const { parse } = require('../app/lib/quick'); const { namesIn } = require('../app/lib/wording');
  for (const t of ['আমাকে ফেসবুক খুলে দাও।', 'আমার জন্য ফেসবুক খোলো', 'मुझे फेसबुक खोल दो', 'मेरे लिए फेसबुक खोलो।']) assert.strictEqual(JSON.stringify(parse(t, 'darwin')).includes('facebook.com'), true, t);
  for (const l of ['bn', 'hi', 'ar', 'ja']) assert.ok(namesIn(l).length > 1 && namesIn(l).length <= 12, l); assert.ok(namesIn('bn').includes('ফেসবুক')); assert.deepStrictEqual([namesIn('en'), namesIn('')], [[], []]);
});
test('own name: "Kiri" with a Bengali K is written "Gary", and is still the own name; Siri and Mary are somebody else', () => {
  const w = require('../app/lib/words'); w.nameIs('kiri'); try {
    for (const t of ['Hey, Gary', 'Hey Gary, open Facebook']) assert.strictEqual(w.calledOther(t), false, t); for (const t of ['Hey Siri', 'Hey Mary, how are you?', 'Hey David', 'Hey Harry']) assert.strictEqual(w.calledOther(t), true, t);
    const { sounds } = require('../app/lib/spotter'); assert.ok(sounds('kiri').some((l) => l.startsWith('G ')), 'the part that listens by the sound knows the G as well');
  } finally { w.nameIs('SwoopDive'); }
});
