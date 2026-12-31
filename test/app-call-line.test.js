'use strict';
require('./helpers/seal');
/** The way of the voice into a call, and the recording of it. No sound device is touched and nothing can be heard. */
const { test } = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const os = require('os'); const path = require('path');
const { createCallLine } = require('../app/lib/call-line'); const { createTape, clean } = require('../app/lib/call-tape'); const { createSpeaker, createOutCall } = require('../app/lib/call-voice');
const rest = (ms) => new Promise((r) => { setTimeout(r, ms); }); const sound = (v, n = 1600, rate = 16000) => ({ samples: new Float32Array(n).fill(v), rate });
const helper = (over = {}) => { const x = { asked: [], uses: ['SwoopDive Voice'] }; x.native = () => ({ line: async (a) => { x.asked.push(a); return { ok: true, there: true, ms: 100, uses: x.uses, ...(over[a.do] || {}) }; } }); return x; };
test('the voice goes into the microphone of the call and not into the room, sample for sample', async () => {
  const h = helper(); const line = createCallLine(h); const out = []; const sp = createSpeaker({ make: async () => sound(0.5), emit: (e) => out.push(e.kind), sleep: async () => {}, line }); await line.open(); assert.strictEqual(await sp.say({ text: 'Hello.', lang: 'en' }), true); assert.deepStrictEqual(out, ['talks']);
  const s = h.asked.find((a) => a.do === 'say'); assert.strictEqual(s.rate, 16000); const b = Buffer.from(s.pcm, 'base64'); assert.strictEqual(b.length, 3200); assert.strictEqual(b.readInt16LE(0), 16384); sp.hush(); await rest(5); assert.strictEqual(h.asked.at(-1).do, 'hush'); await line.close(); assert.strictEqual(h.asked.at(-1).do, 'close'); assert.strictEqual(line.on(), false);
});
test('without that microphone, or when it breaks, the loudspeaker is used as before', async () => {
  for (const [native, open] of [[() => ({}), false], [() => null, false], [helper({ open: { ok: false, there: false } }).native, false], [helper({ say: { ok: false } }).native, true]]) { const line = createCallLine({ native }); assert.strictEqual((await line.open()).ok, open); const out = []; const sp = createSpeaker({ make: async () => sound(0.5), emit: (e) => out.push(e.kind), sleep: async () => {}, line }); await sp.say({ text: 'Hello.', lang: 'en' }); assert.deepStrictEqual(out, ['sound']); }
});
test('which microphone the program of the call has open: ours, another one, or not known', async () => {
  const h = helper(); const line = createCallLine(h); assert.strictEqual(await line.taken(7), null, 'not open'); await line.open(); assert.strictEqual(await line.taken(7), true); h.uses = ['MacBook Air Microphone']; assert.strictEqual(await line.taken(7), 'MacBook Air Microphone'); h.uses = []; assert.strictEqual(await line.taken(7), null); h.uses = undefined; assert.strictEqual(await line.taken(7), null); assert.strictEqual(await line.taken(0), null);
});
/** A call in which `mic` says, look by look, what `ready` answers. */
const call = (mic, rings = 9000) => { const x = { hung: 0, said: [], looks: 0 }; let on = null; const c = createOutCall({ speaker: { say: async ({ text }) => { x.said.push(text); return true; }, hush() {} }, ear: { able: () => true, start: async (o) => { on = o; return { ok: true }; }, own() {}, close() {} }, hands: { state: async () => ({ ok: true, state: x.hung ? '' : 'dials' }), hangUp: async () => { x.hung++; } }, sleep: (ms) => rest(ms / 50), now: () => Date.now() * 50, rings, pause: 60, still: 4000 }); x.hear = (t) => on.onPiece({ text: t }); x.run = () => c.run({ place: { app: 'A' }, person: { name: 'Anna' }, ready: async () => mic[Math.min(x.looks++, mic.length - 1)], ask: async () => 'Hello. GOODBYE' }); return x; };
test('it rings, and the program listens to another microphone: the call stays, and the job is told which one', async () => {
  const x = call(['MacBook Air Microphone']); const r = await x.run(); assert.deepStrictEqual([r.answered, r.open, r.uses, x.hung, x.said.length], [false, true, 'MacBook Air Microphone', 0, 0]);
});
test('it changes over by itself while it rings, or nobody can tell: the talk goes on', async () => {
  for (const mic of [['MacBook Air Microphone', 'MacBook Air Microphone', true], [null]]) { const x = call(mic, 90000); const p = x.run(); await rest(160); x.hear('Hello?'); const r = await p; assert.deepStrictEqual([r.answered, r.open, x.hung], [true, undefined, 1]); assert.ok(x.said[0].startsWith('Hello')); }
});
test('the recording: the other side left, SwoopDive right, each at its time, and the text beside it', () => {
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tape-')), 'SwoopDive Calls'); let t = new Date(2026, 11, 28, 11, 46).getTime(); const tape = createTape({ dir, now: () => t }); tape.line(true, 'Hello.'); tape.ours(sound(0.5, 4410, 44100)); t += 1000; tape.theirs(new Float32Array(1600).fill(-0.25)); tape.line(false, 'হ্যালো'); const r = tape.end({ who: 'My gp: a/b' });
  assert.deepStrictEqual([path.basename(r.sound), path.basename(r.text)], ['2026-12-28 11.46 My gp a b.wav', '2026-12-28 11.46 My gp a b.txt']); const b = fs.readFileSync(r.sound); assert.strictEqual(b.readUInt16LE(22), 2); assert.strictEqual(b.length, 44 + 16000 * 4); const at = (i, side) => b.readInt16LE(44 + i * 4 + side * 2); assert.ok(Math.abs(at(800, 1) - 16383) < 3 && at(800, 0) === 0); assert.ok(Math.abs(at(15000, 0) + 8191) < 3 && at(15000, 1) === 0);
  const text = fs.readFileSync(r.text, 'utf8'); assert.match(text, /\[00:00\] SwoopDive: Hello\.\n\[00:01\] My gp: a\/b: হ্যালো/); if (process.platform !== 'win32') assert.strictEqual(fs.statSync(r.sound).mode & 0o77, 0, 'only the user can read it'); const again = createTape({ dir, now: () => t - 1000 }); again.line(true, 'x'); assert.match(again.end({ who: 'My gp: a/b' }).text, / \(2\)\.txt$/);
  assert.deepStrictEqual(createTape({ dir }).end({ who: 'x' }), {}, 'nobody spoke: nothing is kept'); assert.strictEqual(clean('..\\..\\evil\u202e/x'), 'evil x'); const bad = createTape({ dir: path.join(r.text, 'no') }); bad.line(true, 'x'); assert.match(bad.end({ who: 'x' }).error, /could not be written/);
});

