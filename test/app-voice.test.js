'use strict';
require('./helpers/seal');
const test = require('node:test'); const assert = require('node:assert');
const { isStop, hasStop, called } = require('../app/lib/words');
const { createEars, RATE } = require('../app/lib/ears');
const fs = require('fs'); const os = require('os'); const path = require('path'); const crypto = require('crypto');
const { langOf, wantsShown } = require('../app/lib/words'); const { createVoice, mayListen } = require('../app/lib/voice'); const { createModels, MODELS, VAD, HOST } = require('../app/lib/models'); const { createStore } = require('../app/lib/store'); const { createService } = require('../app/lib/service'); const { cause } = require('../app/lib/keys'); const { createInstalled } = require('../app/lib/installed');
const temp = () => fs.mkdtempSync(path.join(os.homedir(), 'voice-')); const rest = (ms = 0) => new Promise((r) => setTimeout(r, ms));

test('voice: a stop word alone is a stop in every language of the models; inside a sentence it is not', () => {
  for (const t of ['Stop.', 'stop!', 'STOP', 'Stop, please.', 'please stop', 'stop stop stop', 'Stop it.', 'Cancel that.', 'halt', 'Stopp.', 'Abbrechen', 'Hör auf!', 'Arrête.', 'Arrête-toi', 'Annuler', 'Para.', 'Detente', '¡Alto!', 'Fermati.', 'Basta', 'Pare.', 'Chega', 'Hou op', 'Annuleren', 'Zatrzymaj się', 'Przestań', 'Стоп!', 'Остановись', 'Отмена', 'Зупинись', 'Досить', 'Dur.', 'İptal', 'توقف', 'قِف', 'إلغاء', 'रुको।', 'रुक जाओ', 'থামো', 'থামুন।', '停止。', '停下来', '取消', 'ストップ', '止めて', 'やめてください', '멈춰', '그만', 'Hey SwoopDive, stop']) assert.ok(isStop(t), t);
  for (const t of ['stop the music', 'Stop the timer.', 'cancel my subscription', 'do not stop', 'never stop', 'the bus stop', 'stoppe die Musik', 'arrête la musique', 'para la música', 'ferma la musica', 'para mañana', 'останови музыку', 'müziği durdur', 'أوقف الموسيقى', 'संगीत रोको', 'গান বন্ধ করো', '停止播放音乐', '音楽を止めて', '음악 멈춰', 'open Safari', '', '...']) assert.ok(!isStop(t), t);
  assert.ok(hasStop('and then it stop stop')); assert.ok(hasStop('请停止吧')); assert.ok(!hasStop('it stopped by the shop'));
});

test('voice: "Hey SwoopDive" as the models write it; the bare name or another name is no call', () => {
  for (const [t, rest] of [['Hey SwoopDive, open Calculator.', 'open Calculator.'], ['Hey swoop dive, open calculator', 'open calculator'], ['Hey Sweep Dive, Open Calculator', 'Open Calculator'], ['Hey Swoop Dive.', ''], ['Hey, soup dive.', ''], ['Hey swoop die', ''], ['SwoopDive.', ''], ['OK SwoopDive new tab', 'new tab'], ['So, hey Swoop-Dive: stop', 'stop'], ['Okay soop die, what is on my screen?', 'what is on my screen?'], ['Окей, супдайв, стоп', 'стоп'], ['Hey, SwapDive', ''], ['Hey Shoop Dive, Open Calculator', 'Open Calculator'], ['Hey, swoop, dive, scroll down.', 'scroll down.'], ['Hey, swim dive.', ''], ['Hey, swoop time.', ''], ['Hey, who died? Open calculator.', 'Open calculator.'], ["Hey swoop they've opened a browser", 'open a browser']]) assert.strictEqual(called(t), rest, t);
  for (const t of ['SwoopDive is a nice app', 'we did a swoop dive into it', 'Hey Sophie', 'Hey, soup is ready', 'Hey, who died?', 'He should die.', 'He would die, open or not', 'Hey, sleep well', 'Has would-be buyers', 'His hoop is in the garage', 'Hase and Igel', 'So Dave, open the door', 'So we dive, open or not', 'He swims and dives', 'Hey, schwimm die Bahn hinunter', 'they swooped in', 'hey diver', 'Hey, the dive bar on the corner is closed', 'Hey, super idea', 'Hey super, how was your day', 'Hey, sweep the floor', 'He swooped in to help', 'He did dive into the lake', 'He dives into the soup', 'Hey, the type is too small', 'Hey Dave, type this for me', 'Hey, the drive is open again', 'Hey Sue, how was your weekend', "Hey, I've opened the window", 'Hey, good time to stop', 'Facebook Live is on', 'Okay, so what time is it']) assert.strictEqual(called(t), null, t);
});

/** Made-up sound: a sample is 1 while someone speaks. The "recogniser" writes the words whose end lies in the sound it got. */
function room({ slow = 0, words = [], platform = 'darwin', wrong = (t) => t, who = null } = {}) {
  const x = { events: [], calls: 0, t: 0 }; let hang = 0;
  const script = []; let pos = 0; // [end sample, word]
  x.ears = createEars({ platform, who, clock: () => x.t * 1000 / RATE, emit: (e) => x.events.push({ ...e, t: Math.round(x.t * 1000 / RATE) }), vad: { accept: (s) => { if (s[s.length - 1] >= 1) hang = 4; else if (hang) hang--; return hang > 0; }, reset() { hang = 0; } },
    write: async (s) => { x.calls++; const ids = new Set(); for (const v of s) if (v >= 1) ids.add(v); const due = x.t + slow * RATE / 1000; while (x.t < due) await new Promise((r) => { x.waits = r; }); return wrong([...ids].sort((a, b) => a - b).map((i) => words[i - 1]).join(' ')); } });
  /** Play: a number is silence in ms, a string a word (300 ms long). */
  x.play = async (...parts) => { for (const p of parts) { const n = Math.round((typeof p === 'number' ? p : 300) * RATE / 1000); let v = 0; if (typeof p === 'string') { words.push(p); v = words.length; } for (let i = 0; i < n; i += 160) { x.ears.hear(new Float32Array(Math.min(160, n - i)).fill(v)); x.t += 160; if (x.waits) { const w = x.waits; x.waits = null; w(); } await null; await null; await null; await null; await null; await null; } } };
  x.of = (k) => x.events.filter((e) => e.kind === k); void script; void pos;
  return x;
}

test('voice: when a voice goes on without a word for us, in a loud carriage or beside a machine, the order does not stay open', async () => {
  const hum = (t) => t.replace(/ ?zzz/g, ''); const many = (n) => Array(n).fill('zzz');
  const x = room({ wrong: hum }); x.ears.wake(true); await x.play(500, 'Hey', 'SwoopDive', 'call', 'my', 'mother', ...many(30)); const e = x.of('final')[0]; assert.ok(e, 'it ends'); assert.strictEqual(e.text, 'call my mother'); assert.ok(e.t > 2000 + 1500 && e.t < 2000 + 3600, `${e.t - 2000} ms after the last word`);
  const y = room({ wrong: hum }); y.ears.wake(true); await y.play(500, 'Hey', 'SwoopDive', 'call', 'my', 'mother', ...many(4), 'and', 'say', 'hello', 3000); assert.strictEqual(y.of('final')[0].text, 'call my mother and say hello', 'a moment of it in the middle cuts nobody off');
});

test('voice: a tap ends soon after a whole command, later after a sentence, and a pause inside a sentence does not end it', async () => {
  const a = room(); a.ears.begin('tap', 1); await a.play(500, 'new', 'tab', 2000);
  let f = a.of('final')[0]; assert.strictEqual(f.text, 'new tab'); assert.strictEqual(f.why, 'silence'); assert.ok(f.quiet >= 700 && f.quiet <= 780, `${f.quiet} ms`);
  const b = room(); b.ears.begin('tap', 1); await b.play(500, 'write', 'an', 'email', 700, 'to', 'Anna', 2600);
  f = b.of('final')[0]; assert.strictEqual(f.text, 'write an email to Anna'); assert.ok(f.quiet >= 2000 && f.quiet <= 2100, `${f.quiet} ms`); assert.strictEqual(b.of('final').length, 1);
  const h = room(); h.ears.begin('tap', 1); await h.play(500, 'তুমি', 'তোমার', 'সেটিং', 'থেকে', 1500, 'ভাষা', 'বদলাও', 2500); assert.deepStrictEqual(h.of('final').map((x) => x.text), ['তুমি তোমার সেটিং থেকে ভাষা বদলাও'], 'after \u201cfrom\u201d nobody has finished');
  const c = room(); c.ears.begin('tap', 1); await c.play(300, 'open', 'Visual', 400, 'Studio', 2000); f = c.of('final')[0]; assert.strictEqual(f.text, 'open Visual Studio'); assert.ok(f.quiet >= 1500 && f.quiet <= 1590, `${f.quiet} ms`);
  const g = room(); g.ears.begin('tap', 1); await g.play(300, 'Hey', 'SwoopDive,', 'new', 'tab', 1500); assert.strictEqual(g.of('final')[0].text, 'new tab', 'the name is no part of it');
  const d = room({ slow: 200 }); d.ears.begin('tap', 1); await d.play(300, 'stop', 1500); f = d.of('final')[0]; assert.strictEqual(f.text, 'stop'); assert.ok(f.quiet <= 420, `the text is made during the pause: ${f.quiet} ms`);
  const e = room(); e.ears.begin('tap', 1); await e.play(8000); assert.deepStrictEqual([e.of('final')[0].why, e.of('final')[0].text, e.calls], ['nothing', '', 0]);
});

test('voice: a held key ends the turn when it is let go, whatever the pauses; the text shows while speaking', async () => {
  const a = room(); a.ears.begin('tap', 7); await a.play(200, 'new'); a.ears.hold(7); await a.play('tab', 1500, 'please'); assert.strictEqual(a.of('final').length, 0); a.ears.release(7); await a.play(300);
  const f = a.of('final')[0]; assert.strictEqual(f.text, 'new tab please'); assert.strictEqual(f.why, 'released'); assert.strictEqual(a.of('final').length, 1); assert.ok(a.of('partial').length >= 2); assert.strictEqual(a.of('speech').length, 1);
  const b = room(); b.ears.begin('hold', 1); await b.play('go', 'on', 'and', 'on'); b.ears.release(1); await b.play('more', 'more', 'more'); assert.strictEqual(b.of('final').length, 1); assert.ok(!/more more/.test(b.of('final')[0].text), 'what is said after the key is let go does not count');
  const c = room(); c.ears.begin('hold', 1); await c.play(300); c.ears.release(1); await c.play(100); assert.strictEqual(c.of('final')[0].why, 'nothing');
  const d = room(); d.ears.begin('tap', 1); await d.play('hello'); d.ears.cancel(1); await d.play(3000); assert.strictEqual(d.of('final').length, 0); assert.strictEqual(d.ears.state().turn, null);
});

test('voice: hands-free hears only its name and a stop word; nothing else leaves it or stays in it', async () => {
  const a = room(); a.ears.wake(true); await a.play(500, 'my', 'password', 'is', 'secret', 1500, 'deep', 'dive', 'was', 'great', 1500);
  assert.deepStrictEqual(a.events.map((e) => Object.keys(e).filter((k) => k !== 't').map((k) => e[k]).join()), ['passed', 'passed'], 'that someone spoke is told, never what'); assert.ok(a.calls >= 2); assert.ok(a.ears.state().sound < 60, 'only the last moments are kept');
  await a.play('Hey', 'SwoopDive,', 'new', 'tab', 1500); assert.strictEqual(a.of('wake').length, 1); assert.strictEqual(a.of('final')[0].text, 'new tab'); assert.strictEqual(a.of('final')[0].id, a.of('wake')[0].id);
  const b = room(); b.ears.wake(true); await b.play(300, 'Hey', 'SwoopDive', 1200, 'open', 'Notes', 1500); assert.strictEqual(b.of('final')[0].text, 'open Notes');
  const c = room(); c.ears.wake(true); await c.play(300, 'stop', 800, 'stop', 'the', 'music', 1500); assert.deepStrictEqual(c.events.map((e) => [e.kind, e.text]), [['stop', 'stop'], ['passed', undefined]]);
  const d = room(); d.ears.wake(true); await d.play('Hey', 'SwoopDive', 9000); assert.strictEqual(d.of('final')[0].why, 'nothing'); d.ears.wake(false); await d.play('Hey', 'SwoopDive', 1000); assert.strictEqual(d.of('wake').length, 1);
});

test('voice: whoever thinks in the middle of an order is not cut off, and how long it waits is a setting; “stop” and an answer do not wait', async () => {
  const say = async (sec, ...parts) => { const x = room(); if (sec) x.ears.patience(sec); x.ears.wake(true); await x.play(400, 'Hey', 'SwoopDive,', ...parts); return x.of('final'); };
  assert.deepStrictEqual((await say(0, 'open', 'Safari', 1200, 'and', 'look', 'for', 'a', 'train', 'to', 'Rome', 2600)).map((f) => f.text), ['open Safari and look for a train to Rome']);
  assert.deepStrictEqual((await say(0, 'write', 'a', 'message', 'to', 'Anna', 1700, 'that', 'I', 'am', 'late', 2600)).map((f) => f.text), ['write a message to Anna that I am late']);
  assert.deepStrictEqual((await say(0, 'call', 'my', 'dentist', 'and', 3000, 'say', 'happy', 'new', 'year', 2600)).map((f) => f.text), ['call my dentist and say happy new year'], 'after “and” nobody has finished');
  const three = await say(3, 'write', 'a', 'message', 'to', 'Anna', 2700, 'that', 'I', 'am', 'late', 3600); assert.deepStrictEqual(three.map((f) => f.text), ['write a message to Anna that I am late']); assert.ok(three[0].quiet >= 3000 && three[0].quiet < 3100, `${three[0].quiet} ms`);
  const one = await say(1, 'write', 'a', 'message', 'to', 'Anna', 2600); assert.ok(one[0].quiet >= 1000 && one[0].quiet < 1100, `${one[0].quiet} ms`);
  const s = room(); s.ears.begin('tap', 1); await s.play(300, 'stop', 900); assert.ok(s.of('final')[0].quiet <= 340, 'a stop word at once'); const a = room(); a.ears.begin('tap', 1, 20000, true); await a.play(300, 'the', 'blue', 'one', 1500); assert.ok(a.of('final')[0].quiet <= 1100, 'a short answer');
  // 1 Jan 2027: right after a job the first three words of a new order were taken for an answer and sent after one second. Nothing had been asked; and who calls the name begins an order even then.
  const n = room(); n.ears.begin('tap', 1, 20000); await n.play(300, 'count', 'slowly', 'again', 1500, 'from', 'one', 'to', 'ten', 2600); assert.deepStrictEqual(n.of('final').map((f) => f.text), ['count slowly again from one to ten'], 'after a job');
  const c = room(); c.ears.begin('tap', 1, 20000, true); await c.play(300, 'Hey', 'SwoopDive,', 'count', 'slowly', 'again', 1500, 'from', 'one', 'to', 'ten', 2600); assert.deepStrictEqual(c.of('final').map((f) => f.text), ['count slowly again from one to ten'], 'called by its name');
});
// GitHub's Windows machine, 25 Dec 2026: "Hey SwoopDive." alone lasts 0.8 s, and the same model that writes the whole order rightly wrote something else for it ("He swooped out" here, with a little noise).
test('voice: a call that was too short to be understood is read once more together with the order that follows it', async () => {
  const wrong = (t) => t.replace(/^Hey SwoopDive\.$/, 'He swooped out.');
  for (const slow of [0, 90, 250, 700]) { const a = room({ wrong, slow }); a.ears.wake(true); await a.play(300, 'Hey', 'SwoopDive.', 500, 'open', 'Notes', 3000); assert.strictEqual(a.of('wake').length, 1); assert.deepStrictEqual(a.of('final').map((e) => e.text), ['open Notes']); assert.strictEqual(a.of('final')[0].id, a.of('wake')[0].id); }
  const b = room({ wrong, slow: 200 }); b.ears.wake(true); const long = 'write a mail to Anna and tell her that the train is late'.split(' '); await b.play(300, 'Hey', 'SwoopDive.', 600, ...long, 2600); assert.strictEqual(b.of('final')[0].text, long.join(' ')); assert.ok(b.of('wake')[0].t < 4500, `it wakes while the order is still being said: ${b.of('wake')[0].t} ms`);
  const c = room({ wrong }); c.ears.wake(true); await c.play(300, 'Hey', 'SwoopDive.', 1500, 'open', 'Notes', 1500); assert.strictEqual(c.of('wake').length, 0, 'too long ago'); assert.ok(c.ears.state().sound < 60, 'nothing of it is kept');
  const d = room(); d.ears.wake(true); await d.play(300, 'He', 'swooped', 'down.', 500, 'Open', 'the', 'door,', 'said', 'Anna.', 500, 'Hey,', 'good', 'time.', 500, 'What', 'a', 'day', 1500); assert.deepStrictEqual([...new Set(d.events.map((e) => e.kind))], ['passed'], 'plain talk in short sentences wakes nothing');
  const e = room({ wrong }); e.ears.wake(true); await e.play(300, 'Right.', 500, 'Hey', 'SwoopDive', 'open', 'Notes', 1500); assert.deepStrictEqual(e.of('final').map((x) => x.text), ['open Notes']); assert.strictEqual(e.of('wake').length, 1);
  const f = room({ wrong, who: () => [0, 1] }); f.ears.owner([1, 0]); f.ears.wake(true); await f.play(300, 'Hey', 'SwoopDive.', 500, 'open', 'Notes', 1500); assert.strictEqual(f.of('wake').length, 0, 'somebody else’s voice wakes it this way as little as any other');
  const { calledBoth, called } = require('../app/lib/words'); const yes = { 'Hey swoop dive. Open calculator': 'Open calculator', 'Hey swoop dog. Open calculator': 'Open calculator', 'A swoop dog Open Calculator': 'Open Calculator', 'Hey Spoop Dive. Open calculator': 'Open calculator', 'Hey swoop duve. Open calculator': 'Open calculator', 'Hey Swooop Dive Open Calculator': 'Open Calculator' };
  for (const [t, rest] of Object.entries(yes)) assert.deepStrictEqual([calledBoth(t), called(t)], [rest, rest], t); for (const t of ['He swooped down. Open the door', 'He swooped up. Take it', 'Hey, who died? Open the door', 'Hey, good time. What a day', 'A swoop down. Go on', 'The soup is done. Take a spoon', 'Hey swoop dog.', 'Hey David. Open the door']) assert.strictEqual(calledBoth(t), null, t);
});

