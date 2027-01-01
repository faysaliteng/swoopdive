'use strict';
// Without a microphone SwoopDive is deaf, and nobody can tell it so. It finds out why, says it until it is over, and puts right what it can. All microphones here are made up, none is opened.
require('./helpers/seal'); const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const path = require('path');
const { createMic } = require('../app/ui/mic'); const { createMicCare } = require('../app/lib/mic-care'); const { understand } = require('../app/lib/own-settings'); const AUDIO = { echoCancellation: true, channelCount: 1 };
const fail = (name) => Object.assign(new Error(name), { name });
/** devs: { name: { how: '' | 'NotReadableError' …, sound } }; the first one is the computer's own choice. `shy`: the names are only told when one has been opened. */
function made(devs, { usual = Object.keys(devs)[0], shy = false, off = false, plain = false } = {}) {
  const open = new Set(); let known = !shy; const log = []; const w = { devs, usual, open, log };
  w.media = {
    enumerateDevices: async () => [{ kind: 'videoinput', deviceId: 'c', label: 'Camera' }, ...(w.usual ? [{ kind: 'audioinput', deviceId: 'default', label: known ? `Default - ${w.usual}` : '' }] : []), ...Object.keys(devs).map((n) => ({ kind: 'audioinput', deviceId: `id ${n}`, label: known ? n : '' }))],
    getUserMedia: async ({ audio }) => {
      if (off) throw fail('NotAllowedError'); const n = audio.deviceId ? audio.deviceId.exact.slice(3) : w.usual; log.push(`${n}${audio.echoCancellation ? '' : ' plain'}`); if (!n || !devs[n]) throw fail('NotFoundError'); if (devs[n].how) throw fail(devs[n].how); if (plain && audio.echoCancellation) throw fail('OverconstrainedError');
      known = true; const t = { label: n, stop: () => open.delete(t) }; open.add(t); return { name: n, getTracks: () => [t], getAudioTracks: () => [t] };
    },
  };
  w.mic = createMic({ media: w.media, listen: async (s) => !!devs[s.name].sound }); return w;
}

test('the computer’s own microphone comes first, and one that is broken, busy or only odd does not make it deaf', async () => {
  let w = made({ Built: { sound: 1 }, Headset: { sound: 1 } }); let r = await w.mic.open({ audio: AUDIO }); assert.deepEqual([r.name, r.other, w.log], ['Built', '', ['Built']]);
  w = made({ Built: {} }, { plain: true }); r = await w.mic.open({ audio: AUDIO }); assert.deepEqual([r.name, w.log], ['Built', ['Built', 'Built plain']]);
  w = made({ Built: { how: 'NotReadableError' }, Broken: { how: 'AbortError' }, Headset: {} }); r = await w.mic.open({ audio: AUDIO }); assert.deepEqual([r.name, r.other, w.open.size], ['Headset', 'usual', 1]);
  w = made({ Headset: {} }, { usual: '' }); r = await w.mic.open({ audio: AUDIO }); assert.deepEqual([r.name, r.other], ['Headset', 'usual'], 'the computer has chosen none, but there is one');
});

test('what the user has chosen goes first, also where the names are told only later; when it is not here, another one hears', async () => {
  let w = made({ Built: {}, Headset: {} }); let r = await w.mic.open({ audio: AUDIO, wish: 'Headset' }); assert.deepEqual([r.name, r.other, w.log], ['Headset', '', ['Headset']]);
  w = made({ Built: {}, Headset: {} }, { shy: true }); r = await w.mic.open({ audio: AUDIO, wish: 'Headset' }); assert.deepEqual([r.name, r.other, w.open.size], ['Headset', '', 1], 'the first one is closed again');
  w = made({ Built: {} }); r = await w.mic.open({ audio: AUDIO, wish: 'Headset' }); assert.deepEqual([r.name, r.other], ['Built', 'chosen']);
});

test('the microphone for calls is never taken, and a telephone only when the user says so', async () => {
  let w = made({ 'CABLE Output (VB-Audio Virtual Cable)': {}, 'iPhone Microphone': {}, Built: {} }); let r = await w.mic.open({ audio: AUDIO }); assert.equal(r.name, 'Built'); assert.equal(w.open.size, 1);
  w = made({ 'Mara’s iPhone Microphone': {} }); await assert.rejects(w.mic.open({ audio: AUDIO }), (e) => e.why === 'none' && e.phone === 'Mara’s iPhone Microphone'); assert.equal(w.open.size, 0);
  r = await w.mic.open({ audio: AUDIO, wish: 'Mara’s iPhone Microphone' }); assert.equal(r.name, 'Mara’s iPhone Microphone');
});

