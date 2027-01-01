'use strict';
// "Stop" while a job runs, and the name while nothing does: both are heard by their sound the moment the speaker pauses, before one word of it is written down (app/lib/spotter.js, app/lib/ears.js).
require('./helpers/seal');
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const os = require('os'); const path = require('path'); const { EventEmitter } = require('node:events');
const { createSpotter, createStopper, STOPS } = require('../app/lib/spotter'); const { createEars, RATE } = require('../app/lib/ears'); const W = require('../app/lib/words'); const { createVoice } = require('../app/lib/voice');
const rest = (ms = 0) => new Promise((r) => setTimeout(r, ms)); const ms = (n) => Math.round((n * RATE) / 1000); const temp = () => fs.mkdtempSync(path.join(os.homedir(), 'stop-'));

/** Ears with made-up sound: `heard(samples, sure)` is the part that knows "stop" by its sound, `now` the one that knows the name. The clock is the sound itself. */
function ears({ text = () => '', heard = () => false, now = null, name = 'Diva', job = true } = {}) {
  W.nameIs(name); const x = { out: [], at: 0, looks: [] }; const spotter = { reset() {}, hear: () => null, now: () => (now ? now(x.at) : null) };
  x.ears = createEars({ platform: 'darwin', emit: (e) => x.out.push({ ...e, at: x.at }), write: async (s) => text(s), spot: () => spotter, stopper: () => ({ is: (s, sure) => { x.looks.push({ long: s.length, sure, at: x.at }); return heard(s, sure, x.at); } }), vad: { accept: (s) => Math.abs(s[0]) > 0.01, reset() {} } });
  x.say = async (level, long) => { for (let i = 0; i < long / 32; i++) { x.at += 512; x.ears.hear(new Float32Array(512).fill(level)); await rest(); } }; x.kinds = () => x.out.map((e) => (e.kind === 'halt' ? `halt ${e.on}` : e.kind)); x.of = (k) => x.out.find((e) => e.kind === k); x.ears.wake(true); if (job) x.ears.job(true); return x;
}
const back = (f) => async () => { try { await f(); } finally { W.nameIs('SwoopDive'); } };

test('stop: the hands rest the moment it is heard, and the job ends as soon as it is written down, without waiting for silence', back(async () => {
  const x = ears({ text: () => 'Stop.', heard: (s, sure) => sure === true }); await x.say(0.3, 400); const end = x.at; await x.say(0, 300);
  assert.deepStrictEqual(x.kinds(), ['halt true', 'stop']); assert.ok(x.of('halt').at - end <= ms(64), `the hands rest after ${(x.of('halt').at - end) / 16} ms`); assert.ok(x.of('stop').at - end <= ms(130), `stopped after ${(x.of('stop').at - end) / 16} ms`);
  const idle = ears({ text: () => 'Stop.', heard: () => true, job: false }); await idle.say(0.3, 400); await idle.say(0, 1500); assert.strictEqual(idle.looks.length, 0, 'nothing runs, so nobody listens for it'); assert.ok(!idle.kinds().includes('halt true'));
}));

test('stop: one short word that sounded like it counts although the speech model wrote something else; a sentence does not, and the hands go on', back(async () => {
  for (const [wrote, long] of [['So.', 400], ['100.', 500], ['Isto aqui.', 500]]) { const x = ears({ text: () => wrote, heard: (s, sure) => sure === true }); await x.say(0.3, long); await x.say(0, 600); assert.strictEqual((x.of('stop') || {}).text, 'Stop.', `${wrote} ${x.kinds()}`); }
  for (const [wrote, long] of [['Stop music.', 700], ['They told me to stop at the bakery.', 2200], ['So we went home and had tea.', 1800]]) { const x = ears({ text: () => wrote, heard: (s, sure) => sure === true }); await x.say(0.3, long); await x.say(0, 900); assert.ok(!x.of('stop'), wrote); assert.deepStrictEqual(x.kinds().slice(-2), ['halt false', 'passed'], wrote); }
  const d = ears({ text: () => 'Hey David.', heard: (s, sure) => sure === true }); await d.say(0.3, 400); await d.say(0, 900); assert.ok(!d.of('stop'), 'somebody else was called');
}));

test('stop: said while others talk without a break it still halts the hands, and they go on when the talk goes on and was something else', back(async () => {
  const x = ears({ text: () => 'and then we took the other road', heard: (s, sure, at) => !sure && at > ms(1500) && at < ms(1900) }); await x.say(0.3, 4000); const on = x.out.filter((e) => e.kind === 'halt');
  assert.deepStrictEqual(on.map((e) => e.on), [true, false]); assert.ok(on[0].at < ms(1800)); assert.ok(on[1].at - on[0].at < ms(1000), 'for less than a second'); assert.ok(x.looks.every((l) => l.long <= ms(1700)), 'only the last moments are looked at'); assert.ok(x.looks.filter((l) => !l.sure).length >= 8);
}));