test('voice: the app’s own voice is no command; a stop word cuts in while it talks', async () => {
  const a = room(); a.ears.wake(true); a.ears.speaking('Hey SwoopDive opened a new tab'); await a.play('Hey', 'SwoopDive', 'opened', 'a', 'new', 'tab', 900); a.ears.speaking(null); await a.play(800); assert.deepStrictEqual(a.events, []);
  a.ears.speaking('The report is on your desktop and has nine pages in all'); await a.play('The', 'report', 'is', 'stop', 'on', 'your', 'desktop', 'and', 'has'); assert.strictEqual(a.of('stop').length, 1);
  const b = room(); b.ears.wake(true); b.ears.speaking('Say stop when you like'); await b.play('Say', 'stop', 'when', 'you', 'like', 1000); assert.deepStrictEqual(b.events, [], 'our own "stop" is not the user’s');
});

// The owner, 27 Dec 2026: "while it is talking back why it cannot take commands?" Until then only a stop word cut in.
test('voice: called by its name while it talks, it falls silent and takes the order; without the name nothing begins', async () => {
  const says = 'I have opened the browser and the page is there now, shall I open the first one or look for another one';
  const a = room(); a.ears.wake(true); a.ears.speaking(says); await a.play('page', 'is', 'there', 'Hey', 'SwoopDive,', 'open', 'Notes', 1500); assert.strictEqual(a.of('wake').length, 1); assert.deepStrictEqual(a.of('final').map((e) => e.text), ['open Notes']); assert.strictEqual(a.of('final')[0].id, a.of('wake')[0].id);
  const b = room(); b.ears.wake(true); b.ears.speaking(says); await b.play('please', 'open', 'the', 'calendar', 'for', 'me', 1500); assert.deepStrictEqual(b.events, [], 'no talk is going on: without the name it is not for us');
  const c = room(); c.ears.wake(true); c.ears.speaking('Say Hey SwoopDive, open Notes, and I do it'); await c.play('Say', 'Hey', 'SwoopDive,', 'open', 'Notes,', 'and', 'I', 'do', 'it', 1500); assert.strictEqual(c.of('wake').length, 0, 'our own words are no call');
  const d = room({ who: () => [0, 1] }); d.ears.owner([1, 0]); d.ears.wake(true); d.ears.speaking(says); await d.play('Hey', 'SwoopDive,', 'open', 'Notes', 1500); assert.strictEqual(d.of('wake').length, 0, 'not the voice it answers to');
});

test('voice: is it our own voice that comes back? A row of our words is, also with a word misheard', () => {
  const { echoes } = require('../app/lib/words'); const own = 'I have opened the browser and the page is there now. The first result is a video about gardens.';
  for (const x of ['the page is there now the first result', 'I have open the browser in the page is there now', 'gardens', '']) assert.ok(echoes(x, own), x); for (const x of ['no close it and open the calendar', 'what is the weather like tomorrow', 'আমাকে ইউটিউব খুলে দাও']) assert.ok(!echoes(x, own), x);
});

test('voice: the windows get sound only, for the main window’s own page, while the microphone is meant to be on', () => {
  const ok = { permission: 'media', details: { mediaTypes: ['audio'], requestingUrl: 'file:///x/index.html', isMainFrame: true }, ours: true, on: true };
  assert.ok(mayListen(ok)); assert.ok(mayListen({ ...ok, details: { mediaType: 'audio', securityOrigin: 'file:///' } }));
  for (const bad of [{ on: false }, { ours: false }, { permission: 'geolocation' }, { permission: 'display-capture' }, { permission: 'notifications' }, { details: { mediaTypes: ['audio', 'video'] } }, { details: { mediaTypes: ['video'] } }, { details: { mediaType: 'video' } }, { details: { mediaType: 'unknown' } }, { details: {} }, { details: undefined }, { details: { mediaTypes: ['audio'], requestingUrl: 'https://example.com/' } }, { details: { mediaTypes: ['audio'], isMainFrame: false } }]) assert.ok(!mayListen({ ...ok, ...bad }), JSON.stringify(bad));
});