test('why it does not open is told apart', async () => {
  const why = async (w) => { try { await w.mic.open({ audio: AUDIO }); return ''; } catch (e) { return e.why; } };
  assert.equal(await why(made({ Built: {} }, { off: true })), 'off'); assert.equal(await why(made({}, { usual: '' })), 'none'); assert.equal(await why(made({ Built: { how: 'NotReadableError' }, Headset: { how: 'NotReadableError' } })), 'busy');
});

test('one that gives no sound at all is left for one that does, unless somebody has muted it', async () => {
  let w = made({ Built: { sound: 0 }, 'iPhone Microphone': { sound: 1 }, Headset: { sound: 1 } }); await w.mic.open({ audio: AUDIO }); assert.deepEqual(await w.mic.look({ stay: true }), { name: 'Built', sound: false, found: '' });
  assert.deepEqual(await w.mic.look({}), { name: 'Built', sound: false, found: 'Headset' }); const r = await w.mic.open({ audio: AUDIO }); assert.deepEqual([r.name, r.other], ['Headset', 'usual']); w.mic.forget(); assert.equal((await w.mic.open({ audio: AUDIO })).name, 'Built');
  w = made({ Built: { sound: 1 } }); await w.mic.open({ audio: AUDIO }); assert.equal((await w.mic.look({})).sound, true); assert.equal(w.open.size, 1, 'what was opened for the look is closed');
});

test('a headset that is plugged in is taken when the computer changes to it, and not when it is the microphone for calls', async () => {
  const w = made({ Built: {}, Headset: {}, 'SwoopDive Voice': {} }); await w.mic.open({ audio: AUDIO }); assert.equal(await w.mic.better(), false); w.usual = 'Headset'; assert.equal(await w.mic.better(), true); w.usual = 'SwoopDive Voice'; assert.equal(await w.mic.better(), false); assert.equal(await w.mic.better('Headset'), true);
});

/** The one who looks after it, with a made-up Windows, Mac or Linux. */
function care({ platform = 'win32', mics = [], off = [], allowed = 'granted', answers = {}, run = null, hushed = '', ask = null, self = false, agreed = false } = {}) {
  const w = { mics, off, allowed, events: [], pages: [], reopened: 0, settings: 0, asked: [], chosen: [], hushed, agreed, wanted: true, now: 1e6 };
  w.c = createMicCare({ platform, every: 15, proof: 30, allowed: () => w.allowed, ask, wanted: () => w.wanted, emit: (e) => w.events.push(e), page: (e) => w.pages.push(e), reopen: () => { w.reopened++; if (w.live) { w.c.opened({ name: w.chosen[w.chosen.length - 1] || 'Built' }); w.c.sound(new Float32Array([0.01])); } }, settings: () => { w.settings++; }, choose: async (n) => { w.chosen.push(n); return { ok: true }; }, clock: () => w.now, hushed: (x) => { if (x !== undefined) w.hushed = x; return w.hushed; }, self: () => self, agreed: (x) => { if (x !== undefined) w.agreed = x; return w.agreed; }, run: run || (async () => null),
    native: async (x) => { w.asked.push(x); if (x.do === 'mics') return platform === 'win32' ? { ok: true, mics: w.mics, off: w.off } : null; return answers[x.do] ? answers[x.do](w) : { ok: true }; } });
  w.last = () => w.events.filter((e) => e.kind === 'mic_trouble').pop() || { on: false }; return w;
}
const soon = (ms = 5) => new Promise((r) => { setTimeout(r, ms); }); const zeros = (s) => new Float32Array(16000 * s);

test('Windows does not let it use the microphone: that stays until one press turns the switches on, and then it listens again', async () => {
  const w = care({ off: ['apps', 'desktop'], answers: { flip: (x) => { x.off = []; return { ok: true, done: ['a', 'b'], left: [] }; } } }); w.c.failed({ why: 'off' }); await soon(); assert.match(w.last().text, /^I cannot hear you: Windows does not let me use the microphone/); assert.equal(w.last().button, 'Turn it on');
  const r = await w.c.fix(); assert.equal(r.ok, true); assert.ok(w.asked.some((a) => a.do === 'flip')); assert.equal(w.reopened, 1); w.c.opened({ name: 'Built', names: ['Built'] }); assert.equal(w.last().on, false); w.c.close();
});