test('stop: in two pieces, and with what people put around it', back(async () => {
  const x = ears({ text: (s) => (s.length > ms(1400) ? 'Wait, stop.' : s.length > ms(1000) ? 'Wait.' : 'Hop.') }); await x.say(0.3, 400); await x.say(0, 420); await x.say(0.3, 400); await x.say(0, 700); assert.strictEqual((x.of('stop') || {}).text, 'Wait, stop.', x.kinds().join());
  for (const t of ['Wait, stop.', 'No, no, stop!', 'I said stop', 'Stop right there.', 'Okay stop now please', 'Nein, stopp!', 'না, থামো', 'Hold on, cancel that.', 'Oh no, stop it immediately!']) assert.ok(W.isStop(t), t);
  for (const t of ['No', 'Wait', 'Right now', 'Can you', 'No, stop the music', 'Hey, stop at the third picture', 'You can cancel the order', 'I said no']) assert.ok(!W.isStop(t), t);
}));

test('stop on a slow computer: one short word that sounds like it ends the job before it is written down, with and without the name; where the words are there in time, they decide', back(async () => {
  const on = (s, sure) => sure === true; // a look at the sound every millisecond or so: what the reading takes here is far more than is played meanwhile
  const slow = async (words, o = {}) => { let now = 'So we went home and had tea.'; const x = ears({ ...o, text: async () => { await rest(900); return now; }, heard: (s, sure) => now === words && on(s, sure) }); await x.say(0.3, 1200); await x.say(0, 640); await rest(1000); await x.say(0, 2600); await rest(1000); await x.say(0, 640); now = words; x.out.length = 0; return x; }; // it has read one sentence, so it knows how slow this computer is
  const x = await slow('Stop.'); await x.say(0.3, 450); const end = x.at; await x.say(0, 640); assert.ok(x.of('stop'), x.kinds().join()); assert.ok(x.of('stop').at - end <= ms(400), `stopped after ${(x.of('stop').at - end) / 16} ms`); await rest(1000); await x.say(0, 400); assert.deepStrictEqual(x.kinds().filter((k) => k === 'stop').length, 1, 'once');
  const long = await slow('So then we went home and had some tea.'); await long.say(0.3, 1800); await long.say(0, 640); assert.ok(!long.of('stop'), 'a whole sentence is read, however long that takes');
  const other = ears({ text: () => 'Hey David.', heard: on }); await other.say(0.3, 400); await other.say(0, 900); assert.ok(!other.of('stop'), 'the words were there in time');
  const david = ears({ text: async () => { await rest(60); return 'Hey David.'; }, heard: on }); await david.say(0.3, 400); await david.say(0, 500); await rest(80); await david.say(0, 600); assert.ok(david.kinds().includes('halt true') && !david.of('stop'), `a quick computer waits for the words: ${david.kinds().join()}`);
  const named = await slow('Alex, stop.', { name: 'Alex', now: (at) => (at > ms(5000) ? { begin: ms(900), end: ms(500) } : null) }); await named.say(0.3, 950); const over = named.at; await named.say(0, 640); assert.ok(named.of('stop'), named.kinds().join()); assert.ok(named.of('stop').at - over <= ms(400));
  const two = async (second) => { const y = await slow('Alex, stop.', { name: 'Alex' }); await y.say(0.3, 420); await y.say(0, 160); await y.say(0.3, second); const at = y.at; await y.say(0, 640); return [y, at]; }; const [apart, over2] = await two(350); // nobody has recognised the name yet
  assert.ok(apart.of('stop'), `the name, a breath, and the word: ${apart.kinds().join()}`); assert.ok(apart.of('stop').at - over2 <= ms(450), `stopped after ${(apart.of('stop').at - over2) / 16} ms`);
  const part = async () => { let now = 'So we went home and had tea.'; const y = ears({ name: 'Alex', text: async () => { await rest(900); return now; }, heard: (s, sure) => now === 'Alex, stop.' && sure === true && s.filter((v) => v > 0.2).length <= ms(480) }); await y.say(0.3, 1200); await y.say(0, 640); await rest(1000); await y.say(0, 2600); await rest(1000); await y.say(0, 640); now = 'Alex, stop.'; y.out.length = 0; return y; };
  const last = await part(); await last.say(0.3, 640); await last.say(0, 160); await last.say(0.3, 350); const over3 = last.at; await last.say(0, 640); assert.ok(last.of('halt') && last.of('halt').at - over3 <= ms(200), `the hands rest although only the last word sounds like it: ${last.kinds().join()}`); assert.ok(last.of('stop') && last.of('stop').at - over3 <= ms(450), last.kinds().join());
  const [longer] = await two(650); assert.ok(!longer.of('stop'), 'behind the name stands more than that one word: it is read');
}));