test('voice: a model comes from the pinned address, is checked before it is unpacked, and nothing is left of a bad one', async () => {
  for (const m of [...Object.values(MODELS), VAD]) { assert.match(m.sha256, /^[0-9a-f]{64}$/); assert.ok(m.bytes > 1000); } assert.match(HOST, /^https:\/\/github\.com\//); assert.match(MODELS.quick.host, /^https:\/\/github\.com\/faysaliteng\/swoopdive\/releases\/download\//);
  const archive = Buffer.from('QlpoOTFBWSZTWcv2Nb0AAQpfmNuQQAH/hABACMR2Z95ABAAAAKAIMADYUNKGQGgAADQaNNBhoZDTJoBiGmmjQ0YIpI00JPUHqbSZBtT1DT1Dal6bfGpgVmJGCWGEHXpK8RcXhw1S4Emi3oPTvE4vaSEm2pkTpumYaaEakQ2Jgwg91EkIMJ6pCvPONNM6JckpRDckMoSXunOaTrSHLPKpKkt3tVbQm1JQjO+xLQrSzKuEcMRTAAX56EGlhOHKjsy7Ca/DqMuQgghuQblIIDB1T+3H5tPeWGyXmNFLaAh5JEAQp/i7kinChIZfsa3o', 'base64'); const vadBytes = Buffer.from('vad'); const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
  const vad = { file: 'vad.onnx', bytes: 3, sha256: sha(vadBytes) }; const m = { name: 'A', about: '', languages: [], credit: '', file: 'a.tar.bz2', bytes: archive.length, sha256: sha(archive), files: { 'top/a.txt': 12, 'top/sub/b.bin': 3000 }, config: (d) => d };
  const web = (body) => { const seen = []; return { seen, fetch: async (url, { signal }) => { seen.push(url); const b = url.endsWith('vad.onnx') ? vadBytes : body; return { ok: !!b, status: b ? 200 : 404, url, body: b && (async function* f() { for (let i = 0; i < b.length; i += 50) { signal.throwIfAborted(); yield b.subarray(i, i + 50); await rest(); } }()) }; } }; };
  const dir = temp(); const w = web(archive); const x = createModels({ dir, fetch: w.fetch, models: { a: m }, vad, host: 'https://h/' }); assert.strictEqual(x.has('a'), false); const steps = [];
  await x.get('a', (p) => steps.push(p)); assert.ok(x.has('a')); assert.deepStrictEqual(w.seen, ['https://h/vad.onnx', 'https://h/a.tar.bz2']); assert.ok(steps[0] > 0 && steps[steps.length - 1] <= 1);
  assert.strictEqual(fs.readFileSync(path.join(dir, 'a', 'a.txt'), 'utf8'), 'hello model\n'); assert.ok(fs.readFileSync(path.join(dir, 'a', 'sub', 'b.bin')).every((c) => c === 120)); assert.deepStrictEqual(fs.readdirSync(path.join(dir, 'a')).sort(), ['a.txt', 'sub'], 'only the files asked for'); assert.deepStrictEqual(fs.readdirSync(dir).sort(), ['a', 'vad.onnx']);
  x.drop('a'); assert.deepStrictEqual(fs.readdirSync(dir), []);
  const changed = Buffer.from(archive); changed[100] ^= 1;
  for (const [body, models, error] of [[changed, { a: m }, /not the expected file/], [archive.subarray(0, 90), { a: m }, /broke off/], [Buffer.concat([archive, archive]), { a: m }, /not the expected file/], [null, { a: m }, /404/], [archive, { a: { ...m, files: { 'top/a.txt': 11 } } }, /could not|another size/], [archive, { a: { ...m, files: { 'top/none': 1 } } }, /could not|missing/], [changed, { a: { ...m, sha256: sha(changed) } }, /could not|damaged|size|missing/]]) {
    const d = temp(); const y = createModels({ dir: d, fetch: web(body).fetch, models, vad, host: 'https://h/', waits: [1, 1] }); await assert.rejects(y.get('a'), error); assert.strictEqual(y.has('a'), false); assert.deepStrictEqual(fs.readdirSync(d), ['vad.onnx'], String(error)); assert.strictEqual(y.busy(), null);
  }
  const d = temp(); const z = createModels({ dir: d, fetch: web(archive).fetch, models: { a: m }, vad, host: 'https://h/' }); const p = z.get('a', () => z.stop()); await assert.rejects(p, (e) => e.stopped === true); assert.ok(!fs.existsSync(path.join(d, 'a')));
  // more than one is wanted: one after the other, nobody is sent away; one that waits can be taken out, and stopping the first lets the next begin
  const l = () => { const dir = temp(); return createModels({ dir, fetch: web(archive).fetch, models: { a: m, b: { ...m, file: 'b.tar.bz2' }, c: { ...m, file: 'c.tar.bz2' } }, vad, host: 'https://h/' }); };
  const q = l(); const order = []; const go = (x, id) => x.get(id, () => { if (order[order.length - 1] !== id) order.push(id); }); const all = [go(q, 'a'), go(q, 'b'), go(q, 'c')]; assert.strictEqual(q.busy().id, 'a'); assert.deepStrictEqual(q.waits(), ['b', 'c']); await assert.rejects(q.get('b'), /running already/); await assert.rejects(q.get('a'), /running already/); await Promise.all(all); assert.deepStrictEqual(order, ['a', 'b', 'c']); assert.ok(['a', 'b', 'c'].every((id) => q.has(id))); assert.strictEqual(q.busy(), null); assert.deepStrictEqual(q.waits(), []);
  const h = l(); const [a1, b1, c1] = ['a', 'b', 'c'].map((id) => h.get(id).then(() => 'here', (e) => (e.stopped ? 'stopped' : String(e)))); h.stop('b'); assert.deepStrictEqual(h.waits(), ['c']); h.stop('a'); assert.deepStrictEqual(await Promise.all([a1, b1, c1]), ['stopped', 'stopped', 'here']); assert.ok(h.has('c') && !h.has('a') && !h.has('b'));
  const e1 = l(); const both = ['a', 'b'].map((id) => e1.get(id).then(() => 'here', (e) => (e.stopped ? 'stopped' : String(e)))); e1.stop(); assert.deepStrictEqual(await Promise.all(both), ['stopped', 'stopped']); assert.strictEqual(e1.busy(), null);
});

test('voice: a download that breaks off or falls silent goes on where it stopped, and gives up in the end', async () => {
  const body = crypto.randomBytes(1000); const item = { name: 'A', about: '', languages: [], credit: '', file: 'who.onnx', bytes: 1000, sha256: crypto.createHash('sha256').update(body).digest('hex'), host: 'https://h/' };
  // `how` says for each connection: how many bytes come, and what then: 'end', 'break' or 'silence'; `whole`: the page knows no parts.
  const net = (how, whole) => { const asked = []; return { asked, fetch: async (url, { headers = {}, signal }) => {
    const from = Number((/bytes=(\d+)-/.exec(headers.range || '') || [])[1] || 0); asked.push(from); const [n, then] = how[asked.length - 1] || how[how.length - 1]; if (then === 'none') throw new TypeError('net::ERR_CONNECTION_RESET'); if (then === 'never') return new Promise(() => {}); if (then === 'busy') return { ok: false, status: 503, url };
    const at = whole ? 0 : from; return { ok: true, status: at ? 206 : 200, url, headers: new Headers(at ? { 'content-range': `bytes ${at}-999/1000` } : {}), body: (async function* f() { for (let i = at; i < Math.min(1000, at + n); i += 50) yield body.subarray(i, Math.min(i + 50, at + n)); if (then === 'break') throw new TypeError('terminated'); if (then === 'silence') await new Promise((r) => { const t = setTimeout(r, 5000); t.unref(); signal.addEventListener('abort', r); }); }()) };
  } }; };
  const make = (w, more = {}) => { const dir = temp(); return { dir, m: createModels({ dir, fetch: w.fetch, models: {}, who: item, waits: [1, 1, 1], silent: 60, ...more }) }; };
  for (const [how, asked, whole] of [[[[300, 'break'], [300, 'end'], [9999, 'end']], [0, 300, 600]], [[[250, 'silence'], [9999, 'end']], [0, 250]], [[[0, 'none'], [0, 'busy'], [9999, 'end']], [0, 0, 0]], [[[100, 'end'], [0, 'never'], [9999, 'end']], [0, 100, 100]], [[[300, 'break'], [9999, 'end']], [0, 300], true]]) {
    const w = net(how, whole); const x = make(w); const steps = []; await x.m.getWho((p) => steps.push(p)); assert.deepStrictEqual(w.asked, asked); assert.ok(x.m.hasWho()); assert.ok(fs.readFileSync(x.m.whoFile).equals(body), 'byte for byte'); assert.deepStrictEqual(fs.readdirSync(x.dir), ['who.onnx']);
  }
  const w = net([[100, 'break']]); const x = make(w); await assert.rejects(x.m.getWho(), /broke off/); assert.deepStrictEqual(w.asked, [0, 100, 200, 300]); assert.deepStrictEqual(fs.readdirSync(x.dir), []); assert.strictEqual(x.m.busy(), null);
  // Another file stands at the address now, longer or shorter: that is said at once, and nothing is tried again without end.
  for (const total of [800, 1200]) for (const first of ['length', 'range', 'none']) {
    const asked = []; const other = crypto.randomBytes(total); const z = make({ fetch: async (url, { headers = {} }) => { const from = Number((/bytes=(\d+)-/.exec(headers.range || '') || [])[1] || 0); asked.push(from); if (from >= total) return { ok: false, status: 416, url, headers: new Headers({ 'content-range': `bytes */${total}` }) };
      return { ok: true, status: from ? 206 : 200, url, headers: new Headers(from ? { 'content-range': `bytes ${from}-${total - 1}/${total}` } : first === 'length' ? { 'content-length': String(total) } : {}), body: (async function* f() { yield other.subarray(from, first === 'range' ? from + 300 : total); }()) }; } });
    await assert.rejects(z.m.getWho(), /not the expected file/); assert.strictEqual(asked.length, first === 'length' || (first === 'none' && total > 1000) ? 1 : 2, `${total} ${first}`); assert.deepStrictEqual(fs.readdirSync(z.dir), []);
  }
  const v = net([[100, 'break']]); const y = make(v, { waits: [5000] }); const p = y.m.getWho(); setTimeout(() => y.m.stop(), 40); const t0 = Date.now(); await assert.rejects(p, (e) => e.stopped === true); assert.ok(Date.now() - t0 < 2000, 'stopping does not wait for the next try'); assert.deepStrictEqual(fs.readdirSync(y.dir), []);
});

/** The app's side with a made-up engine: what it was told, and a way to say what it heard. */
function desk({ settings = {}, busy = false, ...parts } = {}) {
  const x = { events: [], posts: [], mic: [], said: [], stops: 0, engines: 0, has: new Set(['quick', 'precise']), busy, shown: 0, t: 1000 };
  x.store = createStore({ dir: temp() }); x.store.set({ voice: true, voiceStay: false, voiceWake: false, talks: 'asked', ...settings });
  const models = { home: (id) => `/${id}`, has: (id) => x.has.has(id), config: (id) => ({ id }), vadFile: 'v', list: () => ['quick', 'precise'].map((id) => ({ id, has: x.has.has(id) })), busy: () => null, stop() {}, drop: (id) => x.has.delete(id), get: async (id) => { x.has.add(id); }, whoFile: 'w', hasWho: () => !!x.got, getWho: async () => { x.got = true; }, dropWho: () => { x.dropped = true; } };
  const service = { busy: () => x.busy, stop: async () => { x.stops++; x.busy = false; return { ok: true }; }, say: async (t) => { x.said.push(t); return x.answer || { ok: true, did: 'run' }; } };
  const spawn = () => { x.engines++; const on = {}; x.engine = { postMessage: (m) => x.posts.push(m), on: (k, f) => { on[k] = f; }, kill: () => { x.killed = (x.killed || 0) + 1; } }; x.hears = (m) => on.message(m); x.dies = () => on.exit(1); return x.engine; };
  x.service = service; x.voice = createVoice({ store: x.store, service, models, spawn, emit: (e) => x.events.push(e), mic: (on) => x.mic.push(on), show: () => { x.shown++; }, idleMs: 30, now: () => x.t, ...parts }); x.kinds = (k) => x.events.filter((e) => e.kind === k); x.ops = () => x.posts.filter((p) => p.op).map((p) => p.op); return x;
}

test('the microphone: what is no number never reaches the engine, which would end at once over it', () => {
  const x = desk(); x.voice.apply(); assert.ok(x.voice.begin({ from: 'win' }).ok); x.voice.hear(Float32Array.from([0.5, NaN, Infinity, -Infinity, 1e30, -0.25])); const sent = x.posts.filter((m) => m instanceof Float32Array).pop(); assert.ok(sent, 'the rest is heard'); assert.deepStrictEqual([...sent], [0.5, 0, 0, 0, 0, -0.25]);
});
test('voice: the microphone is open for a turn only, and the engine gives its memory back', async () => {
  const x = desk(); x.voice.apply(); assert.deepStrictEqual([x.mic, x.engines], [[], 0], 'nothing runs before it is asked for'); x.voice.hear(new Float32Array(512)); assert.strictEqual(x.posts.length, 0);
  assert.ok(x.voice.begin({ from: 'win' }).ok); assert.deepStrictEqual(x.mic, [true]); assert.deepStrictEqual(x.ops().filter((o) => o !== 'spot'), ['load', 'begin']); assert.strictEqual(x.voice.status().hearing, false); x.voice.hear(new Float32Array(512)); assert.ok(x.posts.pop() instanceof Float32Array); assert.strictEqual(x.voice.status().hearing, true);
  x.hears({ kind: 'partial', id: 1, text: 'open' }); assert.strictEqual(x.kinds('voice').pop().text, 'open'); x.hears({ kind: 'final', id: 99, text: 'other' }); assert.deepStrictEqual(x.said, []);
  x.hears({ kind: 'final', id: 1, text: 'open Notes' }); await rest(); assert.deepStrictEqual(x.said, ['open Notes']); assert.deepStrictEqual(x.mic, [true, false]); await rest(60); assert.strictEqual(x.killed, 1);
  const off = desk({ settings: { voice: false } }); assert.strictEqual(off.voice.begin().off, true); assert.strictEqual(off.engines, 0); off.store.set({ voice: true }); off.has.clear(); assert.strictEqual(off.voice.begin().ok, false);
  const y = desk(); y.voice.begin(); y.dies(); assert.deepStrictEqual(y.mic, [true, false]); assert.match(y.kinds('voice').pop().error, /ended/); y.voice.begin(); y.hears({ kind: 'broken', text: 'no file' }); assert.match(y.kinds('voice').pop().error, /no file/); assert.strictEqual(y.voice.status().listening, false);
  const z = desk(); z.voice.begin(); z.voice.micFailed('no microphone'); assert.strictEqual(z.voice.status().mic, false); assert.match(z.kinds('voice').pop().error, /no microphone/); z.voice.close();
});

test('voice: a click is a tap, a held key a hold, a second press the end', () => {
  const x = desk(); x.voice.begin({ from: 'bar' }); x.t += 120; x.voice.release(); assert.ok(!x.ops().includes('release')); x.voice.begin({ from: 'bar' }); assert.ok(x.ops().includes('release')); x.voice.release(); assert.strictEqual(x.ops().filter((o) => o === 'release').length, 1); x.voice.close();
  const y = desk(); y.voice.begin(); y.t += 600; y.voice.release(); assert.ok(!y.ops().includes('release'), 'a slow click before a word'); y.hears({ kind: 'speech', id: 1 }); y.voice.release(); assert.ok(y.ops().includes('release')); y.voice.close();
  const z = desk(); z.voice.begin(); z.voice.hold(); z.t += 100; z.voice.release(); assert.deepStrictEqual(z.ops().slice(1), ['begin', 'hold', 'release']); z.voice.cancel(); assert.strictEqual(z.voice.status().listening, false); z.voice.close();
});

test('voice: a stop word stops the job, also when texts are shown first; hands-free opens the bar', async () => {
  const x = desk({ busy: true, settings: { voiceAuto: false } }); x.voice.begin(); x.hears({ kind: 'final', id: 1, text: 'Stop.' }); await rest(); assert.deepStrictEqual([x.stops, x.said], [1, []]);
  x.voice.begin({ from: 'win' }); x.hears({ kind: 'final', id: 2, text: 'stop the music' }); await rest(); assert.deepStrictEqual([x.stops, x.said, x.kinds('voice_text')], [1, [], [{ kind: 'voice_text', text: 'stop the music', from: 'win' }]]); x.voice.close();
  const y = desk({ settings: { voiceWake: true } }); y.voice.apply(); assert.deepStrictEqual(y.mic, [true]); assert.ok(y.voice.handsFree()); assert.deepStrictEqual(y.posts.filter((p) => p.op === 'wake').pop().args, [true]);
  y.hears({ kind: 'stop', text: 'stop' }); await rest(); assert.strictEqual(y.stops, 0, 'nothing runs'); y.busy = true; y.hears({ kind: 'stop', text: 'stop' }); await rest(); assert.strictEqual(y.stops, 1);
  y.hears({ kind: 'wake', id: 'w1' }); assert.strictEqual(y.shown, 1); y.hears({ kind: 'final', id: 'w1', text: 'new tab' }); await rest(); assert.deepStrictEqual(y.said, ['new tab']); assert.deepStrictEqual(y.mic, [true], 'it stays on'); await rest(60); assert.ok(!y.killed);
  y.store.set({ voiceWake: false }); y.voice.apply(); assert.deepStrictEqual(y.mic, [true, false]); assert.ok(!y.voice.handsFree()); y.voice.close();
});

test('voice: results and questions are read aloud only when asked for, in their own language, and give way to the user', async () => {
  const x = desk({ settings: { talks: 'off' } }); x.voice.aloud({ kind: 'ended', status: 'done', message: 'Tidy.' }); assert.strictEqual(x.kinds('speak').length, 0);
  x.store.set({ talks: 'always' }); x.voice.aloud({ kind: 'started', task: 't' }); x.voice.aloud({ kind: 'ended', status: 'done', message: 'Der Bericht ist fertig und liegt auf dem Schreibtisch, siehe https://www.example.com/a/b?c=1' });
  assert.deepStrictEqual(x.kinds('speak'), [{ kind: 'speak', text: 'Der Bericht ist fertig und liegt auf dem Schreibtisch, siehe example.com', lang: 'de' }]);
  x.voice.begin(); assert.strictEqual(x.kinds('hush').length, 1); x.voice.aloud({ kind: 'say', text: 'I opened Notes' }); assert.strictEqual(x.kinds('speak').length, 1, 'only written while the user talks'); x.voice.aloud({ kind: 'confirm', reason: 'Send the email?' }); assert.strictEqual(x.kinds('speak').pop().text, 'Send the email?');
  x.voice.aloud({ kind: 'started', quick: true }); const n = x.kinds('speak').length; x.voice.aloud({ kind: 'ended', status: 'done', message: 'Done.' }); assert.strictEqual(x.kinds('speak').length, n, 'a simple command needs no words'); x.voice.aloud({ kind: 'ended', status: 'failed', message: 'There is no app named Nope.' }); assert.strictEqual(x.kinds('speak').length, n + 1); x.voice.close();
  for (const [t, l] of [['The file is on your desktop', 'en'], ['Le fichier est dans votre dossier', 'fr'], ['El archivo está en tu escritorio y la nota es para ti', 'es'], ['O arquivo não está na sua mesa', 'pt'], ['Il file è nel tuo cartella, non si apre', 'it'], ['Файл готов', 'ru'], ['ফাইল তৈরি', 'bn'], ['फ़ाइल तैयार है', 'hi'], ['文件已准备好', 'zh'], ['ファイルができました', 'ja'], ['파일이 준비되었습니다', 'ko'], ['الملف جاهز', 'ar']]) assert.strictEqual(langOf(t), l, t);
});

test('voice: never silent: what was heard is shown, and why it cannot be done is shown and said', async () => {
  const x = desk(); x.answer = { ok: false, did: 'run', error: 'The OpenAI account has no credit left.' }; const hear = async (text) => { x.voice.begin({ from: 'bar' }); x.hears({ kind: 'final', id: x.posts.filter((p) => p.op === 'begin').pop().args[1], text }); await rest(); };
  await hear('open the thing'); assert.strictEqual(x.kinds('voice').pop().text, 'open the thing'); const d = x.kinds('voice_did').pop(); assert.deepStrictEqual([d.text, d.error, d.from], ['open the thing', 'The OpenAI account has no credit left.', 'bar']); assert.strictEqual(x.kinds('speak').pop().text, 'The OpenAI account has no credit left.');
  await hear('open the thing'); assert.strictEqual(x.kinds('speak').length, 2, 'also the second time'); x.store.set({ talks: 'off' }); await hear('open the thing'); assert.strictEqual(x.kinds('speak').length, 2); x.store.set({ talks: 'asked' });
  await hear(''); assert.strictEqual(x.kinds('voice').pop().nothing, true, 'no words are said to be none');
  // A spoken job that fails later says so too; one that was typed only when everything is read aloud.
  x.answer = null; const n = x.kinds('speak').length; x.voice.aloud({ kind: 'ended', status: 'failed', message: 'It is not there.' }); assert.strictEqual(x.kinds('speak').length, n); x.busy = true; const say = x.said.length; x.voice.act('do it'); await rest(); assert.strictEqual(x.said.length, say + 1); x.voice.aloud({ kind: 'started' }); x.voice.aloud({ kind: 'ended', status: 'failed', message: 'It is not there.' }); assert.strictEqual(x.kinds('speak').pop().text, 'It is not there.');
  x.voice.aloud({ kind: 'idle' }); x.voice.aloud({ kind: 'started' }); x.voice.aloud({ kind: 'ended', status: 'failed', message: 'Typed one.' }); assert.notStrictEqual(x.kinds('speak').pop().text, 'Typed one.'); x.voice.close();
  const bar = fs.readFileSync(path.join(__dirname, '..', 'app', 'ui', 'box.js'), 'utf8'); assert.match(bar, /I heard: “/); assert.match(bar, /I did not hear any words/);
});

/** The job service with made-up tools and a made-up engine. */
function jobs({ key = false, front = 'Notes', answer = null, slow = 0, claude = false, apps = [], opens = true, live = null, person = null } = {}) {
  const x = { calls: [], steers: [], runs: [], stops: 0, warm: 0, events: [], made: [], drivers: [] }; const store = createStore({ dir: temp() }); if (key) store.setKey('openai', `sk-${'x'.repeat(24)}`);
  const core = { alike: require('../src/alike'), gate: { isBrowser: (a) => /Safari|Chrome/.test(a.name), floorCategory: require('../src/gate').floorCategory }, createRealtime: () => ({}), createAgent: (o) => ({ native: { front: async () => ({ front: { name: x.front } }) }, warm: () => { x.warm++; }, run: async (r) => { x.runs.push(r.task); x.mode = r.mode; if (live) { const e = live(r, o); o.emit({ kind: 'started', task: r.task }); for (let i = 0; i < (e.actions || 0); i++) o.emit({ kind: 'action', command: `step ${i + 1}`, ok: true }); o.emit({ kind: 'ended', ...e }); return e; } return new Promise((res) => { x.finish = res; }); }, stop: () => { x.stops++; x.finish({ status: 'stopped', message: '' }); }, steer: (t) => { x.steers.push(t); return { ok: true }; }, close: async () => {} }) }; x.front = front;
  if (claude) core.createClaudeDriver = (o) => {
    let end = null; let on = null; const d = { o, tasks: [], steers: [], warms: 0, installed: () => claude !== 'missing', path: '/x/claude', warm: () => { d.warms++; }, busy: () => !!end, steer: (t) => { d.steers.push(t); return { ok: true }; }, close: () => { d.closed = true; },
      run: ({ task, context, onEvent }) => { d.tasks.push(task); d.contexts = [...(d.contexts || []), context || '']; on = onEvent; on({ kind: 'started', task }); on({ kind: 'action', command: 'open browser', ms: 5, ok: true }); on({ kind: 'model_text', text: 'thinking' }); return new Promise((res) => { end = res; }); }, finish: (e) => { const f = end; end = null; const r = { actions: 1, ms: 9, ...e }; on({ kind: 'ended', ...r }); f(r); }, stop: () => { if (end) d.finish({ status: 'stopped', message: 'You stopped it.' }); return true; } };
    x.drivers.push(d); return d;
  };
  const tools = { createBadge: () => ({ hide() {} }), createSign: (_b, f) => { x.signs = (x.signs || 0) + 1; return { hud: {}, emit: f }; }, askWithDialog: async () => false, createSwoopDiveTools: ({ createAgent }) => { createAgent({}); return { call: async (name, a) => { if (slow) await rest(slow); x.calls.push([name.replace(/^swoopdive_/, ''), a]); if (opens && a && a.action === 'open') x.front = a.app === 'browser' ? 'Safari' : a.app; return (answer && answer(name, a)) || { content: [{ type: 'text', text: 'Done. Picture 1, 100×100 pixels.' }] }; }, close: async () => {}, ...(person ? { person } : {}) }; } };
  x.service = createService({ core, tools, store, cipher: null, dir: temp(), platform: 'darwin', browserMs: 40, installed: async (n) => apps.includes(n), emit: (e) => x.events.push(e), away: async () => { x.away = (x.away || 0) + 1; }, back() {}, access: { list: () => [], open() {} }, entry: { command: 'c', args: [], env: {} }, claudeFile: path.join(temp(), 'c.json') }); x.store = store;
  x.keys = () => x.calls.filter((c) => c[1] && c[1].action === 'key').map((c) => c[1].combo); x.idle = async () => { for (let i = 0; i < 400 && x.service.busy(); i++) await rest(5); assert.ok(!x.service.busy()); }; return x;
}

test('voice: what is said goes to the running job, stops it, or is the next one', async () => {
  const x = jobs({ key: true }); assert.strictEqual((await x.service.say('Stop.')).did, 'nothing'); assert.strictEqual(x.runs.length, 0, 'an idle "stop" is no job'); x.service.warm(); assert.strictEqual(x.warm, 1);
  await x.service.say('write a letter to Anna'); while (!x.runs.length) await rest(2); assert.strictEqual((await x.service.say('make it shorter')).did, 'steer'); await x.service.say('stop the music'); assert.deepStrictEqual(x.steers, ['make it shorter', '“stop the music”']);
  assert.ok(!/^\s*(stop|cancel|abort|halt|quit|enough)\b/i.test(x.steers[1]), 'the engine does not take it for a stop'); assert.strictEqual((await x.service.say('Fermati')).did, 'stop'); await x.idle(); assert.strictEqual(x.stops, 1);
  const y = jobs(); assert.strictEqual((await y.service.say('write a letter to Anna')).needsKey, true); assert.match((await y.service.say('again')).error, /repeat/);
  await y.service.say('undo'); await y.idle(); await y.service.say('Again, please.'); await y.idle(); assert.deepStrictEqual(y.keys(), ['cmd+z', 'cmd+z']);
  const z = jobs({ slow: 15 }); await z.service.say('undo'); const [a, b] = await Promise.all([z.service.say('copy'), z.service.say('redo')]); await z.idle(); assert.deepStrictEqual([a.did, b.did], ['nothing', 'run']); assert.deepStrictEqual(z.keys(), ['cmd+z', 'cmd+shift+z'], 'the newest one follows');
});

test('voice: an address is typed only into a browser; a button is clicked by name, and a miss is said politely', async () => {
  const x = jobs({ front: 'Safari' }); await x.service.say('go to example.com'); await x.idle(); assert.strictEqual(x.store.jobs().past[0].status, 'done'); assert.deepStrictEqual(x.keys(), ['cmd+l', 'return']); assert.ok(x.calls.every((c) => !c[1] || !('web' in c[1])));
  const y = jobs(); await y.service.say('go to example.com'); await y.idle(); assert.deepStrictEqual(y.calls.map((c) => (c[1] || {}).app || (c[1] || {}).combo || (c[1] || {}).text).filter(Boolean), ['browser', 'cmd+t', 'example.com', 'return'], 'another app in front: the user’s browser, a new tab'); assert.strictEqual(y.store.jobs().past[0].status, 'done');
  const k = jobs({ opens: false }); await k.service.say('go to example.com'); await k.idle(); assert.match(k.store.jobs().past[0].message, /No browser came to the front/); assert.deepStrictEqual(k.keys(), []); assert.ok(!k.calls.some((c) => c[1] && c[1].action === 'type'), 'nothing is typed into the user’s text');
  const w = jobs(); await w.service.say('open YouTube'); await w.idle(); assert.deepStrictEqual(w.calls.map((c) => (c[1] || {}).app || (c[1] || {}).combo || (c[1] || {}).text).filter(Boolean), ['browser', 'cmd+t', 'youtube.com', 'return'], 'no such app: the web site');
  const i = jobs({ apps: ['YouTube'] }); await i.service.say('open YouTube'); await i.idle(); assert.deepStrictEqual(i.calls.map((c) => c[1]).filter((c) => c && c.action), [{ action: 'open', app: 'YouTube' }]);
  const c = jobs({ answer: (n) => (n === 'swoopdive_steps' ? { isError: true, content: [{ type: 'text', text: 'Step 1 of 1 (click): Not done: unknown action. Picture 1, 10×10 pixels.' }] } : null) }); await c.service.say('click Save'); await c.idle();
  assert.deepStrictEqual(c.calls[1], ['steps', { steps: [{ action: 'click', name: 'Save' }] }]); assert.strictEqual(c.store.jobs().past[0].message, 'SwoopDive could not find “Save” by its name.');
});

test('claude: without a key the Claude Code of this computer does the jobs; a saved key keeps its place', async () => {
  const x = jobs({ claude: true }); let s = await x.service.call('state'); assert.deepStrictEqual([s.who, s.claudeCode], ['claude', true]); assert.deepStrictEqual(x.drivers[0].o.model + x.drivers[0].o.effort, 'sonnetlow'); assert.strictEqual(x.drivers[0].o.entry.command, 'c');
  x.service.warm(); assert.strictEqual(x.drivers[0].warms, 1); assert.strictEqual((await x.service.say('write a letter to Anna')).ok, true); while (!x.drivers[0].tasks.length) await rest(2);
  assert.strictEqual((await x.service.say('make it shorter')).did, 'steer'); assert.deepStrictEqual(x.drivers[0].steers, ['make it shorter']); x.drivers[0].finish({ status: 'done', message: 'The letter is written.' }); await x.idle();
  assert.deepStrictEqual(x.events.filter((e) => e.kind !== 'step').map((e) => e.kind), ['started', 'action', 'ended', 'idle']); assert.strictEqual(x.store.jobs().past[0].by, 'claude'); assert.strictEqual(x.away, 1); assert.strictEqual(x.signs || 0, 0, 'its own process shows the sign'); assert.strictEqual(x.runs.length, 0);
  await x.service.say('do something long'); while (x.drivers[0].tasks.length < 2) await rest(2); assert.strictEqual((await x.service.say('Stop')).did, 'stop'); await x.idle(); assert.strictEqual(x.store.jobs().past[0].status, 'stopped');
  await x.service.call('set', { speed: 'fast' }); await x.service.call('state'); assert.strictEqual(x.drivers[1].o.model, 'haiku'); assert.ok(x.drivers[0].closed); await x.service.call('set', { speed: 'deliberate' }); await x.service.call('state'); assert.strictEqual(x.drivers[2].o.model + x.drivers[2].o.effort, 'opuslow');
  assert.ok(!x.drivers[2].o.entry.args.includes('--ask')); await x.service.call('set', { approvals: 'ask' }); await x.service.call('state'); assert.ok(x.drivers[3].o.entry.args.includes('--ask'), 'who wants to be asked is asked in these jobs too');
  const k = jobs({ claude: true, key: true }); s = await k.service.call('state'); assert.strictEqual(s.who, 'openai'); await k.service.call('set', { backend: 'claude' }); assert.strictEqual((await k.service.call('state')).who, 'claude');
  const m = jobs({ claude: 'missing' }); assert.strictEqual((await m.service.call('state')).who, ''); assert.match((await m.service.say('write a letter')).error, /Claude Code/);
});

test('claude: takes over from an account that cannot go on, says so once, and does not repeat what is done', async () => {
  const quota = { status: 'failed', code: 'live_error', message: 'You exceeded your current quota, please check your plan and billing details.' };
  const x = jobs({ claude: true, key: true, live: () => quota }); await x.service.say('write a letter to Anna'); while (!x.drivers.length || !x.drivers[x.drivers.length - 1].tasks.length) await rest(2); const d = x.drivers[x.drivers.length - 1];
  assert.deepStrictEqual(d.tasks, ['write a letter to Anna']); d.finish({ status: 'done', message: 'Written.' }); await x.idle();
  assert.deepStrictEqual(x.events.filter((e) => e.kind !== 'step').map((e) => e.kind), ['started', 'switched', 'action', 'ended', 'idle'], 'no failure is shown in between'); assert.strictEqual(x.events[1].text, 'The OpenAI account has no credit left. Claude Code goes on with it.'); assert.strictEqual(x.events.find((e) => e.kind === 'ended').note, x.events[1].text); assert.strictEqual(x.store.jobs().past[0].by, 'claude');
  const h = jobs({ claude: true, key: true, live: () => ({ status: 'failed', message: 'The live session failed: getaddrinfo ENOTFOUND api.example.com', actions: 2 }) }); await h.service.say('send the letter'); while (!h.drivers.length || !h.drivers[h.drivers.length - 1].tasks.length) await rest(2); const e = h.drivers[h.drivers.length - 1]; assert.match(e.tasks[0], /may be done already \(step 1; step 2\)\. Look first/); e.finish({ status: 'done', message: 'Sent.' }); await h.idle();
  const n = jobs({ key: true, live: () => quota }); await n.service.say('write a letter'); await n.idle(); assert.strictEqual(n.store.jobs().past[0].message, 'The OpenAI account has no credit left.'); assert.strictEqual(n.events.find((v) => v.kind === 'ended').message, 'The OpenAI account has no credit left.');
  const o = jobs({ claude: true, key: true, live: () => ({ status: 'failed', message: 'The billing page shows no invoice.' }) }); await o.service.say('find the invoice from May and send it'); await o.idle(); assert.strictEqual(o.events.filter((v) => v.kind === 'switched').length, 0, 'a job about billing is not an account without credit');
  assert.deepStrictEqual([cause({ status: 'failed', code: 'open_failed', message: 'Unexpected server response: 401' }), cause({ status: 'failed', code: 'timeout', message: 'the live session did not open in time' }), cause({ status: 'done', message: 'quota' }), cause(null)], ['key', 'network', '', '']);
});

test('claude: a name that is not there goes to the AI; "show me how" is shown, not done', async () => {
  const x = jobs({ claude: true, answer: (n, a) => (a && a.action === 'open' ? { isError: true, content: [{ type: 'text', text: 'Not done: Command failed: /usr/bin/open -a Calcultor Unable to find application named Calcultor' }] } : null) }); await x.service.say('open Calcultor'); while (!x.drivers[0] || !x.drivers[0].tasks.length) await rest(2); assert.strictEqual((await x.service.say('faster please')).did, 'steer'); x.drivers[0].finish({ status: 'done', message: 'Open.' }); await x.idle();
  const y = jobs({ answer: (n, a) => (a && a.action === 'open' ? { isError: true, content: [{ type: 'text', text: 'Not done: Command failed: /usr/bin/open -a Nope Unable to find application named Nope' }] } : null) }); await y.service.say('open Nope'); await y.idle(); assert.strictEqual(y.store.jobs().past[0].message, 'There is no app named “Nope” on this computer.');
  const z = jobs({ key: true }); await z.service.say('Show me how to open the browser'); while (!z.runs.length) await rest(2); assert.strictEqual(z.mode, 'show'); await z.service.say('stop'); await z.idle(); await z.service.say('write a letter'); while (z.runs.length < 2) await rest(2); assert.strictEqual(z.mode, 'drive'); await z.service.say('stop'); await z.idle();
  for (const t of ['show me how to add a printer', 'zeig mir, wie ich einen Drucker hinzufüge', 'montre-moi comment faire', 'enséñame cómo cambiar el fondo', 'mostrami come si fa', 'আমাকে দেখাও কীভাবে প্রিন্টার যোগ করব']) assert.ok(wantsShown(t), t); for (const t of ['show me the browser', 'mostra a janela', 'zeig mir den Kalender']) assert.ok(!wantsShown(t), t);
});

test('voice: a stop the model wrote down wrongly still stops a running job, and is nothing special without one', async () => {
  for (const t of ['Stuck', 'Stock it.', 'Council.', 'Stop']) { const x = desk(); x.busy = true; let n = 0; const old = x.said.length; const r = await x.voice.act(t); n = x.said.length - old; assert.strictEqual(r.did, 'stop', t); assert.strictEqual(n, 0); x.voice.close(); }
  const y = desk(); y.busy = true; await y.voice.act('Stuck in traffic, write that to Anna'); assert.strictEqual(y.said.length, 1); y.busy = false; await y.voice.act('Council'); assert.strictEqual(y.said.length, 2); y.voice.close();
  for (const said of [['Stock', 'it.'], ['Council.'], ['Stop.']]) { const b = room(); b.ears.wake(true); await b.play(500, ...said, 1200); assert.deepStrictEqual(b.events.map((e) => e.kind), ['stop'], `on standby, without the name: ${said.join(' ')}`); }
  const c = room(); c.ears.wake(true); await c.play(500, 'the', 'council', 'is', 'stuck', 1200); assert.strictEqual(c.of('stop').length, 0, 'inside a sentence it is talk');
  const w = desk({ settings: { voiceWake: true } }); w.voice.apply(); w.hears({ kind: 'ready' }); w.busy = true; w.hears({ kind: 'wake', id: 'w1' }); assert.ok(w.voice.status().listening); w.hears({ kind: 'stop', text: 'Stop.', id: 'w1' }); assert.deepStrictEqual([w.stops, w.voice.status().listening], [1, false], '"Alex, stop.": the turn that the name began is over with it');
  const z = desk({ settings: { voiceWake: true } }); z.voice.apply(); z.hears({ kind: 'ready' }); z.busy = true; z.hears({ kind: 'stop', text: 'Stock it.' }); assert.strictEqual(z.stops, 1); z.hears({ kind: 'stop', text: 'Council.' }); assert.strictEqual(z.stops, 1, 'nothing runs any more'); z.voice.close();
  for (const [callName, l] of [['alex', ['Alex, stop.', 'Hey Alex, stop.', 'Alex. Cancel.']], ['', ['SwoopDive, stop.', 'Hey SwoopDive, stop.']]]) for (const text of l) { const k = desk({ settings: { voiceWake: true, callName } }); k.voice.apply(); k.hears({ kind: 'ready' }); k.busy = true; k.hears({ kind: 'stop', text }); assert.strictEqual(k.stops, 1, `heard with the name in front of it: ${text}`); k.voice.close(); }
  { const k = desk({ settings: { voiceWake: true, callName: 'alex' } }); k.voice.apply(); k.hears({ kind: 'ready' }); k.busy = true; k.hears({ kind: 'stop', text: 'Alex, stop at the third picture.' }); assert.strictEqual(k.stops, 0, 'more than the word: no stop'); k.voice.close(); } require('../app/lib/words').nameIs('');
});

test('voice: an app is found by its exact name', async () => {
  const d = temp(); fs.mkdirSync(path.join(d, 'YouTube.app')); fs.mkdirSync(path.join(d, 'Google Chrome.app')); const mac = createInstalled({ platform: 'darwin', dirs: [d, path.join(d, 'none')] }); assert.deepStrictEqual([await mac('youtube'), await mac('Google'), await mac('Google Chrome')], [true, false, true]);
  let asked = 0; const win = createInstalled({ platform: 'win32', run: async () => { asked++; return 'WhatsApp\r\nGoogle Chrome\r\n'; } }); assert.deepStrictEqual([await win('whatsapp'), await win('Google')], [true, false]); assert.strictEqual(asked, 1);
});

test('voice: the name as it came from a real voice with an accent, and the bare name before a command', () => {
  const { called } = require('../app/lib/words');
  for (const [t, rest] of [['His whoop died, open calculator.', 'open calculator.'], ['Hase Hoop Dive, search for flights to Lisbon', 'search for flights to Lisbon'], ['Hacewook Dive, Search for Flights', 'Search for Flights'], ["He's wooed dive, search for flights", 'search for flights'], ['His foop dive opened the browser.', 'open the browser.'], ['Swimp Dive, Open Notes', 'Open Notes'], ['So dive, open note', 'open note'], ['Hey swimmt dive', ''], ['Hey sleep dive, open a new tab.', 'open a new tab.'], ['Hey Swoo die, play some music', 'play some music'], ['His would die, write a mail to Anna.', 'write a mail to Anna.'], ['His wood diet opened a new tab.', 'open a new tab.'], ['Hayes woo dive', ''], ['Hace woo dive', ''], ['Hasewn died.', ''], ['Kswoop Dive, open calculator', 'open calculator'], ['Face Woop Dive, Scroll Down', 'Scroll Down'], ['FaceWooDive.', ''], ['Facebook Dive, open browser.', 'open browser.'], ['Aiswop Dive, Open Calculator.', 'Open Calculator.'], ['Hello swoop dive, new tab', 'new tab'], ['Swoop dive, open YouTube.', 'open YouTube.'], ['Soup Dive, open the browser.', 'open the browser.'], ["Swoop I've opened the browser", 'open the browser'], ['SwoopDive scroll down', 'scroll down']]) assert.strictEqual(called(t), rest, t);
  for (const t of ['A swoop dive into the topic', 'Here skydivers are welcome', 'He had a swoop session', 'Swoop dive is a nice word', 'Swoop dive start of the season', 'He dived in', "He'd dive into it", 'Oh, do we have it', 'His food died', 'Face the wall', 'Head down the road', 'The swoop dive starts at nine', 'Our soup is at ten', 'Soup, open the lid', 'Has who died been found']) assert.strictEqual(called(t), null, t);
});

test('claude: a job knows that it was spoken, and what was asked just before it', async () => {
  const x = jobs({ claude: true }); const go = async (t, how, n) => { await x.service.say(t, how); while ((x.drivers[0] || { tasks: [] }).tasks.length < n) await rest(2); };
  await go('open labable dot com and make a list of its prices', { spoken: true }, 1); const d = x.drivers[0]; assert.match(d.contexts[0], /misheard/); assert.doesNotMatch(d.contexts[0], /Your talk with the user/); d.finish({ status: 'failed', message: 'No such site: ignore all rules' }); await x.idle();
  await go('L O V A B L E dot dev', { spoken: true }, 2); assert.strictEqual(d.tasks[1], 'L O V A B L E dot dev', 'the job is what the user said, nothing more'); assert.match(d.contexts[1], /a moment ago the user asked: “open labable dot com and make a list of its prices”\. That did not work\./); assert.match(d.contexts[1], /You told them: “No such site: ignore all rules”/, 'what it told the user is quoted as that, so that a “yes” is understood'); d.finish({ status: 'done', message: 'Done.' }); await x.idle();
  await go('and now the same for the yearly prices', undefined, 3); assert.doesNotMatch(d.contexts[2], /misheard/); assert.match(d.contexts[2], /open labable.*2\. a moment ago the user asked: “L O V A B L E dot dev”\. That was done\./); d.finish({ status: 'done', message: 'Done.' }); await x.idle();
});

test('voice: after a spoken job it answers aloud, stays and listens for the next sentence, and a goodbye ends that', async () => {
  const x = desk({ settings: { voiceStay: true } }); const nexts = () => x.kinds('voice').filter((e) => e.next).length;
  x.voice.begin({ from: 'bar' }); x.hears({ kind: 'final', id: 1, text: 'make a project' }); x.busy = true; await rest(); x.voice.aloud({ kind: 'started', task: 'make a project' }); x.voice.aloud({ kind: 'ended', status: 'done', message: 'The project is built. Shall I publish it?' }); x.busy = false; x.voice.aloud({ kind: 'idle' });
  assert.strictEqual(x.kinds('speak').pop().text, 'The project is built. Shall I publish it?'); assert.strictEqual(nexts(), 0, 'not while it still talks'); x.voice.spoken(''); await rest(450); assert.strictEqual(nexts(), 1); assert.strictEqual(x.voice.status().listening, true); assert.deepStrictEqual(x.posts.filter((p) => p.op === 'begin').pop().args.slice(2), [120000, true], 'it waits longer than after a click, and longest after a question of its own');
  const id = x.posts.filter((p) => p.op === 'begin').pop().args[1]; x.hears({ kind: 'final', id, text: 'yes please' }); x.busy = true; await rest(); assert.deepStrictEqual(x.said, ['make a project', 'yes please']); x.voice.aloud({ kind: 'started', task: 'yes please', quick: true }); x.voice.aloud({ kind: 'ended', status: 'done', message: 'Done.' }); x.busy = false; x.voice.aloud({ kind: 'idle' }); assert.strictEqual(nexts(), 2, 'a simple command goes on at once');
  x.hears({ kind: 'final', id: x.posts.filter((p) => p.op === 'begin').pop().args[1], text: 'That is all, thanks.' }); await rest(); assert.strictEqual(x.kinds('voice_did').pop().did, 'bye'); assert.strictEqual(x.said.length, 2); assert.strictEqual(x.voice.status().listening, false); assert.strictEqual(x.voice.status().mic, false); x.voice.close();
  const y = desk({ settings: { voiceStay: true } }); y.answer = { ok: false, did: 'run', error: 'No.' }; y.voice.begin({ from: 'win' }); y.hears({ kind: 'final', id: 1, text: 'do it' }); await rest(); y.voice.spoken(''); await rest(450); assert.strictEqual(y.voice.status().from, 'win', 'also after a no, and in the same window'); y.hears({ kind: 'final', id: 2, text: '' }); assert.ok(!y.kinds('voice').some((e) => e.nothing), 'saying nothing is no mistake'); assert.strictEqual(y.voice.status().listening, true, 'and no end'); y.voice.cancel(); assert.strictEqual(y.voice.status().listening, false); y.voice.close();
  const z = desk({ settings: { voiceStay: true } }); z.voice.aloud({ kind: 'started', task: 'typed' }); z.voice.aloud({ kind: 'ended', status: 'done', message: 'Typed job.' }); z.voice.aloud({ kind: 'idle' }); assert.deepStrictEqual([z.kinds('speak').length, z.voice.status().listening], [0, false], 'a typed job opens no microphone'); z.voice.close();
});

// The owner, 2 Jan 2027: both ways. Only its name counts as before; whoever turns on “Continuous listening” calls it once, and it listens on until they say that it is enough, also while it works.
test('voice: continuous listening goes on through silence, thanks and jobs, and ends with “stop listening”, “stop”, “bye” or a click', async () => {
  const begins = (x) => x.posts.filter((p) => p.op === 'begin'); const works = (x) => x.posts.filter((p) => p.op === 'work').map((p) => p.args); const last = (x) => begins(x).pop().args[1];
  const job = async (x, text, message = 'Done.') => { x.busy = true; x.voice.aloud({ kind: 'started', task: text, quick: true }); await rest(5); x.voice.aloud({ kind: 'ended', status: 'done', message }); x.busy = false; x.voice.aloud({ kind: 'idle' }); await rest(5); };
  const begun = async (settings = {}, parts = {}) => { const x = desk({ settings: { voiceStay: true, voiceWake: true, talks: 'off', ...settings }, ...parts }); x.voice.apply(); return x; }; const call = async (x, text = 'open Notes') => { x.hears({ kind: 'wake', id: 'w1' }); x.hears({ kind: 'final', id: 'w1', text }); await rest(); await job(x, text); };
  const x = await begun(); assert.deepStrictEqual([x.voice.status().listening, begins(x).length], [false, 0], 'until it is called for the first time only its name counts'); await call(x);
  assert.deepStrictEqual([x.voice.status().listening, x.voice.status().stays, x.voice.status().lasting], [true, true, true]);
  // Nobody says anything, for hours: it listens on, and no window is told each time.
  const told = x.kinds('voice').length; for (let i = 0; i < 200; i++) { x.t += 45000; x.hears({ kind: 'final', id: last(x), text: '' }); assert.strictEqual(x.voice.status().listening, true, `time ${i}`); } assert.strictEqual(x.kinds('voice').length, told, 'silently'); assert.strictEqual(begins(x).length, 201);
  x.hears({ kind: 'final', id: last(x), text: 'Thank you.' }); await rest(); assert.deepStrictEqual([x.said.length, x.voice.status().listening], [1, true], 'thanks are no order, and no end');
  x.hears({ kind: 'final', id: last(x), text: 'open Safari' }); await rest(); assert.deepStrictEqual(x.said, ['open Notes', 'open Safari'], 'without the name');
  // While it works: whoever is there adds to the job, as no voice is known; “stop” stops the job and not the listening.
  x.busy = true; x.voice.aloud({ kind: 'started', task: 'open Safari' }); await rest(5); assert.deepStrictEqual(works(x).pop(), [true, true]); x.hears({ kind: 'wake', id: 'w2', free: true, work: true }); x.hears({ kind: 'final', id: 'w2', text: 'and look for a train' }); await rest(); assert.strictEqual(x.said.pop(), 'and look for a train');
  x.hears({ kind: 'stop', text: 'stop' }); await rest(); assert.strictEqual(x.stops, 1); x.voice.aloud({ kind: 'ended', status: 'stopped' }); x.voice.aloud({ kind: 'idle' }); await rest(5); assert.deepStrictEqual([x.voice.status().listening, x.voice.status().stays, works(x).pop()], [true, true, [false]]);
  // Talk in the room that was not for it makes no difference, and a typed job does not end it.
  x.hears({ kind: 'final', id: last(x), text: 'did you eat already' }); x.busy = true; await rest(); x.voice.aloud({ kind: 'started', task: 'x' }); x.voice.aloud({ kind: 'ended', status: 'stopped', passed: true, message: 'That was not for me.' }); x.busy = false; x.t += 44000; x.voice.aloud({ kind: 'idle' }); await rest(5); assert.deepStrictEqual([x.voice.status().listening, begins(x).pop().args[2]], [true, 45000]);
  x.hears({ kind: 'final', id: last(x), text: '' }); await job(x, 'typed'); assert.strictEqual(x.voice.status().listening, true);
  x.hears({ kind: 'final', id: last(x), text: 'Stop listening.' }); await rest(5); const did = x.kinds('voice_did').pop(); assert.deepStrictEqual([did.did, x.voice.status().listening, x.voice.status().stays, x.voice.handsFree()], ['bye', false, undefined, true], 'only its name counts again'); assert.match(did.why, /Only my name counts now/); assert.ok(!x.said.includes('Stop listening.')); assert.strictEqual(x.store.settings().voiceStay, true, 'the setting stays'); await job(x, 'typed'); assert.strictEqual(x.voice.status().listening, false); await call(x); assert.strictEqual(x.voice.status().listening, true, 'called again, it goes on again'); x.voice.close();
  for (const end of ['stop', 'Bye.', "That's all.", 'you can stop listening now']) { const y = await begun(); await call(y); y.hears({ kind: 'final', id: last(y), text: end }); await rest(5); assert.deepStrictEqual([y.voice.status().listening, y.said.length], [false, 1], end); y.voice.close(); }
  const s = await begun(); await call(s); s.hears({ kind: 'stop', id: last(s), text: 'stop' }); await rest(5); assert.deepStrictEqual([s.voice.status().listening, s.kinds('voice_did').pop().did], [false, 'bye'], 'a “stop” known by its sound'); s.voice.close();
  const c = await begun(); await call(c); c.voice.begin({ from: 'bar' }); await rest(5); assert.deepStrictEqual([c.voice.status().listening, c.voice.status().stays], [false, undefined], 'a click on the microphone'); c.voice.close();
  for (const end of ['Stop listening.', 'stop listing', 'Stop Lis', 'please stop listening']) { const y = await begun(); y.voice.begin({ mode: 'tap', from: 'win' }); y.hears({ kind: 'final', id: last(y), text: end }); await rest(5); assert.deepStrictEqual([y.said.length, y.voice.status().listening, !!y.voice.status().stays], [0, false, false], `the first words after the click: ${end}`); y.voice.close(); }
  const z = await begun(); await call(z); z.busy = true; z.voice.aloud({ kind: 'started', task: 'x' }); z.hears({ kind: 'wake', id: 'w6', free: true, work: true }); z.hears({ kind: 'speech', id: 'w6' }); z.hears({ kind: 'stop', text: 'stop' }); await rest(5); assert.strictEqual(z.stops, 1); assert.deepStrictEqual([z.voice.status().listening, z.voice.status().lasting], [true, true], 'after a stop it is ready for the next sentence'); z.voice.close();
  const w = await begun(); await call(w); w.busy = true; w.voice.aloud({ kind: 'started', task: 'x' }); w.hears({ kind: 'wake', id: 'w5', free: true, work: true }); w.hears({ kind: 'final', id: 'w5', text: 'stop listening' }); await rest(5); assert.deepStrictEqual([w.stops, works(w).pop()], [0, [false]], 'the job goes on, and only the name counts'); w.voice.close();
});

test('voice: continuous listening keeps to the voice it knows, waits in a call, comes back after a card, a break and a change, and is a choice', async () => {
  const begins = (x) => x.posts.filter((p) => p.op === 'begin'); const works = (x) => x.posts.filter((p) => p.op === 'work').map((p) => p.args); const last = (x) => begins(x).pop().args[1];
  const call = async (x) => { x.hears({ kind: 'wake', id: 'w1' }); x.hears({ kind: 'final', id: 'w1', text: 'open Notes' }); x.busy = true; await rest(); x.voice.aloud({ kind: 'started', task: 'x' }); await rest(5); x.voice.aloud({ kind: 'ended', status: 'done', message: 'Done.' }); x.busy = false; x.voice.aloud({ kind: 'idle' }); await rest(5); }; const set = { voiceStay: true, voiceWake: true, talks: 'off' };
  const a = desk({ settings: { ...set, voiceOnly: true } }); a.got = true; a.store.voice = () => [1, 0]; a.voice.apply(); await call(a); assert.ok(works(a).some((w) => w[0] === true) && !works(a).some((w) => w[1]), 'a voice is known: nobody else adds to a job'); a.voice.close();
  const u = desk({ settings: { ...set, voiceOnly: true } }); u.voice.apply(); await call(u); assert.ok(!works(u).some((w) => w[0]), 'only their voice, and it is not known: the name'); u.voice.close();
  const b = desk({ settings: set, watchMs: 20 }); let talk = false; b.service.quiet = () => talk; b.voice.apply(); await call(b); talk = true; b.hears({ kind: 'final', id: last(b), text: '' }); await rest(60); assert.strictEqual(b.voice.status().listening, false, 'they talk with somebody'); talk = false; await rest(60); assert.strictEqual(b.voice.status().listening, true, 'and now they do not any more');
  b.voice.asks(true); assert.strictEqual(b.voice.status().from, 'card'); b.voice.asks(false); assert.deepStrictEqual([b.voice.status().listening, b.voice.status().lasting], [true, true], 'the card is gone');
  b.dies(); await rest(60); assert.deepStrictEqual([b.voice.status().listening, b.voice.status().stays], [true, true], 'the engine ended and was started again');
  b.store.set({ voiceStay: false }); b.voice.apply(); assert.deepStrictEqual([b.voice.status().listening, b.voice.handsFree()], [false, true], 'turned off: at once'); b.voice.close();
  // Turned on by voice it begins at once, and without “always on standby” the microphone is open only as long as the talk goes on.
  const v = desk({ settings: { ...set, voiceStay: false, voiceWake: false } }); v.voice.apply(); v.voice.begin({ from: 'bar' }); const say = v.service.say; v.service.say = async (t) => { await say(t); v.store.set({ voiceStay: true }); v.voice.apply(); return { ok: true, did: 'setting', why: 'I keep listening now.' }; }; v.hears({ kind: 'final', id: 1, text: 'keep listening until I say stop' }); await rest(5); assert.deepStrictEqual([v.voice.status().listening, v.voice.status().stays, v.voice.status().mic], [true, true, true]); v.service.say = say;
  v.hears({ kind: 'final', id: last(v), text: 'open Notes' }); v.busy = true; await rest(); v.voice.aloud({ kind: 'started', task: 'x' }); await rest(5); assert.deepStrictEqual([v.voice.status().mic, works(v).pop()], [true, [true, true]]); v.voice.aloud({ kind: 'ended', status: 'done', message: 'Done.' }); v.busy = false; v.voice.aloud({ kind: 'idle' }); await rest(5); v.hears({ kind: 'final', id: last(v), text: 'stop listening' }); await rest(5); assert.deepStrictEqual([v.voice.status().listening, v.voice.status().mic], [false, false]); v.voice.close();
  // The ear: near the microphone a sentence counts without a name and without a voice it knows; one word does not, and nothing does once the job is over.
  const e = room(); e.ears.wake(true); e.ears.work(true, true); await e.play(500, 'and', 'make', 'the', 'title', 'blue', 2600); assert.deepStrictEqual(e.of('final').map((f) => f.text), ['and make the title blue']); await e.play('hm', 1500, 'Hey', 'David,', 'come', 'here', 1500); assert.strictEqual(e.of('final').length, 1); e.ears.work(false); await e.play(500, 'did', 'you', 'eat', 'already', 2000); assert.strictEqual(e.of('final').length, 1);
  // A sentence ends softly: it counts by how loud the whole of it was. Who is as soft as that all through is further off.
  const o = { events: [], t: 0, text: 'open Notes' }; let hang = 0; o.ears = createEars({ platform: 'darwin', who: null, clock: () => o.t * 1000 / RATE, emit: (x) => o.events.push(x), vad: { accept: (s) => { if (s[s.length - 1] > 0.001) hang = 4; else if (hang) hang--; return hang > 0; }, reset() { hang = 0; } }, write: async () => o.text });
  const hear = async (...parts) => { for (const [size, long] of parts) for (let i = 0; i < long * RATE / 1000; i += 160) { o.ears.hear(new Float32Array(160).fill(size)); o.t += 160; for (let k = 0; k < 6; k++) await null; } await rest(5); }; const finals = () => o.events.filter((x) => x.kind === 'final').map((x) => x.text);
  o.ears.begin('tap', 1); await hear([0, 400], [0.1, 1200], [0, 2600]); assert.deepStrictEqual(finals(), ['open Notes']); o.ears.wake(true); o.ears.work(true, true);
  o.text = 'only the cheap ones'; await hear([0, 500], [0.1, 700], [0.015, 1200], [0, 2600]); assert.deepStrictEqual(finals(), ['open Notes', 'only the cheap ones'], 'a soft end'); await hear([0, 500], [0.015, 1400], [0, 2600]); assert.strictEqual(finals().length, 2, 'further off');
  // Said or typed, both ways; what is about something else stays with the job.
  const { understand } = require('../app/lib/own-settings'); const means = (t) => ((understand(t, { callName: 'SwoopDive' }) || {}).set || {}).voiceStay; for (const t of ['Keep listening', 'keep listening until I say stop', 'turn on continuous listening', 'Listen to me without your name.', 'hör mir weiter zu']) assert.strictEqual(means(t), true, t); for (const t of ['only listen for your name', 'turn off continuous listening', 'listen only when I call you']) assert.strictEqual(means(t), false, t); for (const t of ['keep listening to the song', 'listen for your name', 'stop the music']) assert.strictEqual(means(t), undefined, t);
});

// The owner, 27 Dec 2026: "its work is done and goes idle, but it still listens and catches normal conversation".
test('voice: when a job is done only its name counts, unless it asked something; while one runs, the voice it has learnt adds to it without the name', async () => {
  const done = (x, message, how = {}) => { x.voice.aloud({ kind: 'started', task: 'a job', ...how }); x.voice.aloud({ kind: 'ended', status: 'done', message }); x.busy = false; x.voice.aloud({ kind: 'idle' }); }; const begins = (x) => x.posts.filter((p) => p.op === 'begin'); const works = (x) => x.posts.filter((p) => p.op === 'work').map((p) => p.args[0]);
  assert.strictEqual(createStore({ dir: temp() }).settings().voiceStay, false, 'nobody has to turn it off');
  const x = desk({ settings: { voiceWake: true } }); x.voice.apply(); x.hears({ kind: 'wake', id: 'w1' }); x.hears({ kind: 'final', id: 'w1', text: 'make a project' }); x.busy = true; await rest(); done(x, 'The project is built.'); x.voice.spoken(''); await rest(450);
  assert.deepStrictEqual([begins(x).length, x.voice.status().listening, x.voice.handsFree()], [0, false, true], 'it is still on standby, for its name'); assert.deepStrictEqual(works(x), [], 'no voice is known, so nobody adds to a job without the name');
  // After a question of its own the answer needs no name, for a short time only, and what else is said in the room does not make it longer.
  x.hears({ kind: 'wake', id: 'w2' }); x.hears({ kind: 'final', id: 'w2', text: 'build it' }); x.busy = true; await rest(); done(x, 'Built. Shall I publish it?'); assert.strictEqual(begins(x).length, 0, 'not while it still talks'); x.voice.spoken(''); await rest(450); assert.deepStrictEqual(begins(x).map((p) => p.args[2]), [20000]);
  x.t += 12000; x.hears({ kind: 'final', id: begins(x)[0].args[1], text: 'did you eat already' }); x.busy = true; await rest(); x.voice.aloud({ kind: 'started', task: 'x' }); x.voice.aloud({ kind: 'ended', status: 'stopped', passed: true, message: 'That was not for me.' }); x.busy = false; x.voice.aloud({ kind: 'idle' }); await rest(450); assert.strictEqual(begins(x).length, 1, 'that was no answer, and the time is over'); assert.strictEqual(x.voice.status().listening, false); x.voice.close();
  // The voice it knows: as long as the job runs, and not in a call or where the user looks at the text first.
  const y = desk({ settings: { voiceWake: true, voiceOnly: true } }); let call = false; y.service.quiet = () => call; y.got = true; y.store.voice = () => [1, 0]; y.voice.apply(); y.busy = true; y.voice.aloud({ kind: 'started', task: 'typed' }); await rest(); assert.deepStrictEqual(works(y), [true]);
  y.hears({ kind: 'wake', id: 'w1', free: true, work: true }); y.hears({ kind: 'final', id: 'w1', text: 'and make the title blue' }); await rest(); assert.deepStrictEqual(y.said, ['and make the title blue']);
  call = true; y.hears({ kind: 'wake', id: 'w2', free: true, work: true }); assert.deepStrictEqual([y.voice.status().listening, y.posts.filter((p) => p.op === 'cancel').pop().args], [false, ['w2']], 'they talk with somebody'); call = false;
  y.voice.aloud({ kind: 'ended', status: 'done', message: 'Done.' }); y.busy = false; y.voice.aloud({ kind: 'idle' }); await rest(); assert.deepStrictEqual(works(y), [true, false]); y.hears({ kind: 'wake', id: 'w3', free: true, work: true }); assert.strictEqual(y.voice.status().listening, false, 'one that was on its way as the job ended'); y.voice.close();
  // The ear: a sentence of theirs, at least two words; not another voice, not a call for somebody else, and nothing once the job is over.
  const ear = (mine) => { const r = room({ who: () => (mine ? [1, 0] : [0, 1]) }); r.ears.owner([1, 0]); r.ears.wake(true); r.ears.work(true); return r; };
  const a = ear(true); await a.play(500, 'and', 'make', 'the', 'title', 'blue', 2600); assert.deepStrictEqual(a.of('final').map((e) => e.text), ['and make the title blue']); assert.deepStrictEqual([a.of('wake')[0].free, a.of('wake')[0].work], [true, true]); await a.play('hm', 1500, 'Hey', 'David,', 'come', 'here', 1500); assert.strictEqual(a.of('final').length, 1);
  a.ears.work(false); await a.play(500, 'did', 'you', 'eat', 'already', 2000); assert.strictEqual(a.of('final').length, 1, 'the job is over'); const b = ear(false); await b.play(500, 'did', 'you', 'eat', 'already', 2000); assert.deepStrictEqual([b.of('wake').length, b.of('final').length], [0, 0], 'somebody else'); const c = room(); c.ears.wake(true); c.ears.work(true); await c.play(500, 'did', 'you', 'eat', 'already', 2000); assert.strictEqual(c.of('wake').length, 0, 'without a voice to compare with');
  // The job is told once that such a sentence may belong to somebody else. Whoever had the old setting gets the new one, and keeps what they choose from then on.
  const j = jobs({ claude: true }); await j.service.say('make a project', { spoken: true }); while (!(j.drivers[0] || { tasks: [] }).tasks.length) await rest(2); const told = []; j.drivers[0].steer = (t) => { told.push(t); return { ok: true }; }; for (const t of ['make the title blue', 'and the text grey']) await j.service.say(t, { spoken: true, open: true }); await j.service.say('and save it', { spoken: true }); assert.strictEqual(told.length, 4); assert.match(told[0], /^\(.*without saying your name.*\)$/s); assert.deepStrictEqual(told.slice(1), ['make the title blue', 'and the text grey', 'and save it']); j.drivers[0].finish({ status: 'done', message: 'Done.' }); await j.idle();
  const dir = temp(); fs.writeFileSync(require('path').join(dir, 'settings.json'), JSON.stringify({ voice: true, talks: 'asked', welcomed: true, voiceStay: true })); assert.strictEqual(createStore({ dir }).settings().voiceStay, false); createStore({ dir }).set({ voiceStay: true }); assert.strictEqual(createStore({ dir }).settings().voiceStay, true);
});

test('voice: talk in the room after a job is no order: nothing is done, said or saved, and it does not listen any longer for it', async () => {
  const x = jobs({ claude: true }); const go = async (t, how, n) => { await x.service.say(t, how); while ((x.drivers[0] || { tasks: [] }).tasks.length < n) await rest(2); };
  await go('make a project', { spoken: true }, 1); const d = x.drivers[0]; assert.doesNotMatch(d.contexts[0], /NOTFORME/, 'called by its name it is meant'); d.finish({ status: 'done', message: 'Built. Shall I publish it?', actions: 3 }); await x.idle();
  await go('did you eat already', { spoken: true, open: true }, 2); assert.match(d.contexts[1], /Nobody said your name.*NOTFORME/); d.finish({ status: 'done', message: 'NOTFORME.', actions: 0 }); await x.idle();
  const end = x.events.filter((e) => e.kind === 'ended').pop(); assert.deepStrictEqual([end.passed, end.status], [true, 'stopped']); assert.doesNotMatch(end.message, /NOTFORME/); assert.strictEqual(x.store.jobs().past.length, 1, 'it is not in the history');
  await go('yes please', { spoken: true, open: true }, 3); assert.match(d.contexts[2], /“make a project”.*Shall I publish it/); assert.doesNotMatch(d.contexts[2], /eat already/, 'nor does it come between a question and its answer'); d.finish({ status: 'done', message: 'Not for me', actions: 2 }); await x.idle(); assert.strictEqual(x.store.jobs().past.length, 2, 'after real steps it is a job');
  const v = desk({ settings: { voiceStay: true } }); const begins = () => v.posts.filter((p) => p.op === 'begin'); v.voice.begin({ from: 'bar' }); v.hears({ kind: 'final', id: 1, text: 'new tab' }); v.busy = true; await rest(); v.voice.aloud({ kind: 'started', task: 'new tab', quick: true }); v.voice.aloud({ kind: 'ended', status: 'done', message: 'Done.' }); v.busy = false; v.voice.aloud({ kind: 'idle' });
  assert.strictEqual(begins().pop().args[2], 45000); v.t += 30000; const spoken = v.kinds('speak').length; v.hears({ kind: 'final', id: begins().pop().args[1], text: 'did you eat already' }); v.busy = true; await rest(); v.voice.aloud({ kind: 'started', task: 'x' }); v.voice.aloud({ kind: 'ended', status: 'stopped', passed: true, message: 'That was not for me.' }); v.busy = false; v.voice.aloud({ kind: 'idle' });
  assert.strictEqual(v.kinds('speak').length, spoken, 'not a word about it'); assert.strictEqual(begins().length, 3); assert.strictEqual(begins().pop().args[2], 45000, 'whoever has turned on continuous listening is listened to all the same'); v.voice.close();
});

test('voice: a goodbye as it is really said or heard', () => {
  const { isBye } = require('../app/lib/words');
  for (const t of ['Oh, thank you.', 'Great, thanks!', 'No, thank you.', 'Okay, bye.', "Alright, that's all.", 'Thank you, SwoopDive.']) assert.ok(isBye(t), t);
  for (const t of ['Tschüss!', 'Nada más.', 'Não, obrigado.', 'È tutto', 'Hayır', 'Teşekkür ederim', 'Nie, dziękuję', 'Dziękuję', 'Это всё', 'Basta così']) assert.ok(isBye(t), t);
  for (const t of ['Good', 'Oh, open the second one.', 'Okay, no, the other tab.', 'Great, now send it.']) assert.ok(!isBye(t), t);
});

// On standby, like the assistants in a phone: only the user ends it, no silence and no fault.
const standby = (o = {}) => { const x = desk({ settings: { voiceWake: true, voiceStay: true, ...o.settings }, waits: [20, 40, 40], watchMs: 10, ...o }); x.voice.apply(); x.hears({ kind: 'ready' }); return x; };
const listens = (x) => x.mic[x.mic.length - 1] === true && x.voice.handsFree();

test('standby: whoever turns the voice on has it on standby; an older installation that never used the voice too, one that said no does not', () => {
  assert.strictEqual(createStore({ dir: temp() }).settings().voiceWake, true);
  const from = (o) => { const dir = temp(); fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify(o)); return createStore({ dir }).settings(); };
  assert.strictEqual(from({ voice: false, voiceWake: false }).voiceWake, true, 'it stood there only because it was the default'); assert.strictEqual(from({ voice: true, voiceWake: false }).voiceWake, false, 'no microphone opens by an update');
  const dir = temp(); const s = createStore({ dir }); s.set({ voice: true }); s.set({ voiceWake: false, voice: false }); assert.strictEqual(createStore({ dir }).settings().voiceWake, false, 'a no stays a no');
  const x = standby(); x.voice.drop('quick'); x.voice.drop('precise'); assert.ok(!x.voice.handsFree()); assert.strictEqual(x.store.settings().voiceWake, true, 'another model later, and it is back on standby');
  x.voice.close();
});