test('a switch that Windows does not let go opens the page and says which one; the rule of an administrator has no button', async () => {
  let w = care({ off: ['all'], answers: { flip: () => ({ ok: false, done: [], left: ['Microphone access'] }) } }); w.c.failed({ why: 'off' }); await soon(); const r = await w.c.fix(); assert.equal(r.ok, false); assert.match(r.error, /“Microphone access”/); assert.equal(w.settings, 1); assert.equal(w.last().on, true); w.c.close();
  w = care({ off: ['rule'] }); w.c.failed({ why: 'off' }); await soon(); assert.match(w.last().text, /administrator/); assert.equal(w.last().button, ''); w.c.close();
});

test('somebody turns it on, or plugs one in, without a word to us: it notices that by itself', async () => {
  const w = care({ off: ['desktop'] }); w.c.failed({ why: 'off' }); await soon(40); assert.equal(w.reopened, 0); w.off = []; await soon(60); assert.ok(w.reopened >= 1); w.c.close();
  const v = care({ mics: [{ id: '1', name: 'Jack', state: 'unplugged' }] }); v.c.failed({ why: 'none' }); await soon(40); assert.match(v.last().text, /“Jack” is not plugged in/); v.mics = [{ id: '1', name: 'Jack', state: 'on', usual: true, loud: 80 }]; await soon(60); assert.ok(v.reopened >= 1); v.c.close();
  const l = care({ platform: 'linux', run: async (f, a) => (a[0] === 'list' ? l.sources : null) }); l.sources = ''; l.c.failed({ why: 'none' }); await soon(40); l.sources = '1\tusb-mic\tx'; await soon(60); assert.ok(l.reopened >= 1); l.c.close();
});

test('one that is switched off in Windows is switched on, a muted one is made audible: only after a press', async () => {
  const w = care({ mics: [{ id: 'x', name: 'Built', state: 'off' }] }); w.c.failed({ why: 'none' }); await soon(); assert.equal(w.last().button, 'Switch it on'); assert.ok(!w.asked.some((a) => a.do === 'mend')); await w.c.fix(); assert.deepEqual(w.asked.find((a) => a.do === 'mend'), { do: 'mend', mic: 'x' }); w.c.close();
  const m = care({ mics: [{ id: 'y', name: 'Headset (USB)', state: 'on', usual: true, muted: true, loud: 90 }] }); m.c.opened({ name: 'Headset (USB)' }); m.c.sound(zeros(5)); await soon(); assert.deepEqual(m.pages, [], 'the computer knows that it is muted: no other one is looked for'); assert.match(m.last().text, /is muted/); assert.equal(m.last().button, 'Unmute it');
  assert.ok(!m.asked.some((a) => a.do === 'mend'), 'a mute is a wish of the user'); await m.c.fix(); assert.ok(m.asked.some((a) => a.do === 'mend' && a.mic === 'y')); m.c.sound(new Float32Array([0, 0.001])); assert.equal(m.last().on, false); m.c.close();
});