test('stop among people who go on talking: one short word of somebody near, louder than they are, counts at once; what is as soft as they are makes no hand rest', back(async () => {
  const loud = (s) => s.some((v) => Math.abs(v) > 0.2); const room = (o = {}) => ears({ heard: (s) => loud(s) || !!o.any, text: (s) => (loud(s) && s.filter((v) => Math.abs(v - 0.03) < 0.001).length < ms(300) ? 'Stop.' : 'There is nothing about a free election.'), ...o }); // with more than a moment of the others in it, the others are written down
  const x = room(); await x.say(0.03, 96); await x.say(0.3, 400); const end = x.at; await x.say(0.03, 1200); assert.ok(x.of('stop'), x.kinds().join()); assert.ok(x.of('stop').at - end <= ms(260), `stopped after ${(x.of('stop').at - end) / 16} ms`); assert.ok(!x.kinds().slice(0, x.kinds().indexOf('stop')).includes('halt false'));
  const by = ears({ heard: loud, text: () => 'Alex, stop.', name: 'Alex' }); by.ears.job(true); by.ears.begin('tap', 'w1'); await by.say(0.3, 400); await by.say(0.03, 1200); const s = by.of('stop') || by.of('final'); assert.ok(s, by.kinds().join()); assert.deepStrictEqual([s.id, /^(Alex, )?stop\.$/i.test(s.text)], ['w1', true], 'it is told whose turn that was');
  const long = room(); await long.say(0.03, 96); await long.say(0.3, 1600); await long.say(0.03, 1200); assert.ok(!long.of('stop'), 'a whole sentence of somebody near is no stop');
  const far = room({ any: true }); far.ears.job(false); far.ears.begin('tap', 'a'); await far.say(0.3, 600); await far.say(0, 2600); assert.ok(far.of('final'), 'so loud are they when they speak'); far.ears.job(true); far.out.length = 0; await far.say(0.03, 3000); assert.ok(!far.kinds().includes('halt true'), far.kinds().join());
}));

test('stop among people who go on talking, as it was in a train: they run into the word, say something softer right behind it, or "stop" comes while the name before it is being read; and the word is read before the sentence', back(async () => {
  const LOUD = 0.17; const loud = (s) => { let n = 0; for (const v of s) if (Math.abs(v) > 0.1) n++; return n; }; const before = (x, level) => x.say(level, 2600);
  const one = ears({ name: 'Alex', text: (s) => (s.length < ms(1600) && loud(s) > ms(150) ? 'Stop.' : 'There was a problem.'), heard: (s, sure, at) => !sure && at >= ms(3650) && at < ms(3900) });
  await before(one, 0.06); await one.say(LOUD, 256); await one.say(0.06, 512); await one.say(LOUD, 256); const end1 = one.at; await one.say(0.06, 1500); assert.ok(one.of('stop'), `9 dB softer, and without a pause: ${one.kinds()}`); assert.ok(one.of('stop').at - end1 < ms(500), `${(one.of('stop').at - end1) / 16} ms`);
  const two = ears({ name: 'Alex', text: (s) => (loud(s) > ms(150) ? 'Stop.' : 'Scusi.'), heard: (s, sure, at) => !sure && at >= ms(3100) && at < ms(3450) });
  await before(two, 0.04); await two.say(0.002, 128); await two.say(LOUD, 256); const end2 = two.at; await two.say(0.002, 160); await two.say(0.048, 96); await two.say(0.002, 224); await two.say(0.04, 1200); assert.ok(two.of('stop'), `somebody else's word behind it: ${two.kinds()}`); assert.ok(two.of('stop').at - end2 < ms(700), `${(two.of('stop').at - end2) / 16} ms`);
  const three = ears({ name: 'Alex', text: () => (three.at < ms(3300) ? 'Alex.' : 'Stop.'), heard: (s, sure, at) => !sure && at >= ms(2750) && at < ms(3000) });
  await before(three, 0.03); await three.say(LOUD, 256); await three.say(0.03, 448); await three.say(LOUD, 256); const end3 = three.at; await three.say(0.03, 1500); const s3 = three.of('stop') || three.out.find((e) => e.kind === 'final' && W.aloneStop(e.text)); assert.ok(s3, `the name alone, and then it: ${three.kinds()}`); /* after the name it is the order, and the window knows that word */ assert.ok(s3.at > end3 - ms(260) && s3.at - end3 < ms(600), `${(s3.at - end3) / 16} ms: the stop, and not the name`);
  const read = []; const four = ears({ name: 'Alex', text: (s) => { read.push([s.length, four.of('halt')]); return s.length < ms(1600) ? 'Stop.' : 'It is a free country. Stop.'; }, heard: (s, sure, at) => at >= ms(2850) && at < ms(3300) });
  await before(four, 0.03); await four.say(LOUD, 320); await four.say(0, 900); const first = read.find(([, h]) => h); assert.ok(four.of('stop'), `${four.kinds()}`); assert.ok(first[0] < ms(1600), `the word first, and not ${first[0] / 16} ms of talk`);
  const other = ears({ name: 'Alex', text: () => 'Alex.', heard: (s, sure, at) => !sure && at >= ms(2750) && at < ms(3000) }); await before(other, 0.03); await other.say(LOUD, 256); await other.say(0.03, 2500); assert.ok(!other.of('stop')); assert.strictEqual(other.out.filter((e) => e.kind === 'halt').pop().on, false, 'the name alone: the hands go on by themselves');
}));