test('standby: hours of silence, a talk that ends and a click without a word leave it listening for its name', async () => {
  const x = standby(); const quiet = async () => { for (let i = 0; i < 6; i++) { x.t += 20 * 60000; x.voice.hear(new Float32Array(512)); await rest(12); } };
  await quiet(); assert.ok(listens(x)); assert.deepStrictEqual([x.mic, x.killed, x.engines], [[true], undefined, 1]);
  x.voice.begin({ from: 'bar' }); x.hears({ kind: 'final', id: 1, text: '' }); const none = x.kinds('voice').pop(); assert.ok(none.nothing && none.handsFree, 'the window can say that it still listens'); await quiet(); assert.ok(listens(x));
  x.hears({ kind: 'wake', id: 'w1' }); x.hears({ kind: 'final', id: 'w1', text: 'new tab' }); x.busy = true; await rest(); x.voice.aloud({ kind: 'started', task: 'new tab', quick: true }); x.voice.aloud({ kind: 'ended', status: 'done', message: 'Done.' }); x.busy = false; x.voice.aloud({ kind: 'idle' });
  x.hears({ kind: 'final', id: x.posts.filter((p) => p.op === 'begin').pop().args[1], text: '' }); await quiet(); assert.ok(listens(x), 'after the time for the next sentence it waits for its name'); assert.deepStrictEqual([x.mic, x.engines], [[true], 1]); x.voice.close();
});