test('by itself: one that is found muted or switched off is switched on and said, without a card; what somebody switches off while they are heard stays off', async () => {
  const mend = (w) => { w.mics = w.mics.map((m) => ({ ...m, state: 'on', muted: false, loud: 80 })); return { ok: true }; }; const mute = () => [{ id: 'y', name: 'Headset', state: 'on', usual: true, muted: true, loud: 90 }]; const silent = async (w) => { w.now += 20000; w.c.sound(zeros(5)); w.c.looked({ name: 'Headset', sound: false, found: '' }); await soon(); };
  const m = care({ self: true, mics: mute(), answers: { mend } }); m.c.opened({ name: 'Headset' }); await silent(m); assert.deepEqual(m.asked.filter((a) => a.do === 'mend'), [{ do: 'mend', mic: 'y' }]); assert.equal(m.reopened, 1); assert.deepEqual(m.events, [{ kind: 'mic_other', text: 'The microphone “Headset” was muted or turned down. I have turned it up.' }]);
  m.c.sound(new Float32Array([0, 0.01])); m.mics = mute(); await silent(m); assert.equal(m.asked.filter((a) => a.do === 'mend').length, 1, 'the user has muted it while it heard them'); assert.equal(m.last().button, 'Unmute it'); m.c.close();
  const d = care({ self: true, mics: [{ id: 'x', name: 'Built-in Microphone', state: 'off' }], answers: { mend } }); d.c.failed({ why: 'none' }); await soon(); assert.ok(d.asked.some((a) => a.do === 'mend' && a.mic === 'x')); assert.equal(d.events.length, 1); assert.match(d.events[0].text, /switched it on/); d.c.opened({ name: 'Built-in Microphone' }); assert.ok(!d.last().on);
  d.mics = [{ id: 'x', name: 'Built-in Microphone', state: 'off' }]; d.c.failed({ why: 'none' }); await soon(); assert.equal(d.asked.filter((a) => a.do === 'mend').length, 1, 'never twice: somebody wants it off'); assert.equal(d.last().button, 'Switch it on'); d.c.close();
  const f = care({ self: true, mics: mute(), answers: { mend: () => ({ ok: false, error: 'no right to do that' }) } }); f.c.opened({ name: 'Headset' }); await silent(f); assert.equal(f.last().on, true, 'it did not work: then it is said, with the button'); f.c.close();
  const h = care({ self: true, mics: mute(), hushed: 'muted' }); h.c.opened({ name: 'Headset' }); await silent(h); assert.ok(!h.asked.some((a) => a.do === 'mend'), 'they have put the message away'); h.c.close();
  const p = care({ platform: 'darwin', self: true, run: async (_f, a) => { p.ran = (p.ran || []).concat(a[1]); return /set volume/.test(a[1]) ? '' : '0'; } }); p.c.opened({ name: 'Headset' }); await silent(p); assert.ok(p.ran.some((x) => /set volume input volume/.test(x))); p.c.close();
});

test('the switch for privacy in Windows goes for all programs: by itself only after the user has turned it on here once', async () => {
  const flip = (x) => { x.off = []; return { ok: true, done: ['a'], left: [] }; }; const w = care({ self: true, off: ['all'], answers: { flip } }); w.c.failed({ why: 'off' }); await soon(); assert.ok(!w.asked.some((a) => a.do === 'flip')); assert.equal(w.last().button, 'Turn it on'); assert.equal((await w.c.fix()).ok, true); assert.equal(w.agreed, true); w.c.close();
  const v = care({ self: true, agreed: true, off: ['all'], answers: { flip } }); v.c.failed({ why: 'off' }); await soon(); assert.ok(v.asked.some((a) => a.do === 'flip')); assert.equal(v.events.length, 1); assert.match(v.events[0].text, /I have turned that on again/); v.c.close();
  const r = care({ self: true, agreed: true, off: ['rule'] }); r.c.failed({ why: 'off' }); await soon(); assert.ok(!r.asked.some((a) => a.do === 'flip'), 'the rule of an administrator is not touched'); r.c.close();
});

test('a quiet room is no fault, and neither is one that the computer itself makes still between two sentences', async () => {
  const w = care(); w.c.opened({ name: 'Built' }); for (let i = 0; i < 200; i++) w.c.sound(Float32Array.from({ length: 1600 }, () => 1e-7)); assert.deepEqual(w.pages, []);
  w.c.sound(zeros(5)); await soon(); assert.equal(w.pages.length, 1); assert.equal(w.pages[0].stay, true, 'it has given sound before'); w.c.looked({ name: 'Built', sound: true }); w.now += 20000; w.c.sound(zeros(20)); await soon(); assert.equal(w.pages.length, 1); w.c.sound(zeros(20)); await soon(); assert.equal(w.pages.length, 2); assert.equal(w.events.length, 0); w.c.close();
});

test('another one gives sound: that one is taken and said once', async () => {
  const w = care(); w.c.opened({ name: 'Built' }); w.c.sound(zeros(6)); w.c.looked({ name: 'Built', sound: false, found: 'Headset' }); assert.equal(w.reopened, 1); w.c.opened({ name: 'Headset', other: 'usual' }); w.c.opened({ name: 'Headset', other: 'usual' });
  assert.deepEqual(w.events.map((e) => e.text), ['I listen through “Headset”, because the usual microphone did not work.']); w.c.close();
});