test('a slow or busy computer: “stop” is written down only when somebody else has begun to talk again, and it still counts at once; “stop at the third picture”, said to somebody else, does not', back(async () => {
  const loud = (s) => s.filter((v) => Math.abs(v) > 0.2).length > ms(200); let read = null; const make = (words) => ears({ name: 'Alex', text: async (s) => { if (!loud(s)) return 'So what does it mean'; await new Promise((r) => { read = r; }); return words; }, heard: (s, sure) => loud(s) && sure === true });
  for (const [words, long, stops] of [['Stop.', 320, true], ['Stop at the third picture.', 1100, false]]) {
    const x = make(words); await x.say(0.03, 1500); await x.say(0, 500); read = null; await x.say(0.3, long); await x.say(0, 200); assert.ok(read, 'it is being read'); for (let i = 0; i < 3; i++) { await x.say(0.12, 200); await x.say(0, 128); } await x.say(0.12, 200); assert.ok(!x.of('stop')); read(); await rest(5); await x.say(0.12, 64); assert.strictEqual(!!x.of('stop'), stops, `${words} ${x.kinds()}`); read(); }
}));

test('“stop” right among their talk: a word is too short for many loud moments, so its loudest says whose it is; and somebody talking on right behind it does not hide it', back(async () => {
  const loud = (s) => s.filter((v) => Math.abs(v) > 0.25).length; const run = async ({ wrote, sounds, word, level = 0.3, then = 0.03, lead = [[0.03, 1600]] }) => { let at1 = 0; const x = ears({ name: 'Alex', job: false, text: (s) => (at1 === 0 ? (loud(s) > ms(300) ? 'Alex, count slowly to ten.' : 'So what does it mean') : s.length < ms(1300) ? wrote : 'There was a problem with the market.'), heard: (s, sure, at) => at1 > 0 && at >= at1 && (sure ? loud(s) > 0 || level < 0.25 : sounds && loud(s) > 0) });
    for (let i = 0; i < 5; i++) { await x.say(0.03, 700); await x.say(0, 200); } await x.say(0.3, 1500); await x.say(0, 2600); assert.ok(x.out.some((e) => e.kind === 'final' && e.text === 'count slowly to ten.'), x.kinds().join()); x.ears.job(true); x.out.length = 0; for (const [l, long] of lead) await x.say(l, long); at1 = x.at; for (const [l, long] of word) await x.say(l, long); const end = x.at; await x.say(then, 1600); return { x, after: x.of('stop') ? (x.of('stop').at - end) / 16 : null }; };
  const short = [[0.3, 96], [0.1, 224]]; const begun = [[0.03, 700], [0, 900], [0.05, 280]]; const a = await run({ wrote: 'So.', sounds: true, word: short }); assert.ok(a.after != null && a.after < 500, `three loud moments and a softer end: ${a.x.kinds()} ${a.after}`);
  const b = await run({ wrote: 'Store.', sounds: false, word: [[0.3, 320]], then: 0.05, lead: begun }); assert.ok(b.after != null && b.after < 500, `they talk on right behind it: ${b.x.kinds()} ${b.after}`);
  const c = await run({ wrote: 'Store.', sounds: false, level: 0.1, word: [[0.1, 320]] }); assert.ok(!c.x.of('stop') && !c.x.kinds().includes('halt true'), `a word of somebody softer: ${c.x.kinds()}`);
  const d = await run({ wrote: 'The store is open.', sounds: false, word: [[0.3, 500]], then: 0.05, lead: begun }); assert.ok(!d.x.of('stop'), `a few words as loud as theirs: ${d.x.kinds()}`); const e = await run({ wrote: 'Hey David.', sounds: false, word: [[0.3, 400]], then: 0.05, lead: begun }); assert.ok(!e.x.of('stop'), `somebody else was called: ${e.x.kinds()}`);
}));