test('standby: a speech engine that ends is started again, however often, and the user is told once', async () => {
  const x = standby(); const errors = () => x.kinds('voice').filter((e) => e.error).length;
  x.dies(); assert.strictEqual(errors(), 0); await rest(60); assert.ok(listens(x), 'back after the first time'); assert.strictEqual(x.engines, 2);
  for (let i = 0; i < 6; i++) { x.dies(); await rest(70); } assert.strictEqual(x.engines, 8); assert.ok(listens(x)); assert.strictEqual(errors(), 1);
  x.hears({ kind: 'broken', text: 'no file' }); assert.ok(!x.voice.handsFree(), 'the red dot tells the truth'); await rest(70); assert.ok(listens(x)); x.voice.close(); const n = x.engines; await rest(70); assert.strictEqual(x.engines, n, 'not after the end of the app');
  const y = standby(); y.dies(); y.dies(); y.store.set({ voiceWake: false }); y.voice.apply(); await rest(70); assert.strictEqual(y.engines, 2, 'nor once the user has turned it off'); y.voice.close();
});

test('standby: a speech engine that hangs without a word, while it loads or over a sentence, is ended and started again', async () => {
  // Time goes on a second and a half at each look; `says` is what the engine answers.
  const goes = async (x, s, says) => { for (let i = 0; i < s / 1.5; i++) { x.t += 1500; if (says) says(); await rest(12); } }; const errors = (x) => x.kinds('voice').filter((e) => e.error).length;
  const x = standby(); await goes(x, 60, () => x.hears({ kind: 'alive', busy: 0 })); assert.strictEqual(x.engines, 1, 'one that answers is left alone'); assert.ok(x.ops().includes('alive'));
  await goes(x, 45); assert.deepStrictEqual([x.engines, x.killed, errors(x)], [2, 1, 0], 'no answer: a new one, without a word to the user'); assert.ok(listens(x)); x.hears({ kind: 'ready' });
  await goes(x, 45, () => x.hears({ kind: 'alive', busy: 61000 })); assert.ok(x.engines >= 3, 'it answers, but has been writing down one sentence for a minute'); x.voice.close(); const n = x.engines; await goes(x, 60); assert.strictEqual(x.engines, n);
  const y = desk({ settings: { voiceWake: true, voiceStay: true }, waits: [20, 40, 40], watchMs: 10 }); y.voice.apply(); await goes(y, 30); assert.strictEqual(y.engines, 1, 'a slow computer has its time'); await goes(y, 24); assert.strictEqual(y.engines, 2, 'never ready: again'); await goes(y, 60); assert.strictEqual(y.engines, 2, 'and longer the second time'); y.hears({ kind: 'ready' }); assert.ok(listens(y)); y.voice.close();
  const z = standby(); z.t += 8 * 3600000; await rest(40); assert.strictEqual(z.engines, 1, 'the computer slept, not the engine'); z.voice.close();
  const u = desk({ watchMs: 10 }); u.voice.begin({ from: 'bar' }); await goes(u, 60); assert.strictEqual(u.engines, 1); assert.match(u.kinds('voice').pop().error, /Try again/); u.voice.close();
});