test('call line: before dialling, a program that is too old for the microphone is started anew, and the voice is ready only when SwoopDive is the one that talks', async () => {
  const did = []; const line = createCallLine({ native: () => ({ line: async (x) => { did.push(x.do); return x.do === 'fresh' ? { ok: true, restarted: ['WhatsApp'] } : x.do === 'state' ? { ok: true, older: x.pid === 5 } : { ok: true, there: true }; } }) });
  assert.deepStrictEqual(await line.ahead('Call Anna on WhatsApp', false), { ok: false, restarted: ['WhatsApp'] }); assert.ok(!line.on()); assert.deepStrictEqual(await line.ahead('Call the hotel on WhatsApp and book a room'), { ok: true, restarted: ['WhatsApp'] }); assert.ok(line.on());
  assert.deepStrictEqual(did, ['fresh', 'fresh', 'open']); assert.strictEqual(await line.older(5), true); assert.strictEqual(await line.older(6), false); assert.strictEqual(await line.older(0), false); await line.close(); assert.ok(!line.on());
});
test('call words: which orders are calls, and in which SwoopDive talks', () => {
  const c = require('../src/call-words'); for (const [t, d, s] of [['Call Anna on WhatsApp', true, false], ['Call the Hotel Seaview and book a room', true, true], ['Ring Tom and ask whether he comes', true, true], ['Ruf im Hotel an und reserviere ein Zimmer', true, true], ['হোটেলে কল করে রুম বুক করো', true, true], ['Book a table online', false, false], ['I called him yesterday, write him a mail', false, false]]) assert.deepStrictEqual([c.dials(t), c.talks(t)], [d, s], t);
});
test('the helper is started anew in the middle of a call: the line is opened again and the sentence is not lost', async () => {
  let open = false; const did = []; const line = createCallLine({ native: () => ({ line: async (a) => { did.push(a.do); if (a.do === 'open') open = true; if (a.do === 'close') open = false; if (a.do === 'say' && !open) throw new Error('the line is not open'); return { ok: true, there: true, on: open, ms: 100 }; } }) });
  await line.open(); assert.ok((await line.say(sound(0.5))).ok); open = false; assert.ok((await line.say(sound(0.5))).ok, 'said after all'); assert.deepStrictEqual(did, ['open', 'say', 'say', 'open', 'say']);
  open = false; assert.strictEqual(await line.keep(), true); assert.ok(open, 'there again before the next sentence'); did.length = 0; assert.strictEqual(await line.keep(), true); assert.deepStrictEqual(did, ['state']); await line.close(); did.length = 0; await line.keep(); assert.deepStrictEqual(did, [], 'after the call nothing is opened any more');
});
test('the voice of a call has a process of its own on the Mac', () => { const t = fs.readFileSync(path.join(__dirname, '..', 'src', 'native-mac.js'), 'utf8'); assert.match(t, /line: \(a\) => \(helper \? h : lineOf\(helperDir\)\)\.call\('line'/); });
test('the microphone calls itself a USB one only when the user has ticked that', async () => {
  for (const tick of [false, true]) { const h = helper(); const line = createCallLine({ native: h.native, usb: () => tick }); await line.dress(); await line.open(); await line.close(); await line.ahead('call Anna on the phone and talk to her'); assert.deepStrictEqual(h.asked.filter((a) => 'usb' in a).map((a) => [a.do, a.usb]), [['dress', tick], ['open', tick], ['open', tick]]); }
});

test('on Windows the user hears both voices from the window, a moment later than the other side, and nothing more after a stop', async () => {
  const { createWindowAloud } = require('../app/lib/call-aloud'); const out = []; const a = createWindowAloud({ emit: (e) => out.push([e.kind, e.call, e.last, e.rate, Date.now()]), late: 40 }); const t0 = Date.now(); a.play(sound(0.5, 1600)); a.play(sound(0.5, 1600)); await rest(20); if (Date.now() - t0 < 38) assert.strictEqual(out.length, 0, 'the call has it first'); for (let i = 0; i < 200 && out.length < 2; i++) await rest(20);
  assert.deepStrictEqual(out.map((x) => x.slice(0, 4)), [['sound', true, true, 16000], ['sound', true, true, 16000]]); assert.ok(out[0][4] - t0 >= 38, 'a moment later'); assert.ok(out[1][4] - t0 >= 138, 'one after the other: the second not before the first is over, however late a busy computer begins the first'); a.play(sound(0.5)); a.stop(); await rest(80); assert.strictEqual(out.length, 2);
});

test('no natural voice for the language: the computer\'s own voice goes into the call, and without one the loudspeaker is heard by the user\'s own microphone again', async () => {
  const h = helper(); const line = createCallLine(h); const out = []; const sp = (plain) => createSpeaker({ make: async () => null, plain, emit: (e) => out.push(e.kind), sleep: async () => {}, line }); await line.open(); const asked = []; assert.strictEqual(await sp(async (x) => { asked.push(x.lang); return sound(0.25); }).say({ text: 'Hallo.', lang: 'de' }), true); assert.deepStrictEqual([out, asked], [['talks'], ['de']]); assert.ok(h.asked.some((a) => a.do === 'say')); assert.ok(line.on());
  out.length = 0; assert.strictEqual(await sp(async () => null).say({ text: 'Halló.', lang: 'is' }), true); assert.deepStrictEqual(out, ['speak']); assert.strictEqual(line.on(), false); assert.strictEqual(h.asked.at(-1).do, 'close');
});
test('the computer\'s own voice as sound: the voice of the language, the words not on the command line, and no file left', async () => {
  const { createPlainVoice, sound: wav } = require('../app/lib/plain-voice'); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plain-')); const did = []; const file = Buffer.concat([Buffer.from('RIFF\0\0\0\0WAVEfmt \x10\0\0\0\x01\0\x01\0', 'latin1'), Buffer.from([0x22, 0x56, 0, 0, 0x44, 0xac, 0, 0, 2, 0, 16, 0]), Buffer.from('LIST\x02\0\0\0abdata\x04\0\0\0', 'latin1'), Buffer.from([0, 0x40, 0, 0xc0])]);
  const run = async (f, args, o) => { did.push([f, args, o]); if (args[1] === '?') return { ok: true, out: 'Anna                de_DE    # Hallo!\nEddy (English (UK)) en_GB    # Hello!\n' }; const to = o.env ? o.env.SWOOPDIVE_WAV : args[args.indexOf('-o') + 1]; fs.writeFileSync(to, file); return { ok: true, out: '' }; };
  for (const platform of ['darwin', 'win32']) { did.length = 0; const s = await createPlainVoice({ platform, run, dir })({ text: 'Geheim', lang: 'de-DE' }); assert.deepStrictEqual([s.rate, [...s.samples]], [22050, [0.5, -0.5]]); assert.ok(!JSON.stringify(did.map((x) => x[1])).includes('Geheim')); assert.strictEqual(did.at(-1)[2].input, 'Geheim'); assert.deepStrictEqual(fs.readdirSync(dir), []); }
  assert.strictEqual(await createPlainVoice({ platform: 'darwin', run, dir })({ text: 'Hei', lang: 'fi' }), null, 'no such voice'); assert.strictEqual(await createPlainVoice({ platform: 'linux', run, dir })({ text: 'Hello', lang: 'en' }), null); assert.strictEqual(wav(Buffer.from('nothing')), null);
});

test('a cable that is there and cannot be opened is said to be there: only the reason is another one', async () => {
  const line = createCallLine({ native: () => ({ line: async (x) => (x.do === 'state' ? { ok: true, there: true } : { ok: false, error: 'there is neither a loudspeaker nor headphones' }) }) }); assert.deepStrictEqual(await line.open(), { ok: false, there: true, error: 'there is neither a loudspeaker nor headphones' }); assert.strictEqual(line.on(), false);
});