test('“Alex, stop.” that is only read with the sentence of the others around it: it does not wait until they are silent; where they say more, it is an order', back(async () => {
  const loud = (s) => s.filter((v) => Math.abs(v) > 0.25).length; for (const [wrote, more, stops] of [['Alex, stop.', 0, true], ['Alex, stop at the third picture.', 900, false]]) { let on = false; const x = ears({ name: 'Alex', job: false, text: (s) => (!on ? (loud(s) > ms(300) ? 'Alex, count slowly to ten.' : 'So what does it mean') : s.length > ms(1500) && loud(s) > 0 ? wrote : 'What is that?') });
    for (let i = 0; i < 5; i++) { await x.say(0.03, 700); await x.say(0, 200); } await x.say(0.3, 1500); await x.say(0, 2600); assert.ok(x.out.some((e) => e.kind === 'final'), x.kinds().join()); x.ears.job(true); on = true; x.out.length = 0; await x.say(0, 600); await x.say(0.05, 200); await x.say(0.3, 300); await x.say(0.08, 400); await x.say(0.3, 300 + more); const end = x.at; for (let i = 0; i < 24; i++) { await x.say(0.08, 96); await x.say(0.05, 32); }
    const s = x.of('stop'); assert.strictEqual(!!s, stops, `${wrote} ${x.kinds()}`); if (stops) assert.ok(s.at - end < ms(2600), `${(s.at - end) / 16} ms, while they talk on`); }
}));

test('two words of somebody further away that only sound like "stop" end no job where people talk all around; the same from somebody in a still room does, and so does a soft "stop" that was written down', back(async () => {
  const loud = (s) => s.filter((v) => Math.abs(v) > 0.1).length > ms(300); const run = async ({ others, says }) => { let at1 = 0; const x = ears({ name: 'Alex', job: false, text: (s) => (loud(s) ? 'Alex, count slowly to ten.' : says), heard: (s, sure, at) => at1 > 0 && at >= at1 });
    for (let i = 0; i < 5; i++) { await x.say(others, 700); await x.say(0, 200); } await x.say(0.3, 1500); await x.say(0, 2600); assert.ok(x.out.some((e) => e.kind === 'final' && e.text === 'count slowly to ten.'), x.kinds().join()); x.ears.job(true); x.out.length = 0; await x.say(others, 320); await x.say(0, 320); at1 = x.at; await x.say(0.02, 640); await x.say(0, 1500); return x; };
  const a = await run({ others: 0.03, says: 'An estimated' }); assert.ok(a.of('halt'), 'the hands rest for a moment'); assert.ok(!a.of('stop'), a.kinds().join()); assert.strictEqual(a.out.filter((e) => e.kind === 'halt').pop().on, false, 'and go on');
  const b = await run({ others: 0, says: 'The stob' }); assert.ok(b.of('stop'), `a still room: ${b.kinds()}`); const c = await run({ others: 0.03, says: 'Stop.' }); assert.ok(c.of('stop'), `written down: ${c.kinds()}`);
}));

test('the order is what the voice that called says: softer talk of others, in a train or from a television, is not taken for it, after the name alone and after a job; in a still room anybody may speak softly', back(async () => {
  const loud = (s) => s.filter((v) => Math.abs(v) > 0.2).length > ms(200); const THEIRS = 'So what does this mean now?'; const room = () => { const x = ears({ name: 'Alex', job: false, text: (s) => (loud(s) ? x.mine : s.some((v) => Math.abs(v) > 0.02) ? THEIRS : '') }); x.mine = 'Alex.'; x.texts = () => x.out.filter((e) => e.kind === 'final').map((e) => e.text); return x; };
  const x = room(); await x.say(0.03, 4000); await x.say(0.3, 480); await x.say(0.03, 1600); assert.ok(x.of('wake'), x.kinds().join()); await x.say(0.03, 1600); assert.deepStrictEqual(x.texts(), [], 'others talk on: that is not the order'); x.mine = 'Open the calendar.'; await x.say(0.3, 1400); await x.say(0.03, 4000); assert.deepStrictEqual(x.texts(), ['Open the calendar.']);
  const y = room(); y.mine = 'Alex, count to ten.'; await y.say(0.03, 4000); await y.say(0.3, 1400); await y.say(0.03, 4000); assert.deepStrictEqual(y.texts(), ['count to ten.']); y.ears.job(true); await y.say(0.03, 3000); y.out.length = 0; y.ears.begin('tap', 'next', 45000); y.ears.job(false); await y.say(0.03, 3000); assert.deepStrictEqual(y.texts(), [], 'nor when a job ends in the middle of their sentence'); assert.ok(!y.of('speech'), y.kinds().join()); y.mine = 'And now to twenty.'; await y.say(0.3, 1400); await y.say(0.03, 4000); assert.deepStrictEqual(y.texts(), ['And now to twenty.']);
  const z = room(); await z.say(0.3, 480); await z.say(0, 1600); assert.ok(z.of('wake'), z.kinds().join()); await z.say(0.03, 1400); await z.say(0, 3000); assert.deepStrictEqual(z.texts(), [THEIRS], 'nobody else is there: a soft voice is heard as well');
}));

test('the name: the window looks up at the pause, and it is awake as soon as that moment was read; a name that was none leaves nothing behind', back(async () => {
  const call = (at) => ({ begin: at - ms(600), end: at - ms(60) }); const x = ears({ text: () => 'Hey Diva.', now: call, job: false }); await x.say(0.3, 700); const end = x.at; await x.say(0, 400);
  assert.deepStrictEqual(x.kinds().slice(0, 2), ['maybe', 'wake']); assert.ok(x.of('maybe').at - end <= ms(64)); assert.ok(x.of('wake').at - end <= ms(130));
  const y = ears({ text: () => 'Hey David.', now: call, job: false }); await y.say(0.3, 700); await y.say(0, 900); assert.ok(y.of('maybe') && !y.of('wake'), y.kinds().join());
}));