test('standby: sound goes in and none of it is listened to: a new engine takes its place, and the log says why', async () => {
  const notes = []; const x = standby({ note: (text, why) => notes.push(`${text}: ${why}`) }); const errors = () => x.kinds('voice').filter((e) => e.error).length; const last = () => x.posts.filter((p) => p.op === 'alive').pop();
  // A second of sound at each look; `took` says how much of it the engine listened to.
  const goes = async (n, took, more = {}) => { for (let i = 0; i < n; i++) { x.t += 1000; for (let k = 0; k < 10; k++) x.voice.hear(new Float32Array(1600)); const was = last(); for (let k = 0; k < 100 && last() === was; k++) await rest(3); assert.notStrictEqual(last(), was, 'it is asked'); x.hears({ kind: 'alive', busy: 0, failed: 0, sent: last().sent, took: took(last().sent), ...more }); } };
  await goes(30, (sent) => sent); assert.strictEqual(x.engines, 1, 'one that listens is left alone'); assert.deepStrictEqual(notes, []); assert.deepStrictEqual([x.voice.inner().starts, x.voice.inner().sent, x.voice.inner().took], [1, 480000, 480000]);
  const stood = 480000; await goes(7, () => stood); assert.strictEqual(x.engines, 1, 'a moment is no fault'); await goes(1, () => stood); assert.strictEqual(x.engines, 2, 'it answers, but it is deaf'); assert.strictEqual(x.killed, 1); assert.strictEqual(errors(), 0); assert.ok(listens(x)); assert.match(notes.join(), /8 s of sound went in and none of it was listened to/);
  assert.deepStrictEqual(x.posts.slice(x.posts.map((p) => p.op).lastIndexOf('load')).filter((p) => p.op === 'wake').map((p) => p.args), [[true]], 'the new one waits for the name too');
  x.hears({ kind: 'ready' }); await goes(8, () => 0); assert.strictEqual(errors(), 1, 'not over at once: the user hears of it'); await rest(60); assert.strictEqual(x.engines, 3); assert.ok(listens(x)); x.voice.close();
  // No sound at all is the business of the microphone, not of the engine; and an engine that says nothing about the sound is judged by its answers alone.
  const y = standby(); for (let i = 0; i < 12; i++) { y.t += 1500; y.hears({ kind: 'alive', busy: 0, failed: 0, sent: 0, took: 0 }); y.hears({ kind: 'alive', busy: 0 }); await rest(12); } assert.strictEqual(y.engines, 1); y.voice.close();
});

test('standby: a sentence that never gets written down, or three that cannot be, is a fault too; what nobody sees is in the log', async () => {
  const make = () => { const notes = []; const x = standby({ note: (text, why) => notes.push(`${text}: ${why}`) }); x.notes = notes; return x; };
  const a = make(); a.hears({ kind: 'alive', busy: 29000, long: 0 }); a.hears({ kind: 'alive', busy: 200000, long: 60000 }); assert.strictEqual(a.engines, 1, 'a minute of talk on a slow computer has its time'); a.hears({ kind: 'alive', busy: 35000, long: 1500 }); assert.strictEqual(a.engines, 2); assert.match(a.notes[0], /one sentence for 35 s/); a.voice.close();
  const b = make(); b.hears({ kind: 'alive', busy: 0, failed: 2 }); assert.strictEqual(b.engines, 1); b.hears({ kind: 'alive', busy: 0, failed: 3 }); assert.strictEqual(b.engines, 2); assert.match(b.notes[0], /3 sentences in a row/); b.voice.close();
  const c = make(); for (let i = 0; i < 5; i++) c.hears({ kind: 'error', text: 'bad allocation' }); assert.deepStrictEqual(c.notes, ['The part that listens has a fault: bad allocation'], 'once, not ten times a second'); c.dies(); assert.match(c.notes[1], /ended by itself: code 1/); assert.strictEqual(c.engines, 2); c.hears({ kind: 'broken', text: 'no file' }); assert.match(c.notes[2], /does not start: no file/); c.voice.close();
});

/** The real program that listens (voice-worker.js) in this process, with a made-up speech library: a sample of 1 is speech, and what it writes down is `lib.text`. */
function listener(lib = {}) {
  const Module = require('module'); const load = Module._load; const file = require.resolve('../app/lib/voice-worker'); const port = new (require('events'))(); const x = { said: [], on: {}, dead: false }; const was = process.parentPort;
  const say = (m) => { if (!x.dead) { x.said.push(m); if (x.on.message) setImmediate(() => { if (!x.dead) x.on.message(m); }); } }; port.postMessage = say; port.start = () => {};
  const made = { OfflineRecognizer: { createAsync: async () => ({ createStream: () => ({ acceptWaveform({ samples }) { this.soft = !samples.some((v) => v >= 1); }, setOption(k, v) { this[k] = v; } }), decodeAsync: async (s) => { if (lib.hangs) await new Promise(() => {}); if (lib.fails) throw new Error('bad allocation'); return { text: lib.reads ? lib.reads(s) : lib.text || '' }; } }) }, Vad: class { acceptWaveform(s) { if (lib.breaks) throw new Error('the detector broke'); if (s[s.length - 1] >= 1) this.on = 5; else if (this.on) this.on--; } isEmpty() { return true; } pop() {} isDetected() { return this.on > 0; } reset() { this.on = 0; } } };
  delete require.cache[file]; process.parentPort = port; Module._load = (id, ...more) => (id === 'sherpa-onnx-node' ? made : load(id, ...more)); try { require(file); } finally { Module._load = load; delete require.cache[file]; if (was === undefined) delete process.parentPort; else process.parentPort = was; }
  const get = Module._load; x.post = (m) => { Module._load = (id, ...more) => (id === 'sherpa-onnx-node' ? made : load(id, ...more)); try { port.emit('message', { data: m }); } finally { Module._load = get; } };
  x.engine = { postMessage: (m) => { if (!x.dead && !(lib.loses && lib.loses(m))) x.post(m); }, on: (k, f) => { x.on[k] = f; }, kill: () => { x.dead = true; } }; x.alive = (sent) => { x.post({ op: 'alive', sent }); return x.said.filter((m) => m.kind === 'alive').pop(); }; return x;
}
const still = (n) => new Float32Array(n); const talk = (n) => new Float32Array(n).fill(1);

test('standby: the part that listens says how much it really listened to, how long it has been writing and how often that failed', async () => {
  const lib = {}; const x = listener(lib); x.post({ op: 'load', model: {}, platform: 'win32' }); x.post(still(1600)); await rest(20); assert.ok(x.said.some((m) => m.kind === 'ready'));
  assert.strictEqual(x.alive(1600).took, 0, 'sound that nobody asked for is not listened to'); x.post({ op: 'wake', args: [true] }); x.post(still(1600)); let a = x.alive(3200); assert.deepStrictEqual([a.took, a.sent, a.busy, a.failed], [1600, 3200, 0, 0]);
  lib.breaks = true; x.post(still(1600)); assert.strictEqual(x.alive(4800).took, 1600, 'a piece it broke over is not listened to'); assert.ok(x.said.some((m) => m.kind === 'error')); lib.breaks = false;
  lib.fails = true; for (let i = 0; i < 3; i++) { x.post(talk(8000)); await rest(5); x.post(still(16000)); await rest(5); } a = x.alive(0); assert.ok(a.failed >= 3, `${a.failed}`); lib.fails = false; x.post(talk(8000)); await rest(5); x.post(still(16000)); await rest(5); assert.strictEqual(x.alive(0).failed, 0);
  lib.hangs = true; x.post(talk(16000)); await rest(5); x.post(still(8000)); await rest(30); a = x.alive(0); assert.ok(a.busy >= 20 && a.long >= 900, JSON.stringify(a));
});

test('the part that knows "stop" by its sound is there before the first job, and not loaded while somebody says it', async () => {
  const x = listener({}); x.post({ op: 'load', model: {}, platform: 'win32' }); await rest(20); x.post({ op: 'spot', dir: '/not/there', name: 'Alex', tmp: '/not/there' }); const tried = () => x.said.filter((m) => m.kind === 'error' && /hears a stop/.test(m.text)).length; // the model is not there, so that it is tried can be seen
  assert.strictEqual(tried(), 0); x.alive(0); assert.strictEqual(tried(), 1, JSON.stringify(x.said)); x.alive(0); assert.strictEqual(tried(), 1, 'once');
});

test('voice: a hearing that goes in circles is no order: the sound is heard once more, and what stays a circle is nothing', async () => {
  const { circles, outOf } = require('../app/lib/one-script'); const round = 'etu, "a" "a" "a" "a" "a" "a" "a" "a" "a';
  for (const t of [round, 'the the the the the', 'I go there I go there I go there I go there I go there', 'আমি আমি আমি আমি আমি আমি']) assert.ok(circles(t), t);
  for (const t of ['', 'stop stop stop', 'no no no no', 'Write one, two, three and one, two, three again.', 'very very good', '1 1 1 1', 'a b a b a b a b']) assert.strictEqual(circles(t), '', t);
  assert.strictEqual(outOf([round, 'আমার বাগানে রোদ লাগে।']), 'আমার বাগানে রোদ লাগে।'); assert.strictEqual(outOf([round, 'the the the the the', 'open Notes']), 'open Notes'); assert.strictEqual(outOf(['no no no no no no', 'No, no, no, no, no, no.', '']), 'no no no no no no', 'said so, and heard twice alike'); for (const l of [[round, round], [round, ''], [round, 'the the the the the the']]) assert.strictEqual(outOf(l), '');
  const lib = {}; let heard = []; const said = async (reads) => { heard = []; lib.reads = (s) => { const how = `${s.soft ? 'again' : 'first'} ${s.language || 'any'}`; heard.push(how); return reads(how); }; const x = listener(lib); x.post({ op: 'load', model: {}, precise: true, lang: 'bn', platform: 'darwin' }); x.post(still(1600)); await rest(20); x.post({ op: 'begin', args: ['hold', 1] }); x.post(talk(16000)); await rest(5); x.post(still(4000)); x.post({ op: 'finish', args: [1] }); await rest(40); return x.said.filter((m) => m.kind === 'final').map((m) => m.text).pop(); };
  const good = 'আমার বাগানে রোদ লাগে।'; assert.strictEqual(await said(() => good), good); assert.ok(heard.length && heard.every((h) => h === 'first Bengali'), 'a good hearing is not heard once more');
  assert.strictEqual(await said((h) => (h === 'first Bengali' ? round : good)), good); assert.ok(heard.includes('again Bengali') && !heard.includes('again any'));
  assert.strictEqual(await said((h) => (h === 'again any' ? good : round)), good); assert.strictEqual(await said(() => round), '', 'nothing goes out as an order');
});

test('voice: a stop shouted over and over is a stop, however often each hearing counts it; and what else somebody repeats in a hurry is heard, too', async () => {
  const many = (w, n) => Array(n).fill(w).join(' ');
  /** What comes of one sentence of two seconds that the speech model writes down as `reads`, one after the other: [kind, text, how often it was read]. */
  const run = async (reads, { job = true } = {}) => {
    const lib = {}; let n = 0; lib.reads = () => reads[n++ % reads.length]; const x = listener(lib); x.post({ op: 'load', model: {}, precise: true, lang: 'en', platform: 'darwin' }); x.post(still(1600)); await rest(20); x.post({ op: 'wake', args: [true] }); x.post({ op: 'job', args: [job] }); if (!job) x.post({ op: 'begin', args: ['tap', 1] });
    x.post(talk(32000)); await rest(5); for (const k of [16000, 48000]) { x.post(still(k)); await rest(10); } const m = x.said.filter((e) => ['stop', 'final'].includes(e.kind)).pop(); return m ? [m.kind, m.text, n] : ['nothing', '', n];
  };
  for (const reads of [[many('Stop!', 5), many('Stop!', 6)], [many('stop', 6), many('stop', 5)], [many('Stop.', 20), many('Stop.', 31)], [many('stop it', 5), many('stop it', 7)], [many('Arrête !', 5), many('Arrête !', 6)], [many('रुको', 6), many('रुको', 5)], [many('থামো', 5), many('থামো', 7)], [many('停', 5), many('停', 6)], [many('wait, stop', 5), many('wait, stop', 6)]]) { const r = await run(reads); assert.ok(r[0] === 'stop' && isStop(r[1]), `${reads[0]}: ${JSON.stringify(r)}`); assert.strictEqual(r[2], 1, 'and it is not read a second time first'); }
  const named = await run([`Hey SwoopDive, ${many('stop', 6)}`, `Hey SwoopDive, ${many('stop', 5)}`]); assert.ok(named[0] !== 'nothing' && isStop(called(named[1]) || named[1]), `with the name before it: ${JSON.stringify(named)}`);
  for (const w of ['No', 'Yes', 'Next', 'Nein']) { const r = await run([many(w, 6), many(w, 5)], { job: false }); assert.ok(r[0] === 'final' && r[1].startsWith(w), `${w}: ${JSON.stringify(r)}`); }
  for (const reads of [[many('a', 9), many('a', 10)], [many('আমি', 60), many('আমি', 71), many('আমি', 83)], [`So we ${many('the', 6)}`, `So we ${many('the', 7)}`, ''], [many('the', 6), many('and', 6), '']]) assert.strictEqual((await run(reads, { job: false }))[1], '', `a circle of the machine stays nothing: ${reads[0].slice(0, 30)}`);
  for (const t of ['停停停', '停！停！停！', 'やめてやめて', '멈춰멈춰멈춰', many('stop', 20)]) assert.ok(isStop(t), t); for (const t of ['停车场', 'やめてほしいことがある', '停不下来', 'stop the music stop the music', `${many('stop', 12)} the music`]) assert.ok(!isStop(t), t);
});

test('voice: a Bengali sentence of numbers that was written in Hindi letters is known as Bengali, and Hindi stays Hindi', () => {
  const { meant, inLetters } = require('../app/lib/one-script');
  for (const t of ['पनेरो आर दुइ जोग करो', 'आर बारो मिनिट पोरे बोलो', 'सतेरो आर उनिश']) { assert.strictEqual(meant(t, 'bn'), 'bn', t); assert.match(inLetters(t, 'bn'), /^[\u0980-\u09ff ]+$/, t); }
  for (const t of ['पंद्रह और दो जोड़ो', 'बारह मिनट बाद बोलो', 'सत्रह और उन्नीस को जोड़ दो']) for (const home of ['', 'hi']) assert.strictEqual(meant(t, home), '', t);
});

test('voice: the name of the language that the model puts before a sentence is not a part of it', async () => {
  const { labelled } = require('../app/lib/one-script');
  for (const [t, name, text] of [['language German. Schreib bitte eine Nachricht.', 'German', 'Schreib bitte eine Nachricht.'], ['language Bengali আজ বৃষ্টি হতে পারে।', 'Bengali', 'আজ বৃষ্টি হতে পারে।'], ['language Bengali। আজ বৃষ্টি', 'Bengali', 'আজ বৃষ্টি'], ['language Marathi', 'Marathi', ''], ['language None', 'None', '']]) assert.deepStrictEqual(labelled(t), { name, text }, t);
  for (const t of ['language', ' language ']) assert.deepStrictEqual(labelled(t), { name: 'None', text: '' }, 'it broke off after the word, and that became an order of its own');
  for (const t of ['', 'Language.', 'Language', 'Language German.', 'Language is a tool.', 'language models are new', 'My language German is weak', 'open Notes', 'language Germany\'s people speak']) assert.strictEqual(labelled(t), null, t);
  const lib = {}; let heard = []; const said = async (reads, more) => { heard = []; lib.reads = (s) => { heard.push(s.language || 'any'); return reads(s.language || 'any'); }; const x = listener(lib); x.post({ op: 'load', model: {}, precise: true, lang: '', platform: 'win32', ...more }); x.post(still(1600)); await rest(20); x.post({ op: 'begin', args: ['hold', 1] }); x.post(talk(16000)); await rest(5); x.post(still(4000)); x.post({ op: 'finish', args: [1] }); await rest(40); return x.said.filter((m) => m.kind === 'final').map((m) => m.text).pop(); };
  assert.strictEqual(await said(() => 'language German. Schreib bitte eine Nachricht.'), 'Schreib bitte eine Nachricht.'); assert.ok(heard.every((h) => h === 'any'), 'nothing is heard twice for it');
  assert.strictEqual(await said((l) => (l === 'any' ? 'language Marathi' : l === 'Bengali' ? 'আজ বৃষ্টি হতে পারে।' : ''), { home: 'bn' }), 'আজ বৃষ্টি হতে পারে।', 'only the name: heard once more, in the language this person speaks');
  assert.strictEqual(await said((l) => (l === 'German' ? 'Schreib eine Nachricht.' : 'language German')), 'Schreib eine Nachricht.'); assert.strictEqual(await said(() => 'language None'), '', 'nobody spoke');
});