test('the same is not said again and again, and who does not want to read it is not asked after the next start either, until they want to talk', async () => {
  const w = care(); for (let i = 0; i < 5; i++) { w.c.failed({ why: 'none' }); await soon(); } assert.equal(w.events.length, 1); w.c.hide(); assert.equal(w.last().on, false); assert.equal(w.hushed, 'none'); w.c.failed({ why: 'none' }); await soon(); assert.equal(w.last().on, false); w.c.close();
  const v = care({ hushed: 'none' }); v.c.failed({ why: 'none' }); await soon(); assert.equal(v.last().on, false); v.c.failed({ why: 'none', asked: true }); await soon(); assert.equal(v.last().on, true); v.c.opened({ name: 'Built' }); assert.equal(v.hushed, ''); v.c.close();
});

test('on a Mac it is asked the first time, later the page is opened, and the mute is the volume of the input', async () => {
  let asked = 0; let w = care({ platform: 'darwin', allowed: 'not-determined', ask: async () => { asked++; return true; } }); w.c.failed({ why: 'off' }); await soon(); assert.match(w.last().text, /macOS/); assert.equal((await w.c.fix()).ok, true); assert.equal(asked, 1); assert.equal(w.settings, 0); w.c.close();
  w = care({ platform: 'darwin', allowed: 'denied' }); w.c.failed({ why: 'off' }); await soon(); const r = await w.c.fix(); assert.match(r.why, /Turn on the switch beside SwoopDive/); assert.equal(w.settings, 1); assert.equal(w.reopened, 0); w.allowed = 'granted'; await soon(60); assert.ok(w.reopened >= 1); w.c.close();
  const ran = []; w = care({ platform: 'darwin', run: async (f, a) => { ran.push(a[1]); return /set volume/.test(a[1]) ? '' : '0'; } }); w.c.opened({ name: 'Built' }); w.c.sound(zeros(5)); w.c.looked({ name: 'Built' }); await soon(); assert.match(w.last().text, /“Built” is muted/); await w.c.fix(); assert.ok(ran.some((x) => /set volume input volume/.test(x))); w.c.close();
});

test('a telephone is taken with one press', async () => { const w = care({ platform: 'darwin' }); w.c.failed({ why: 'none', phone: 'Mara’s iPhone Microphone' }); await soon(); assert.equal(w.last().button, 'Use it'); const r = await w.c.fix(); assert.equal(r.ok, true); assert.deepEqual(w.chosen, ['Mara’s iPhone Microphone']); w.c.close(); });

test('the microphone is repaired and chosen in the user’s own words', async () => {
  for (const t of ['Fix your microphone.', 'repair the mic', 'You can\'t hear me', 'Why can\'t you hear me?', 'check your mic', 'Repariere dein Mikrofon', 'মাইক ঠিক করো', 'माइक ठीक करो']) assert.equal((understand(t) || {}).mic, 'fix', t);
  for (const [t, name] of [['Use the headset microphone', 'headset'], ['switch to the usual microphone', ''], ['listen through the usb microphone', 'usb'], ['use the microphone of the webcam', 'webcam']]) assert.deepEqual(understand(t), { mic: 'use', name }, t); assert.deepEqual(understand('Use another microphone'), { mic: 'next' });
  for (const t of ['turn off the microphone in Zoom', 'buy a new microphone', 'open the microphone settings', 'fix the microphone in Teams', 'what is a good microphone']) assert.ok(!(understand(t) || {}).mic, t);
  const w = care(); w.live = true; w.c.opened({ name: 'Built', names: ['Built', 'USB Headset', 'USB Webcam'] }); assert.equal((await w.c.want('use', 'headset')).why, 'I listen through “USB Headset” now.'); assert.match((await w.c.want('use', 'usb')).error, /Which one/); assert.equal(await w.c.want('use', 'piano'), null); await w.c.want('next'); await w.c.want('use', ''); assert.deepEqual(w.chosen, ['USB Headset', 'USB Webcam', '']); w.c.close();
});

test('both windows carry the message with its button, and the page of the voice the list', () => {
  const at = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8'); for (const f of ['index.html', 'box.html']) for (const id of ['deaf', 'deaf-text', 'deaf-fix']) assert.ok(at('app', 'ui', f).includes(`id="${id}"`), `${f} ${id}`); const page = at('app', 'ui', 'index.html'); assert.ok(page.includes('id="micName"')); assert.ok(page.indexOf('src="mic.js"') < page.indexOf('src="app.js"'));
  const cs = at('native', 'computer-helper-win', 'AkronWinHelper.cs'); for (const d of ['mics', 'mend', 'flip']) assert.ok(cs.includes(`case "${d}": return`), d);
});