test('the sounds: both parts are one listener each, asked with the silence that would only come later', () => {
  const dir = temp(); const tmp = temp(); const all = [...new Set(STOPS.flatMap((l) => l.split(' ')).concat(['HH', 'EY1', 'AY1', 'M', 'IY1', 'N', 'UW1']))]; fs.writeFileSync(path.join(dir, 'tokens.txt'), all.map((t, i) => `${t} ${i}`).join('\n'));
  const made = []; let fed = []; let hit = null; const engine = { KeywordSpotter: class { constructor(c) { this.list = fs.readFileSync(c.keywordsFile, 'utf8'); made.push(this); } createStream() { const s = { n: 0, acceptWaveform: ({ samples }) => { s.n += samples.length; fed.push([s, samples.length]); } }; return s; } isReady(s) { return s.n >= 512; } decode(s) { s.n -= 512; } getResult(s) { return hit && hit(s) ? { keyword: 'name', timestamps: [0.1, 0.3] } : {}; } } };
  const stop = createStopper({ engine, dir, tmp }); assert.strictEqual(made.length, 1); assert.ok(made[0].list.split('\n').filter(Boolean).length > 20); assert.strictEqual(stop.is(new Float32Array(8000)), false); assert.strictEqual(new Set(fed.map((f) => f[0])).size, 2, 'at a pause it is looked at twice');
  fed = []; stop.is(new Float32Array(8000), false); assert.strictEqual(new Set(fed.map((f) => f[0])).size, 1, 'in the middle of talk once'); hit = () => true; assert.strictEqual(stop.is(new Float32Array(8000), false), true); hit = null;
  const s = createSpotter({ engine, dir, name: 'Minu', tmp }); for (let i = 0; i < 20; i++) s.hear(new Float32Array(512).fill(0.1)); assert.strictEqual(s.now(), null); hit = () => true; const c = s.now(); assert.ok(c && c.begin >= c.end && c.end >= 0, JSON.stringify(c));
});

test('the app: the hands rest at "stop" and go on when it was none, the window hears of the name at once, and a job that begins or ends is told to the ears', async () => {
  const e = new EventEmitter(); const posts = []; const calls = []; const events = []; let busy = false; e.postMessage = (m) => posts.push(m); e.kill = () => {}; const s = { voice: true, voiceModel: 'quick', voiceLanguage: '', voiceWake: true, voiceAuto: true, voiceStay: false, talks: 'off', callName: 'SwoopDive', nameSpelled: [], voiceOnly: false };
  const voice = createVoice({ store: { settings: () => s, voice: () => null, set: (p) => Object.assign(s, p) }, service: { busy: () => busy, stop: async () => { calls.push('stop'); busy = false; }, say: async () => ({ ok: true }), call: async (n, a) => { calls.push(`${n} ${a && a.on}`); } }, models: { has: (id) => id === 'quick' || id === 'spot', home: (id) => `/${id}`, config: () => ({}), vadFile: 'v', list: () => [], busy: () => null, stop() {}, hasWho: () => false }, spawn: () => e, emit: (x) => events.push(x), mic() {} });
  voice.apply(); e.emit('message', { kind: 'ready' }); const spot = posts.filter((p) => p.op === 'spot').pop(); assert.deepStrictEqual([spot.dir, spot.name], ['/spot', ''], 'for "stop" the part is there whatever its name is');
  e.emit('message', { kind: 'halt', on: true }); assert.deepStrictEqual(calls.filter((c) => c.startsWith('mind')), [], 'nothing runs'); busy = true; voice.aloud({ kind: 'started' }); await rest(5); assert.ok(posts.some((p) => p.op === 'job' && p.args[0] === true), JSON.stringify(posts.slice(-4)));
  e.emit('message', { kind: 'halt', on: true }); e.emit('message', { kind: 'halt', on: false }); assert.deepStrictEqual(calls.filter((c) => c.startsWith('mind')), ['mind true', 'mind false']); e.emit('message', { kind: 'maybe' }); assert.ok(events.some((x) => x.kind === 'voice_maybe'));
  e.emit('message', { kind: 'halt', on: true }); e.emit('message', { kind: 'stop', text: 'Stop.' }); await rest(5); assert.ok(calls.includes('stop')); voice.close();
});