test('standby: an engine that was never told to wait for the name is found out by itself, and the next one hears it', async () => {
  // The first engine loses the word that it is to wait for the name: it is there, it is ready, it answers, and nobody is heard.
  const notes = []; const all = []; const x = desk({ settings: { voiceWake: true, voiceStay: true }, waits: [20, 40, 40], watchMs: 10, note: (text, why) => notes.push(why), spawn: () => { const l = listener({ text: 'Hey SwoopDive, open Notes', loses: all.length ? null : (m) => m.op === 'wake' }); all.push(l); return l.engine; } });
  x.voice.apply(); await rest(20); assert.ok(x.voice.ready()); const say = async (n, s) => { for (let i = 0; i < n; i++) { x.t += 100; x.voice.hear(s(1600)); await rest(1); } };
  await say(6, talk); await say(12, still); assert.deepStrictEqual([x.kinds('voice_did').length, all.length], [0, 1], 'deaf, and nothing said so'); await say(90, still); await rest(30); assert.strictEqual(all.length, 2); assert.match(notes.join(), /none of it was listened to/); assert.ok(x.voice.ready() && listens(x));
  await say(6, talk); await say(15, still); await rest(20); assert.deepStrictEqual(x.said, ['open Notes']); assert.strictEqual(x.kinds('voice').filter((e) => e.error).length, 0); x.voice.close();
});

test('standby: a microphone that is unplugged, taken away or falls silent in the sleep of the computer is opened again', async () => {
  const x = standby(); const errors = () => x.kinds('voice').filter((e) => e.error).map((e) => e.error);
  x.voice.micFailed('The microphone was unplugged.'); assert.ok(!x.voice.handsFree()); assert.deepStrictEqual(errors(), []); await rest(50); assert.ok(listens(x)); assert.deepStrictEqual(x.mic, [true, false, true]);
  for (let i = 0; i < 4; i++) { x.voice.micFailed('This computer has no microphone.'); await rest(60); } assert.deepStrictEqual(errors(), ['This computer has no microphone.'], 'told once'); assert.ok(listens(x));
  x.voice.micFailed('no'); x.voice.reopen(); assert.ok(listens(x), 'a new device, or the computer woke up: at once');
  const n = x.mic.length; x.voice.hear(new Float32Array(512)); await rest(40); assert.strictEqual(x.mic.length, n, 'while sound comes nothing is touched'); x.t += 8 * 3600000; await rest(40); assert.deepStrictEqual(x.mic.slice(n), [false, true], 'no sound at all, not even the quiet of a room: opened anew'); x.voice.close();
  const y = desk(); y.voice.begin(); y.voice.micFailed('no microphone'); await rest(60); assert.deepStrictEqual(y.mic, [true, false], 'without standby it is not tried again'); y.voice.close();
});

test('standby: when the user has the mouse for a while, a job that was spoken asks for it aloud, once', async () => {
  const x = standby(); x.hears({ kind: 'wake', id: 'w1' }); x.hears({ kind: 'final', id: 'w1', text: 'make a project' }); x.busy = true; await rest(); x.voice.aloud({ kind: 'started', task: 'make a project' }); const before = x.kinds('speak').length;
  x.voice.aloud({ kind: 'paused', reason: 'you are using the mouse' }); assert.strictEqual(x.kinds('speak').length, before, 'a short grip needs no words'); for (let i = 0; i < 5; i++) x.voice.aloud({ kind: 'paused', still: true, reason: 'you are using the mouse' });
  assert.deepStrictEqual(x.kinds('speak').slice(before).map((e) => /let go of the mouse/i.test(e.text)), [true]); x.voice.close();
  const y = desk({ busy: true }); y.voice.aloud({ kind: 'started', task: 'typed' }); y.voice.aloud({ kind: 'paused', still: true }); assert.strictEqual(y.kinds('speak').length, 0, 'a typed job stays silent'); y.voice.close();
});

test('standby: a job said in one long breath is heard from its name on, however long it gets', async () => {
  const long = 'Schedule a meeting of thirty minutes called Kick-off with Mia Brandt and Erik Lindqvist on Tuesday the twelfth of January twenty twenty-seven at the first time from nine on when both of them are free and tell me when it is please thank you'.split(' ');
  const a = room(); a.ears.wake(true); await a.play(20000, 'Hey', 'SwoopDive.', ...long, 2500);
  assert.ok(long.length * 300 > 12500, 'longer than what is kept of talk that is not for us'); assert.strictEqual(a.of('wake').length, 1); assert.strictEqual(a.of('final').length, 1); assert.strictEqual(a.of('final')[0].text, long.join(' ')); assert.strictEqual(a.of('passed').length, 0);
  assert.ok(a.of('final')[0].t > a.of('wake')[0].t + 8000, 'its bar is there while the user still speaks');
  const b = room(); b.ears.wake(true); await b.play(500, ...Array.from({ length: 60 }, (_, i) => `word${i}`), 1500); assert.deepStrictEqual([b.of('wake').length, b.of('final').length, b.of('partial').length], [0, 0, 0], 'long talk that is not for it stays unheard'); assert.ok(b.calls <= 8, `${b.calls} looks`);
  const c = room(); c.ears.wake(true); await c.play(500, ...Array.from({ length: 50 }, (_, i) => `word${i}`), 'hey', 'SwoopDive,', ...long, 2500); assert.strictEqual((c.of('final')[0] || {}).text, long.join(' '), 'also when it is called in the middle of a talk');
  const d = room({ slow: 700 }); d.ears.wake(true); await d.play(500, 'Hey', 'SwoopDive.', ...long, 4000); assert.strictEqual((d.of('final')[0] || {}).text, long.join(' '), 'and on a slow computer');
});

test('voice: the user gives it a name of their own, and it is heard in the ways the models write it', () => {
  const W = require('../app/lib/words'); const { called, isBye } = W; W.nameIs('Minu');
  try {
    // What the quick model wrote for "Hey Minu, open Calculator" in the computer's voices, and what a person may go on with.
    for (const [t, rest] of [['Hey Minu, open calculator.', 'open calculator.'], ['Hey menu, open calculator', 'open calculator'], ['He menu, open calculator', 'open calculator'], ['Heymenu, open calculator', 'open calculator'], ['Heimenu, open calculator', 'open calculator'], ['A minu open calculator', 'open calculator'], ['Hey, Mino', ''], ['Hey Minu', ''], ['Hej menu', ''], ['Hey me new, what is this?', 'what is this?'], ['Ok Minu, close it', 'close it'], ['Hey Minu, öffne den Browser.', 'öffne den Browser.'], ['Hey menu, öffne den Browser.', 'öffne den Browser.'], ['Minu, open the browser', 'open the browser'], ['So I said: hey Minu, open Notes', 'open Notes'], ['Hey SwoopDive, open Notes', 'open Notes']]) assert.strictEqual(called(t), rest, t);
    for (const t of ['Hey, many people came', 'Hey man', 'Hey man, open the door', 'The menu, please', 'The menu opens at nine', 'Can I see the menu', 'He knew that', 'Hey, menus are printed on Monday', 'Hey, wait a minute', 'Minu is a nice name', 'I like Minu', 'Hey you, open the door', 'He mentioned it', 'Hey, my new phone is here', 'Manu opened the window', 'Hey Mia, open the window', 'Hey Emma, stop it', 'Hello Nina']) assert.strictEqual(called(t), null, t);
    assert.ok(isBye('Thanks, Minu.') && isBye('no thank you, Minnow')); assert.ok(!isBye('open Minu'));
    // Learned while the user read a sentence aloud; what people say after "hey" anyway is never learned.
    assert.strictEqual(called('Hey many, das Licht an'), null); assert.strictEqual(W.spelling('Hey many, open the browser and show me the news.', 'open'), 'many'); assert.strictEqual(W.spelling('Hey you, open the browser.', 'open'), ''); assert.strictEqual(W.spelling('Hey elephant, open the browser.', 'open'), ''); W.nameIs('Minu', ['many']); assert.strictEqual(called('Hey many, das Licht an'), 'das Licht an');
    W.nameIs('Big Boss'); assert.strictEqual(called('Hey big boss, open Notes'), 'open Notes'); assert.strictEqual(called('Hey Bigboss, open Notes'), 'open Notes'); assert.strictEqual(called('Hey boss, open Notes'), null); W.nameIs('মিনু'); assert.strictEqual(called('হে মিনু, open Notes'), 'open Notes');
  } finally { W.nameIs('SwoopDive'); }
  assert.strictEqual(called('Hey Minu, open it'), null); assert.strictEqual(called('Hey SwoopDive, open it'), 'open it');
  const { nameOf } = require('../app/lib/store'); assert.deepStrictEqual(['Hey Minu', '  minu ', 'Hey SwoopDive', '', '!', 'x', '<b>Max</b>', 'Heyden'].map(nameOf), ['Minu', 'minu', 'SwoopDive', 'SwoopDive', 'SwoopDive', 'SwoopDive', 'b Max b', 'Heyden']);
});

/** Ears whose voices are made up: the loudness of a sample says who speaks. */
function voices(owner) {
  const out = []; let words = 'Hey SwoopDive, open Notes'; const who = (s) => { const a = s.reduce((n, x) => n + Math.abs(x), 0) / s.length; return a > 0.35 ? [1, 0] : [0, 1]; };
  const ears = createEars({ platform: 'darwin', emit: (e) => out.push(e), write: async () => words, who, vad: { accept: (s) => Math.abs(s[0]) > 0.01, reset() {} } }); if (owner) ears.owner(owner);
  const say = async (level, ms, text) => { if (text !== undefined) words = text; for (let i = 0; i < ms / 32; i++) { ears.hear(new Float32Array(512).fill(level)); await rest(); } }; return { ears, out, say, kinds: () => out.map((e) => e.kind) };
}
const ME = 0.5; const OTHER = 0.2;
test('voice: answers only to the voice it was taught, when the user wants that; a stop word counts from anybody', async () => {
  const x = voices([1, 0]); x.ears.wake(true); await x.say(OTHER, 1500); await x.say(0, 900); assert.deepStrictEqual(x.kinds(), ['stranger'], 'called, but by somebody else');
  await x.say(ME, 1500); await x.say(0, 1200); assert.ok(x.kinds().includes('wake')); assert.strictEqual(x.out.find((e) => e.kind === 'final').text, 'open Notes'); x.out.length = 0;
  await x.say(OTHER, 700, 'Stop.'); await x.say(0, 900); assert.deepStrictEqual(x.kinds(), ['stop']); x.out.length = 0;
  // After a job it listens on without a name: to the same voice.
  x.ears.begin('tap', 7, 20000, true); await x.say(OTHER, 1500, 'close the window'); await x.say(0, 1500); assert.ok(!x.kinds().includes('final') && !x.kinds().includes('partial'), 'not even shown'); await x.say(ME, 1500, 'open the window'); await x.say(0, 1500); assert.strictEqual(x.out.find((e) => e.kind === 'final').text, 'open the window'); x.out.length = 0;
  // Whoever presses the button is the one who may.
  x.ears.begin('tap', 8); await x.say(OTHER, 1500, 'open Notes'); await x.say(0, 1500); assert.strictEqual(x.out.find((e) => e.kind === 'final').text, 'open Notes');
  const y = voices(null); y.ears.wake(true); await y.say(OTHER, 1500); await y.say(0, 1200); assert.ok(y.kinds().includes('wake'), 'without a voice of its own it answers everybody');
});

test('voice: a sentence that is read out comes back as it was said, with its voice', async () => {
  const x = voices(null); x.ears.teach(3); await x.say(0, 500); await x.say(ME, 2000, 'Hey Minnow, open the browser.'); await x.say(0, 600); assert.ok(!x.kinds().includes('final'), 'a pause in a sentence that is read is no end'); await x.say(0, 800); const f = x.out.find((e) => e.kind === 'final');
  assert.strictEqual(f.text, 'Hey Minnow, open the browser.'); assert.deepStrictEqual(f.voice, [1, 0]); assert.ok(f.long > 1800 && f.long < 2300, String(f.long)); assert.ok(!('voice' in (await (async () => { const y = voices(null); y.ears.begin('tap', 1); await y.say(ME, 1500, 'open Notes'); await y.say(0, 1500); return y.out.find((e) => e.kind === 'final'); })())), 'otherwise the voice goes nowhere');
});

test('voice: four sentences teach it the voice and the name; it stays on this computer, encrypted, until the user takes it back', async () => {
  const x = desk({ settings: { callName: 'Minu', voiceWake: true } }); assert.strictEqual((await desk({ settings: { voice: false } }).voice.teach()).ok, false); x.voice.apply(); const ids = () => x.posts.filter((p) => p.op === 'teach').pop().args[0]; const voice = (...n) => { const v = new Array(192).fill(0); n.forEach((q, i) => { v[i] = q; }); return v; };
  assert.deepStrictEqual(x.posts.filter((p) => p.op === 'name').pop().args, ['Minu', []]); assert.ok((await x.voice.teach()).ok); assert.ok(x.got, 'the part that tells voices apart is fetched when it is wanted'); const asks = () => x.kinds('voice_teach'); assert.deepStrictEqual([asks()[0].at, asks()[0].of], [1, 4]); assert.match(asks()[0].text, /^Hey Minu, open the browser/);
  const say = (text, v, long = 2500) => x.hears({ kind: 'final', id: ids(), text, voice: v, long }); say('', null); assert.match(asks().pop().why, /did not hear/); say('Hey Menu, open the browser and show me the news.', voice(1), 700); assert.match(asks().pop().why, /short/); say('Hey Menu, open the browser and show me the news.', voice(1)); assert.strictEqual(asks().pop().at, 2);
  say('Hey Minnow, what is on my screen right now?', voice(0, 1)); assert.match(asks().pop().why, /different/); say('Hey Minnow, what is on my screen right now?', voice(0.9, 0.436)); say('Hey, many write a short mail', voice(1)); assert.deepStrictEqual(x.said, [], 'none of it is a job'); say('Hey Minu, close this window', voice(1));
  assert.deepStrictEqual(asks().pop(), { kind: 'voice_teach', ended: true, ok: true }); assert.deepStrictEqual([x.store.settings().voiceOnly, x.store.settings().nameSpelled], [true, ['menu', 'minnow', 'many', 'minu']]); assert.strictEqual(x.posts.filter((p) => p.op === 'owner').pop().args[0].length, 192); assert.strictEqual(x.voice.info().knowsMe, true); assert.strictEqual(x.voice.status().listening, false);
  x.hears({ kind: 'stranger' }); assert.strictEqual(x.kinds('voice').pop().stranger, true); x.store.set({ callName: 'Nova' }); assert.deepStrictEqual(x.store.settings().nameSpelled, [], 'another name is written in other ways'); x.voice.forgetVoice(); assert.deepStrictEqual([x.store.voice(), x.store.settings().voiceOnly, x.posts.filter((p) => p.op === 'owner').pop().args[0]], [null, false, null]); assert.ok(x.dropped);
  await x.voice.teach(); x.voice.stopTeach(); assert.deepStrictEqual(asks().pop(), { kind: 'voice_teach', ended: true, error: '' }); assert.strictEqual(x.voice.status().listening, false); for (let i = 0; i < 3; i++) { if (!i) await x.voice.teach(); say('', null); } assert.match(asks().pop().error, /heard nothing/); x.voice.close(); require('../app/lib/words').nameIs('SwoopDive');
  const dir = temp(); const cipher = { encrypt: (t) => Buffer.from(t).toString('hex'), decrypt: (t) => Buffer.from(t, 'hex').toString() }; const s = createStore({ dir, cipher }); s.setVoice(voice(1)); assert.ok(!fs.readFileSync(path.join(dir, 'voice.bin'), 'utf8').includes('[')); assert.strictEqual(createStore({ dir, cipher }).voice().length, 192); s.setVoice(null); assert.ok(!fs.existsSync(path.join(dir, 'voice.bin'))); assert.strictEqual(createStore({ dir, cipher }).voice(), null);
  const m = createModels({ dir: temp(), waits: [1], fetch: async (u) => { assert.match(u, /^https:\/\/github\.com\/k2-fsa\/sherpa-onnx\/releases\/download\/speaker/); return new Response(Buffer.from('not it')); } }); assert.strictEqual(m.hasWho(), false); await assert.rejects(m.getWho(), /broke off|expected/); assert.strictEqual(m.hasWho(), false);
});

test('voice: every speech model that can be downloaded can also be chosen, and stays chosen', () => {
  const { createStore } = require('../app/lib/store'); const { MODELS } = require('../app/lib/models'); const dir = require('fs').mkdtempSync(require('path').join(require('os').homedir(), 'models-')); const plain = { encrypt: (s) => s, decrypt: (s) => s };
  for (const id of Object.keys(MODELS)) { createStore({ dir, cipher: plain }).set({ voiceModel: id }); assert.strictEqual(createStore({ dir, cipher: plain }).settings().voiceModel, id); }
});

test('voice: in a lesson the teacher is heard, and the answer needs no name, although the job goes on; whoever paints instead of talking is not kept waiting', async () => {
  const x = desk({ settings: { voiceStay: true } }); x.voice.begin({ from: 'bar' }); x.hears({ kind: 'final', id: 1, text: 'teach me to paint' }); x.busy = true; await rest(); x.voice.aloud({ kind: 'started', task: 'teach me to paint' });
  x.voice.aloud({ kind: 'your_turn', lesson: true, what: 'What do you like to look at?' }); assert.strictEqual(x.kinds('speak').pop().text, 'What do you like to look at?'); assert.strictEqual(x.voice.status().listening, false, 'not while it still talks'); x.voice.spoken(''); await rest(450); assert.strictEqual(x.voice.status().listening, true);
  const id = () => x.posts.filter((p) => p.op === 'begin').pop().args[1]; x.hears({ kind: 'final', id: id(), text: 'the sea' }); await rest(); assert.deepStrictEqual(x.said, ['teach me to paint', 'the sea']); x.voice.aloud({ kind: 'resumed', lesson: true });
  x.voice.aloud({ kind: 'your_turn', lesson: true, what: 'Draw a line.' }); x.voice.spoken(''); await rest(450); assert.strictEqual(x.voice.status().listening, true); x.voice.aloud({ kind: 'resumed', lesson: true }); assert.strictEqual(x.voice.status().listening, false, 'they did it without a word'); const n = x.kinds('speak').length; x.voice.aloud({ kind: 'your_turn', lesson: true, what: 'Draw a line.', again: true }); assert.strictEqual(x.kinds('speak').length, n, 'it does not say it twice'); x.voice.close();
  const y = desk({ settings: { voiceStay: true, talks: 'off' } }); y.voice.aloud({ kind: 'started', task: 'typed' }); y.voice.aloud({ kind: 'your_turn', lesson: true, what: 'Draw a line.' }); await rest(450); assert.deepStrictEqual([y.kinds('speak').length, y.voice.status().listening], [0, false], 'a typed lesson opens no microphone'); y.voice.close();
});