const OWN = 'Here is what I found out about the shop on the corner. It opens at ten, and on top of that it has a small post office.'; const loud = (s) => s.some((v) => v > 0.2); const word1 = (s) => s.filter((v) => v > 0.2).length > ms(250); const soft = (s) => s.filter((v) => v > 0 && v < 0.2).length > ms(300);
test('stop over its own voice: known by its sound, and only that moment is read, without what comes back of our own voice', back(async () => {
  for (const back1 of [0.02, 0.06]) for (const wrote of ['Stop.', 'So.']) { // echo cancelled well, and badly; nobody has spoken before, so how loud they are is not known
    const read = []; const x = ears({ text: (s) => { if (!loud(s)) return 'It opens at ten'; read.push([s.length, soft(s)]); return wrote; }, heard: (s) => word1(s) }); x.ears.speaking(OWN); await x.say(back1, 3000); assert.ok(!x.of('over'), 'our own voice is nobody else'); await x.say(0.4, 400); const end = x.at; await x.say(back1 / 10, 500);
    assert.ok(x.of('stop'), `${back1} ${wrote}: ${x.kinds()}`); assert.ok(x.of('stop').at - end <= ms(100), `${(x.of('stop').at - end) / 16} ms`); assert.strictEqual(x.of('over').on, true, 'our voice steps back first'); assert.ok(x.of('halt').on, 'and the hands rest'); assert.ok(x.of('over').at <= x.of('halt').at && x.of('halt').at <= x.of('stop').at); assert.strictEqual(read[0][1], false, 'no more of ours is in it than the moment around the word'); assert.ok(read[0][0] <= ms(2000), 'only that moment'); }
}));
test('stop over its own voice, when its sentence and the stop are written down as one: what it says itself is taken off, and the app gets the stop alone', back(async () => {
  for (const said of ['It opens at ten. Stop.', 'The shop on the corner opens, stop, at ten']) { const own = 'The shop on the corner opens at ten and closes at six. On Sunday it stays closed.'; const x = ears({ job: false, text: () => said, heard: () => false }); x.ears.speaking(own); await x.say(0.1, 3000); await x.say(0.002, 900); assert.ok(x.of('stop'), `${said}: ${x.kinds()}`); assert.ok(W.aloneStop(x.of('stop').text), `"${x.of('stop').text}" is what the app hears, and it goes silent only for a stop`); }
  const own = 'The shop on the corner opens at ten and closes at six.'; for (const t of ['We get off at the next bus stop.', 'It opens at ten. But do not stop now, tell me more about it.', 'Stop.']) assert.strictEqual(W.stopAside(t, own), t); assert.strictEqual(W.stopAside('The shop on the corner. Stop!', own), 'Stop!'); assert.strictEqual(W.stopAside('We stop here.', ''), 'We stop here.');
}));
test('over its own voice: a sentence is no stop and the hands go on; and neither its own words nor its own “shop” stop it', back(async () => {
  const x = ears({ text: (s) => (loud(s) ? 'so we went to the lake' : 'It opens at ten'), heard: (s) => word1(s) }); x.ears.speaking(OWN); await x.say(0.02, 3000); await x.say(0.4, 900); await x.say(0.002, 900); assert.ok(!x.of('stop')); const h = x.out.filter((e) => e.kind === 'halt').map((e) => e.on); assert.strictEqual(h[0], true); assert.strictEqual(h[h.length - 1], false);
  const own = ears({ text: () => 'Stop on the corner. It opens at 10.', heard: () => false }); own.ears.speaking(OWN); await own.say(0.1, 6000); assert.ok(!own.of('stop'), 'it said “shop”'); assert.ok(!own.of('over'));
  const word = ears({ text: () => 'about the stop.', heard: () => true }); word.ears.speaking('You asked about the stop.'); await word.say(0.1, 3000); assert.ok(!word.of('stop'), 'it says the word itself');
  assert.strictEqual(W.ourStop('Stop.', OWN), false); assert.strictEqual(W.ourStop('on the corner. Stop.', OWN), false); assert.strictEqual(W.ourStop('Stop the music', OWN), false); assert.strictEqual(W.ourStop('about the stop', OWN), true);
}));

test('stop over its own voice on a slow computer: when the word is over its sound decides, and the written words come too late', back(async () => {
  let wait = 0; const x = ears({ text: async (s) => { await rest(wait); return loud(s) ? 'Stop.' : 'It opens at ten'; }, heard: (s, sure) => (sure ? word1(s) && s.filter((v) => v === 0).length > ms(60) : word1(s)) }); wait = 900; await x.say(0.3, 1200); await x.say(0, 640); await rest(1000); await x.say(0, 2600); await rest(1000); await x.say(0, 640); // now it knows how slow this computer is
  x.out.length = 0; x.ears.speaking(OWN); await x.say(0.02, 2000); await x.say(0.4, 400); const end = x.at; await x.say(0.002, 500); assert.ok(x.of('over'), x.kinds().join()); assert.ok(x.of('stop'), x.kinds().join()); assert.ok(x.of('stop').at - end <= ms(260), `stopped after ${(x.of('stop').at - end) / 16} ms`);
}));

test('the name right after a job, when none is needed: heard by its sound and written down a little wrong it is still the name, and no order', back(async () => {
  const run = async (words, sound, when = 24) => { let wrote = words; W.nameIs('Alex'); const out = []; let at = 0; let given = 0; const ears1 = createEars({ platform: 'darwin', emit: (e) => out.push({ ...e, at }), write: async () => wrote, stopper: () => null, spot: () => ({ reset() {}, now: () => null, hear: () => { given++; return sound && given === when ? { begin: ms(700), end: ms(100) } : null; } }), vad: { accept: (s) => Math.abs(s[0]) > 0.01, reset() {} } });
    const say = async (level, long) => { for (let i = 0; i < long / 32; i++) { at += 512; ears1.hear(new Float32Array(512).fill(level)); await rest(); } }; ears1.wake(true); ears1.begin('tap', 7, 45000); await say(0, 200); await say(0.3, 700); await say(0, 2600); return { out, say, next: (w) => { wrote = w; } }; };
  const x = await run('Hey Alec.', true); assert.ok(!x.out.some((e) => e.kind === 'final' && e.text), `the name alone is no order: ${JSON.stringify(x.out.filter((e) => e.kind === 'final'))}`); x.next('Count slowly to ten.'); await x.say(0.3, 1200); await x.say(0, 2600); assert.strictEqual((x.out.find((e) => e.kind === 'final' && e.text) || {}).text, 'Count slowly to ten.', 'and what comes after it is');
  const late = await run('Hey Alec.', true, 40); assert.ok(!late.out.some((e) => e.kind === 'final' && e.text), 'its sound is known a moment after it was written down');
  const other = await run('Hey Alec.', false); assert.ok(other.out.some((e) => e.kind === 'final' && e.text === 'Hey Alec.'), 'where nothing sounded like the name it stays what was written');
  W.nameIs('Alex'); for (const [t, want] of [['Hey Alec.', ''], ['Elic, what time is it?', 'what time is it?'], ['Hey Olex, go back.', 'go back.'], ['Open the calendar.', null], ['Hey David, come here.', null], ['Count slowly.', null]]) assert.strictEqual(W.calledLike(t), want, t);
}));

test('its first sentence says its own name, and that is the moment it is called: what comes back of our voice does not wake it, they do', back(async () => {
  const welcome = 'I am ready. Say “Hey Alex”, and tell me what to do.'; const x = ears({ name: 'Alex', job: false, text: (s) => (loud(s) ? 'Hey Alex.' : 'Ready. Say hey Alex and tell') }); x.ears.speaking(welcome); await x.say(0.02, 4000); assert.ok(!x.of('wake'), `not by our own voice: ${x.kinds().join()}`);
  await x.say(0.4, 600); await x.say(0.002, 900); assert.ok(x.of('wake'), `called over it: ${x.kinds().join()}`);
  const y = ears({ name: 'Alex', job: false, text: (s) => (loud(s) ? 'Hey Alex, and tell me what to do.' : 'Ready.') }); y.ears.speaking(welcome); await y.say(0.02, 2000); await y.say(0.4, 1200); await y.say(0.002, 900); assert.ok(!y.of('wake'), 'the words of our own sentence are ours, however loud they come back');
}));

test('“Okay.”, “No.”, “Why?”: a word that was written down and has not one sound of “stop” in it ends no job, although it sounded a little like it; the hands go on', back(async () => {
  for (const wrote of ['Okay.', 'No.', 'Hey.', 'Yeah!']) { const x = ears({ text: () => wrote, heard: (s, sure) => sure === true }); await x.say(0.3, 400); await x.say(0, 900); assert.ok(!x.of('stop'), `${wrote} ${x.kinds()}`); const last = x.out.filter((e) => e.kind === 'halt').pop(); assert.ok(!last || last.on === false, `${wrote}: the hands go on`); }
  for (const wrote of ['So.', '100.', 'Top.', 'Stob.']) { const x = ears({ text: () => wrote, heard: (s, sure) => sure === true }); await x.say(0.3, 400); await x.say(0, 900); assert.ok(x.of('stop'), `${wrote} ${x.kinds()}`); }
}));

test('a slow computer: a short word that is written down already and was something else ends no job by a sound that is only a little like it; one that is not written yet still does', back(async () => {
  const run = async (wrote, ready) => { let now = 'So we went home and had tea.'; const x = ears({ text: async () => { await rest(900); return now; }, heard: (s, sure) => now === wrote && !sure }); await x.say(0.3, 1200); await x.say(0, 640); await rest(1000); await x.say(0, 2600); await rest(1000); await x.say(0, 640); now = wrote; x.out.length = 0; await x.say(0.3, 450); if (ready) { await x.say(0, 224); await rest(1100); } await x.say(0, 700); return x; };
  const a = await run('Okay.', true); assert.ok(!a.of('stop'), `written already: ${a.kinds()}`); const b = await run('Okay.', false); assert.ok(b.of('stop'), `not written yet: ${b.kinds()}`);
}));