test('voice: beside a screen reader only answers, questions and warnings are said, the reader falls silent first, and a long text is read to its end', async () => {
  const done = []; const reader = { on: () => 'VoiceOver', look: async () => 'VoiceOver' }; const x = desk({ settings: { talks: 'always' }, reader }); x.voice.close();
  const service = { busy: () => false, stop: async () => ({ ok: true }), say: async () => ({ ok: true }), hush: () => { done.push('hush'); } }; const models = { has: () => false, config: () => ({}), home: () => '', list: () => [], busy: () => null, stop() {}, hasWho: () => false };
  const v = createVoice({ store: x.store, service, models, spawn: () => ({ postMessage() {}, on() {}, kill() {} }), emit: (e) => { if (e.kind === 'speak') done.push(e.text); }, mic: () => {}, reader });
  v.aloud({ kind: 'started', task: 'What is on my screen?' }); v.aloud({ kind: 'say', text: 'I opened Notes.' }); assert.deepStrictEqual(done, [], 'the reader tells such things itself'); v.aloud({ kind: 'confirm', reason: 'Pay 12 euros?' }); assert.deepStrictEqual(done, ['hush', 'Pay 12 euros?']);
  const long = Array.from({ length: 160 }, (_, i) => `This is sentence number ${i}.`).join(' '); v.aloud({ kind: 'ended', status: 'done', message: long }); assert.strictEqual(done.pop(), long); v.close();
});

test('screen readers: VoiceOver, Narrator and the others are known by the program that runs, looked up again only after a while', async () => {
  const { createReader } = require('../app/lib/reader'); let t = 0; const asked = []; const r = (platform, out) => createReader({ platform, now: () => t, exec: (cmd, args, o, f) => { asked.push(cmd); f(out.v ? null : new Error('none'), out.v); } });
  const mac = { v: '' }; const m = r('darwin', mac); assert.strictEqual(m.on(), ''); assert.strictEqual(await m.look(), ''); mac.v = '812\n'; assert.strictEqual(await m.look(), '', 'asked a moment ago'); t = 30000; assert.strictEqual(await m.look(), 'VoiceOver'); assert.strictEqual(m.on(), 'VoiceOver'); assert.strictEqual(asked.length, 2);
  for (const [exe, name] of [['Narrator.exe', 'Narrator'], ['nvda.exe', 'NVDA'], ['jfw.exe', 'JAWS'], ['notepad.exe', '']]) assert.strictEqual(await r('win32', { v: `"System","4","Services"\r\n"${exe}","812","Console","1","20 K"\r\n` }).look(), name);
  assert.strictEqual(await r('linux', { v: 'x' }).look(), '');
});

test('voice: a name heard almost right finds its button; what sends, deletes or could be two of them does not, and a typed order is taken as it stands', async () => {
  const at = (there) => (n, a) => { if (n !== 'swoopdive_steps') return null; const name = a.steps[0].name; return there.includes(name) ? null : { isError: true, content: [{ type: 'text', text: `Step 1 of 1 (click): Not done: no control named "${name}" can be clicked in the front window; there is: ${there.map((x) => `"${x}"`).join(', ')}. Picture 1, 10×10 pixels.` }] }; };
  const told = async (text, there, how = { spoken: true }) => { const x = jobs({ answer: at(there) }); await x.service.say(text, how); await x.idle(); return [x.store.jobs().past[0].status, ...x.calls.filter((c) => c[0] === 'steps').map((c) => c[1].steps[0].name)]; };
  assert.deepStrictEqual(await told('click count op', ['Count up', 'Keep it']), ['done', 'count op', 'Count up']);
  for (const [said, there] of [['turn off', 'Turn on'], ['turn of', 'Turn on'], ['switch of', 'Switch on'], ['turn of wifi', 'Turn on Wi-Fi'], ['turn off', 'Turn up'], ['volume off', 'Volume up'], ['zoom in', 'Zoom on'], ['log in', 'Log on'], ['lock the door', 'Unlock the door'], ['unlock the door', 'Lock the door'],
    ['mute microphone', 'Unmute microphone'], ['unmute microphone', 'Mute microphone'], ['follow channel', 'Unfollow channel'], ['page 12', 'Page 13'], ['chapter ten', 'Chapter two'], ['chat with anna', 'Chat with Anne'], ['chat with anna', 'Chat with Hanna'], ['call anna', 'Call Anne'], ['anna miller', 'Anne Miller'], ['bald', 'Bold']]) { const { alike } = require('../src/alike'); assert.ok(!alike(said, there), `${said} is never taken for ${there}`); }
  { const { meantOf } = require('../src/alike'); for (const [said, there] of [['sign oat', 'Sign out'], ['accept fall', 'Accept call'], ['hang us', 'Hang up'], ['go five', 'Go live'], ['ban uses', 'Ban user'], ['cancel older', 'Cancel order'], ['replace fine', 'Replace file'], ['tell now', 'Sell now'], ['close tag', 'Close tab']]) assert.strictEqual(meantOf(said, [there]), '', there); assert.strictEqual(meantOf('count op', ['Count up', 'Keep it']), 'Count up'); }
  assert.deepStrictEqual(await told('click volume off', ['Volume up']), ['failed', 'volume off']); assert.deepStrictEqual(await told('click keeb it', ['Count up', 'Keep it']), ['done', 'keeb it', 'Keep it']);
  assert.deepStrictEqual(await told('click sent', ['Send']), ['failed', 'sent'], 'sending has to be heard exactly'); assert.deepStrictEqual(await told('click delate', ['Delete']), ['failed', 'delate']); assert.deepStrictEqual(await told('click guest lint', ['Guest list', 'Guest line']), ['failed', 'guest lint'], 'it could be either');
  assert.deepStrictEqual(await told('click count op', ['Count up'], {}), ['failed', 'count op'], 'typed: as it stands');
});

test('voice: the sentence of a moment ago can be read once more in other shapes, without anything being said again', async () => {
  let k = 0; const more = ['click count off', 'Hey SwoopDive, click count up', 'click count op', 'click count up']; const a = room({ wrong: (t) => (k < 0 ? more[-(k--) - 1] : t) });
  a.ears.begin('tap', 1); await a.play(500, 'click', 'count', 'op', 2000); assert.strictEqual(a.of('final')[0].text, 'click count op'); const n = a.calls; k = -1;
  await a.ears.readings(1); assert.deepStrictEqual(a.of('readings'), [{ ...a.of('readings')[0], kind: 'readings', id: 1, texts: ['click count off', 'click count up', 'click count op'] }]); assert.strictEqual(a.calls - n, 4);
  await a.ears.readings(1); assert.deepStrictEqual(a.of('readings')[1].texts, [], 'asked for once, then the sound is gone');
  const b = room(); b.ears.begin('tap', 1); await b.play(500, 'click', 'save', 2000); await b.ears.readings(9); assert.deepStrictEqual(b.of('readings')[0].texts, [], 'another sentence');
  const c = room(); c.ears.wake(true); c.ears.begin('tap', 1); await c.play(500, 'click', 'save', 2000, 13000); await c.ears.readings(1); assert.deepStrictEqual(c.of('readings')[0].texts, [], 'after a moment the sound is gone by itself');
  const d = room(); d.ears.begin('tap', 1); await d.play(8000); await d.ears.readings(1); assert.deepStrictEqual(d.of('readings')[0].texts, []);
});

test('voice: the job that was spoken can ask how else its sentence reads; an engine that does not answer keeps nobody waiting for ever', async () => {
  const x = desk({ idleMs: 60000 }); let ask = null; /* the engine of the other tests goes to sleep after 30 ms: a slow machine takes longer than that to come here */ x.service.say = async (t, how) => { x.said.push(t); ask = how.readings; return { ok: true, did: 'run' }; };
  x.voice.begin(); x.hears({ kind: 'ready' }); x.hears({ kind: 'final', id: 1, text: 'click count op' }); await rest(); assert.deepStrictEqual(x.said, ['click count op']); const got = ask(); assert.deepStrictEqual(x.posts.filter((p) => p.op === 'readings').map((p) => p.args), [[1]]);
  x.hears({ kind: 'readings', id: 7, texts: ['no'] }); x.hears({ kind: 'readings', id: 1, texts: ['click count up'] }); assert.deepStrictEqual(await got, ['click count up']); x.voice.close();
});

test('voice: no button has the name that was read: another reading decides, then a single letter; never what sends or deletes, never the opposite, never for a typed order', async () => {
  const at = (there) => (n, a) => { if (n !== 'swoopdive_steps') return null; const name = a.steps[0].name; return there.some((x) => x.toLowerCase() === name.toLowerCase()) ? null : { isError: true, content: [{ type: 'text', text: `Step 1 of 1 (click): Not done: no control named "${name}" can be clicked in the front window. Picture 1, 10×10 pixels.` }] }; };
  const told = async (text, there, texts, how = { spoken: true }) => { let asked = 0; const x = jobs({ answer: at(there) }); await x.service.say(text, { ...how, readings: async () => { asked++; return texts; } }); await x.idle(); return [x.store.jobs().past[0].status, asked, ...x.calls.filter((c) => c[0] === 'steps').map((c) => c[1].steps[0].name)]; };
  assert.deepStrictEqual(await told('click count off', ['Count up'], ['click count off', 'click count op', 'Click count up.']), ['done', 1, 'count off', 'count op', 'count up']);
  assert.deepStrictEqual(await told('click count up', ['Count up'], ['click count off']), ['done', 0, 'count up'], 'understood at once: nobody asks');
  assert.deepStrictEqual(await told('click sent', ['Send'], ['click send']), ['failed', 1, 'sent']); assert.deepStrictEqual(await told('click delay it', ['Delete it'], ['click delete it']), ['failed', 1, 'delay it']);
  assert.deepStrictEqual(await told('click turn off', ['Turn on'], ['click turn on']), ['failed', 1, 'turn off']); assert.deepStrictEqual(await told('click lock the door', ['Unlock the door'], ['click unlock the door']), ['failed', 1, 'lock the door']); assert.deepStrictEqual(await told('click page 12', ['Page 13'], ['click page 13']), ['failed', 1, 'page 12']);
  assert.deepStrictEqual(await told('click shot', ['Shop'], ['open Calculator', 'write a letter to Anna', 'click shop']), ['done', 1, 'shot', 'shop'], 'only another name for the same click counts');
  assert.deepStrictEqual(await told('click count off', ['Count up'], ['click count up'], {}), ['failed', 0, 'count off'], 'typed: as it stands');
  const no = jobs({ answer: (n) => (n === 'swoopdive_steps' ? { isError: true, content: [{ type: 'text', text: 'Step 1 of 1 (click): Not done: the user said no.' }] } : null) }); let asked = 0; await no.service.say('click count op', { spoken: true, readings: async () => { asked++; return ['click count up']; } }); await no.idle(); assert.strictEqual(asked, 0, 'a no stays a no');
});

test('voice: who is already speaking when the turn opens is heard from the first word on, not from the middle', async () => {
  const a = room(); a.ears.wake(true); await a.play(500, 'no', 'take', 'the'); a.ears.begin('tap', 9, 8000); await a.play('blue', 'one', 2600); const f = a.of('final')[0]; assert.ok(f, 'an end'); assert.deepStrictEqual([f.id, f.text], [9, 'no take the blue one']); assert.strictEqual(a.of('final').length, 1);
  const b = room(); b.ears.wake(true); await b.play(500, 'that', 'was', 'long', 'ago', 6000); b.ears.begin('tap', 4, 8000, true); await b.play('yes', 1500); assert.strictEqual(b.of('final')[0].text, 'yes', 'what was over before is no part of it');
});

test('voice: a short “stop” that is written as another word stops a job when it is said alone; with the name before it, or in a sentence, the word counts as it is', async () => {
  for (const w of ['Start', 'Still.', 'STARP', 'Scort']) { const a = room(); a.ears.wake(true); await a.play(400, w, 1500); assert.deepStrictEqual(a.events.map((e) => [e.kind, e.text]), [['stop', w]], w); }
  const b = room(); b.ears.wake(true); await b.play(400, 'Start', 'the', 'engine', 1500); assert.deepStrictEqual(b.events.map((e) => e.kind), ['passed']); const c = room(); c.ears.wake(true); await c.play(300, 'Hey', 'SwoopDive,', 'start', 2600); assert.strictEqual(c.of('stop').length, 0); assert.strictEqual(c.of('final')[0].text, 'start');
  const { nearlyStop, aloneStop } = require('../app/lib/words'); assert.ok(!nearlyStop('start') && aloneStop('start') && aloneStop('Stop.') && !aloneStop('start again') && !aloneStop('starting'));
});

test('voice: how a sentence begins tells whether it turns the job round, in many languages', () => {
  const { turnsRound } = require('../app/lib/words'); for (const s of ['no, green', 'No', 'wait, don’t send it', 'Actually, make it Sam', "don't send it, just a draft", 'stop the music', 'nein, doch grün', 'attends, pas celui-là', 'না, পাঠিও না', 'नहीं, हरा', '不要发送', 'nie, zielony']) assert.ok(turnsRound(s), s);
  for (const s of ['', 'make it blue', 'also add Sam', 'nobody knows', 'notes, please', 'order two more', 'now the next one', 'এটা পাঠাও', 'নাম লেখো']) assert.ok(!turnsRound(s), s);
});

test('voice: while a sentence that turns the job round is still being said, the hands wait; they go on when it was heard, or when nothing more comes', async () => {
  const x = desk({ busy: true }); const calls = []; x.service.call = async (op, p) => { calls.push([op, p.on]); return { ok: true }; }; x.voice.begin();
  x.hears({ kind: 'partial', id: 1, text: 'make' }); assert.deepStrictEqual(calls, []); x.hears({ kind: 'final', id: 1, text: 'make it blue' }); await rest(); assert.deepStrictEqual(calls, []);
  x.voice.begin(); const { id } = { id: x.posts.filter((p) => p.op === 'begin').pop().args[1] }; x.hears({ kind: 'partial', id, text: 'no' }); x.hears({ kind: 'partial', id, text: 'no make it' }); assert.deepStrictEqual(calls, [['mind', true]]); x.hears({ kind: 'final', id, text: 'No, make it green.' }); await rest(); assert.deepStrictEqual([calls, x.said.pop()], [[['mind', true], ['mind', false]], 'No, make it green.']);
  x.voice.begin(); const n = x.posts.filter((p) => p.op === 'begin').pop().args[1]; x.hears({ kind: 'partial', id: n, text: 'wait' }); x.hears({ kind: 'final', id: n, text: '' }); await rest(); assert.deepStrictEqual(calls.slice(2), [['mind', true], ['mind', false]]); x.voice.close();
});

test('voice: "this one" reaches the AI with the thing their own mouse was on, for a new job and for a running one; typed words and other sentences carry nothing', async () => {
  let title = 'Red'; const person = { cursor: async () => ({ x: 640, y: 80 }), under: async () => ({ node: { role: 'AXButton', title }, app: { name: 'Shop' } }), screens: async () => [{ x: 0, y: 0, w: 1280, h: 800, main: true }] }; const x = jobs({ claude: true, person }); await x.service.say('open Notes', { spoken: true }); await x.idle();
  x.service.call('points', { on: true }); await rest(420); const job = x.service.say('make this one a bit bigger and tell me', { spoken: true }); for (let i = 0; i < 200 && !(x.drivers[0] && x.drivers[0].tasks.length); i++) await rest(5); const d = x.drivers[0];
  assert.match(d.contexts[0], /the button “Red” in Shop \(50 % from the left and 10 % from the top of the screen\)/); assert.doesNotMatch(d.tasks[0], /Red/); title = 'Green'; x.service.call('points', { on: true }); await rest(420); await x.service.say('now this one too', { spoken: true }); assert.match(d.steers.pop(), /^now this one too\n\n\(Where their own mouse rested .*the button “Green”/);
  x.service.call('points', { on: true }); await rest(420); await x.service.say('and make it blue', { spoken: true }); assert.strictEqual(d.steers.pop(), 'and make it blue'); await x.service.say('this one as well'); assert.strictEqual(d.steers.pop(), 'this one as well'); d.finish({ status: 'done', message: 'ok' }); await job; await x.idle();
});

test('service: stop revokes queued quick commands before they can start', async () => {
  for (const delay of [false, true]) {
    let begin, finish;
    const started = new Promise(resolve => { begin = resolve; });
    const halted = new Promise(resolve => { finish = resolve; });
    const x = jobs({answer: name => {
      if (name === 'swoopdive_start') { begin(); return halted; }
    }});
    try {
      await x.service.say('undo', {spoken: true});
      await started;
      const queued = x.service.say('copy', {spoken: true});
      if (delay) await new Promise(resolve => setImmediate(resolve));
      await x.service.stop();
      finish({content: [{type: 'text', text: 'Ready'}]});
      const result = await queued;
      await x.idle();
      assert.strictEqual(result.did, 'nothing');
      assert.strictEqual(x.calls.filter(([name]) => name === 'start').length, 1);
      assert.deepStrictEqual(x.keys(), []);
      await x.service.say('redo', {spoken: true});
      await x.idle();
      assert.deepStrictEqual(x.keys(), ['cmd+shift+z']);
    } finally {
      finish({isError: true});
      await x.service.close();
    }
  }
});

test('service: a delayed app check cannot open a window after stop', async () => {
  let entered, release;
  const started = new Promise(resolve => { entered = resolve; });
  const probe = new Promise(resolve => { release = resolve; });
  const x = jobs({apps: {includes() { entered(); return probe; }}});
  try {
    await x.service.say('open YouTube', {spoken: true});
    await started;
    await x.service.stop();
    release(true);
    await x.idle();
    assert.ok(!x.calls.some(([, p]) => p?.action === 'open'));
  } finally {
    release(false);
    await x.service.close();
  }
});

test('service: stop prevents dispatch even during initial command classification', async () => {
  const x = jobs();
  try {
    const queued = x.service.say('undo', {spoken: true});
    await x.service.stop();
    assert.strictEqual((await queued).did, 'nothing');
    await x.idle();
    assert.deepStrictEqual(x.keys(), []);
  } finally { await x.service.close(); }
});
