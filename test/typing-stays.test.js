'use strict';
/**
 * Letters stay in the window they were meant for. A window comes up by itself in the middle of a text, the page takes the keyboard, the person changes to another program, or the job is stopped:
 * the rest does not go there, what was typed is counted exactly, and SwoopDive goes back and types what is missing, never a letter twice. Passwords above all.
 */
const test = require('node:test'); const assert = require('node:assert'); const path = require('path'); const fs = require('fs'); const { EventEmitter } = require('events'); const { spawnSync } = require('child_process');
const { computer } = require('./helpers/computer'); const { createHelperClient } = require('../src/helper-client'); const { createMacNative } = require('../src/native-mac'); const { _adapter } = require('../src/native');
const typing = (() => { try { return require('../src/typing'); } catch (_) { return {}; } })();

/**
 * A made-up desk whose helper types as the real ones do. `at`: after so many letters (counted over everything) this happens: a window opens, a field takes the keyboard, a stop, the person's hand.
 * `eats`: so many of the last letters before it never arrive, and with `tells` the helper says so (`stray`). `holds`: the window in front does not let itself be sent away.
 */
function desk({ at = [], eats = 0, tells = false, holds = false, secret = false, onHand = () => {} } = {}) {
  const d = { text: '', other: '', front: 'mine', out: 0, lost: 0, calls: [], off: false, backs: 0 }; const list = [...at];
  d.letGo = () => { d.off = true; return true; };
  d.type = async (o) => {
    d.calls.push(o); d.off = false; if (o.back) { d.backs++; if (!holds) d.front = 'mine'; } const into = '7:1'; const stay = (left, sent) => { const lost = d.lost; if (left) d.lost = 0; return { ok: true, via: 'made-up', sent, into, ...(left ? { left, by: 'Mail: New message' } : {}), ...(left && tells ? { stray: lost } : {}) }; };
    if (d.front !== 'mine') return stay('window', 0); if (o.secret && !secret) return stay('field', 0); let sent = 0;
    for (const c of o.text) {
      if (sent % 8 === 7) await new Promise((f) => { setImmediate(f); }); if (d.off) return stay('stop', sent); if (d.front !== 'mine') return stay(d.front === 'page' ? 'field' : 'window', sent);
      d.text += c; d.out++; sent += c.length;
      if (list.length && d.out >= list[0].n) { const e = list.shift(); if (e.what === 'hand') { d.front = 'other'; onHand(d); } else if (e.what === 'stop') { onHand(d); await new Promise((f) => { setTimeout(f, 60); }); } else d.front = e.what || 'other'; if (eats) { d.text = d.text.slice(0, -eats); d.lost = eats; } }
    }
    return stay('', sent);
  };
  return d;
}
const LINE = 'Dear Ana, the boxes come on Friday at ten, and we bring the jam.';
const put = (d, o = {}) => typing.createTyping({ native: d, halt: () => '', sleep: async () => {}, reads: async () => ({ value: d.text }), ...o });

test('the rest is typed where it belongs after a window came up, and no letter twice', async () => {
  for (const n of [1, 7, 30, LINE.length - 1]) { const d = desk({ at: [{ n }] }); const r = await put(d)({ text: LINE }); assert.deepEqual([d.text, r.typed, r.why, d.backs], [LINE, LINE.length, '', 1], `after ${n}`); }
  const twice = desk({ at: [{ n: 10 }, { n: 25 }] }); const r = await put(twice)({ text: LINE }); assert.deepEqual([twice.text, r.typed, r.why], [LINE, LINE.length, '']);
});

test('letters that were on their way when the window opened are missing in the field, and are typed again', async () => {
  for (const eats of [1, 2, 5]) { const d = desk({ at: [{ n: 30 }], eats }); const r = await put(d)({ text: LINE }); assert.equal(d.text, LINE, `${eats} lost`); assert.equal(r.typed, LINE.length); }
  const dots = desk({ at: [{ n: 6 }], eats: 1, secret: true }); const r = await put(dots, { reads: async () => ({ dots: dots.text.length }) })({ text: 'Tulip-77-x', secret: true }); assert.deepEqual([dots.text, r.typed], ['Tulip-77-x', 10]);
  // A field that cannot be read, or that holds something else in between: then the count of the helper holds, and nothing is typed a second time.
  for (const reads of [async () => null, async () => ({ value: 'something else' }), async () => { throw new Error('no answer'); }]) { const d = desk({ at: [{ n: 30 }] }); assert.equal((await put(d, { reads })({ text: LINE })).typed, LINE.length); assert.equal(d.text, LINE); }
});

test('letters of the part before, and the last ones of all, are typed again as well', async () => {
  for (const tells of [true, false]) { const d = desk({ at: [{ n: 24 }], eats: 9, tells }); const go = put(d); let typed = 0; for (const part of [LINE.slice(0, 24), LINE.slice(24)]) typed += (await go({ text: part })).typed; assert.deepEqual([d.text, typed], [LINE, LINE.length], `the helper ${tells ? 'says' : 'does not say'} it`); }
  const end = desk({ at: [{ n: LINE.length }], eats: 4, tells: true }); const go = put(end, { reads: async () => null }); let typed = 0; for (const part of [LINE, '']) typed += (await go({ text: part })).typed; assert.deepEqual([end.text, typed], [LINE, LINE.length]);
  const whole = desk({ at: [{ n: LINE.length }], tells: true }); const last = put(whole); typed = 0; for (const part of [LINE, '']) { const r = await last({ text: part }); typed += r.typed; assert.equal(r.why, ''); } assert.deepEqual([whole.text, typed, whole.backs], [LINE, LINE.length, 0], 'a window that comes after the last letter stays where it is');
});

test('when it ends early the letters that went elsewhere do not count, and without certainty nothing is typed twice', async () => {
  const d = desk({ at: [{ n: 30 }], eats: 5, tells: true, holds: true }); const r = await put(d)({ text: LINE }); assert.equal(r.typed, 25); assert.equal(d.text, LINE.slice(0, 25));
  const mute = desk({ at: [{ n: 30 }], eats: 5, holds: true }); assert.equal((await put(mute)({ text: LINE })).typed, 25, 'a helper that does not know it: the field does'); assert.equal((await put(desk({ at: [{ n: 30 }], eats: 5, holds: true }), { reads: async () => null })({ text: LINE })).typed, 30);
  const other = desk({ at: [{ n: 30 }], eats: 5, tells: true }); const q = await put(other, { reads: async () => ({ value: '+49 (170) 555' }) })({ text: LINE }); assert.equal(q.typed, 25); assert.match(q.why, /another window/); assert.equal(other.out, 30);
});

test('what is missing in the field is told from the end of what was typed', () => {
  const { missing } = typing; assert.equal(missing('Dear Ana', 'Dear Ana'), 0); assert.equal(missing('Dear A', 'Dear Ana'), 2); assert.equal(missing('old words Dear Ana', 'Dear Ana'), 0); assert.equal(missing('', 'Dear'), -1); assert.equal(missing(undefined, 'Dear'), -1); assert.equal(missing('something else', 'Dear Ana'), -1); assert.equal(missing('a\r\nb', 'a\nb'), 0); assert.equal(missing('It’s “here', 'It\'s "here is'), 3);
});

test('a window that does not go away ends it with the exact count, and nothing goes into it', async () => {
  const d = desk({ at: [{ n: 12 }], holds: true }); const r = await put(d)({ text: LINE }); assert.equal(r.typed, 12); assert.equal(d.text, LINE.slice(0, 12)); assert.match(r.why, /another window came to the front \(Mail: New message\)/); assert.equal(d.out, 12);
  const page = desk({ at: [{ n: 12, what: 'page' }], holds: true }); const p = await put(page)({ text: LINE }); assert.equal(p.typed, 12); assert.match(p.why, /something else in that window/);
});

test('after a Return the new window may be what was wanted: it is not sent away', async () => {
  const d = desk({ at: [{ n: 4 }] }); const r = await put(d)({ text: 'abc\nrest' }); assert.deepEqual([r.typed, d.backs, d.text], [4, 0, 'abc\n']); assert.match(r.why, /another window/);
  const parts = desk(); const go = put(parts); await go({ text: 'abc\n' }); parts.front = 'other'; const next = await go({ text: 'rest' }); assert.deepEqual([next.typed, parts.backs, parts.text], [0, 0, 'abc\n'], 'also when the Return ended the part before');
});

test('a stop ends the text in the middle of a part, and the person’s own change of the window is not undone', async () => {
  let halted = ''; const s = desk({ at: [{ n: 20, what: 'stop' }], onHand: () => { halted = 'stopped'; } }); const r = await put(s, { halt: () => halted })({ text: LINE }); assert.equal(r.why, 'stopped'); assert.equal(r.typed, s.out); assert.ok(s.out < 40, `${s.out} letters went out`);
  let hand = ''; const p = desk({ at: [{ n: 20, what: 'hand' }], onHand: () => { hand = 'the user took over'; } }); const q = await put(p, { halt: () => hand })({ text: LINE }); assert.deepEqual([q.why, q.typed, p.backs], ['the user took over', 20, 0]);
});

test('parts of one text go to the window of the first one, also when another came up between them', async () => {
  const d = desk(); const go = put(d); await go({ text: 'one ' }); d.front = 'other'; const r = await go({ text: 'two' }); assert.equal(d.calls[1].into, '7:1'); assert.deepEqual([d.text, r.typed, r.why], ['one two', 3, '']);
});

/** The live loop writes into the field of a made-up computer whose helper is the desk above. */
async function writes(text, o = {}, field = {}) {
  const d = desk(o); const pc = computer({ controls: [{ id: 'e1', kind: 'text field', label: 'Message', x: 200, y: 100, ...field }], focus: { id: 'e1', kind: field.secure ? 'secure text field' : 'text field', label: 'Message', ...(field.secure ? { secure: true } : {}) }, native: { type: d.type, letGo: d.letGo } });
  await pc.begin('write it'); const r = await pc.do('type', { text }); await pc.end(); return { d, r, pc };
}

test('live: the count that the AI gets is that of the letters that really went out', async () => {
  const held = await writes(LINE, { at: [{ n: 9 }], holds: true }); assert.equal(held.r.ok, false); assert.equal(held.r.typed, 9); assert.match(held.r.reason, /another window came to the front.*after 9 characters.*only what is missing/); assert.equal(held.d.out, 9, 'and nothing more was sent');
  const back = await writes(LINE, { at: [{ n: 9 }] }); assert.equal(back.r.ok, true, back.r.reason); assert.equal(back.d.text, LINE);
  const after = await writes(LINE, { at: [{ n: LINE.length }] }); assert.equal(after.r.ok, true, 'a window that comes after the last letter spoils nothing'); assert.deepEqual([after.d.text, after.d.backs], [LINE, 0]); const lost = await writes(LINE, { at: [{ n: LINE.length }], eats: 3, tells: true }); assert.equal(lost.r.ok, true, lost.r.reason); assert.equal(lost.d.text, LINE);
});

test('the native layers hand on where it goes, also with an empty text, and an older helper stays as it was', async () => {
  for (const make of [(h) => createMacNative({ helper: h }), (h) => _adapter(h, { platform: 'win32' }), (h) => _adapter(h, { platform: 'linux' })]) {
    const asked = []; const n = make({ call: async (cmd, a) => { asked.push([cmd, a]); return { ok: true }; }, letGo: () => true, on() {}, stop() {} }); await n.type({ text: '', into: '7:1', back: true }); await n.type({ text: 'x', secret: true, careful: true }); await n.type({ text: 'y' });
    const got = asked.filter(([c]) => c === 'type').map(([, a]) => a); assert.deepEqual([got[0].text, got[0].into, got[0].back], ['', '7:1', true]); assert.deepEqual([got[1].secret, got[1].careful], [true, true]); for (const k of ['into', 'back', 'secret', 'careful']) assert.ok(!(k in got[2]), k);
  }
  const old = { type: async () => ({ ok: true }) }; assert.deepEqual(await put(old)({ text: 'abc' }), { typed: 3, why: '', via: undefined });
});

test('a text that is going on is let go like a held key', async () => {
  const c = Object.assign(new EventEmitter(), { stdout: new EventEmitter(), stderr: new EventEmitter(), written: '', kill() {} }); c.stdin = { write: (x) => { c.written += x; return true; }, on() {}, end() {} };
  const h = createHelperClient({ platform: 'darwin', binPath: '/x', spawnFn: () => c }); const p = h.request('type', { text: LINE }).catch(() => {}); assert.equal(h.letGo(), true); assert.match(c.written, /"type"[^\n]*\n\n$/); h.stop(); await p;
});

// ---------------------------------------------------------------- the helper of the Mac, with made-up windows: nothing is typed
const HELPER = path.join(__dirname, '..', 'build', 'computer-helper', 'akron-computer-helper'); const version = process.platform === 'darwin' && fs.existsSync(HELPER) ? spawnSync(HELPER, ['--version'], { encoding: 'utf8' }).stdout.trim() : '0';
const newer = version.split('.').map(Number); const built = newer[0] > 1 || (newer[0] === 1 && newer[1] >= 28);
const play = (list) => spawnSync(HELPER, ['--play'], { input: `${list.map((x) => JSON.stringify({ play: 'type', ...x })).join('\n')}\n`, encoding: 'utf8', timeout: 60000 }).stdout.trim().split('\n').map((l) => JSON.parse(l));
const WAYS = { field: { keyDelayMs: 1, holdMs: 0, prose: true }, slow: { keyDelayMs: 2, holdMs: 2 }, long: { chunks: true } };

test('Mac helper: with another window, program or field in front not one stroke more goes out, and the count is right', { skip: !built }, () => {
  for (const [way, how] of Object.entries(WAYS)) {
    const [whole, win, app, quick, field, stop, soon] = play([{}, { turns: [{ after: 20, win: 2 }] }, { turns: [{ after: 20, pid: 9 }] }, { turns: [{ after: 20, front: false }] }, { fields: { 1: { w: 300, h: 30 }, 2: { w: 300, h: 30, y: 60 } }, turns: [{ after: 20, field: 2 }] }, { turns: [{ after: 20, stop: true }] }, { turns: [{ after: 20, win: 2, looks: 5 }] }].map((x) => ({ text: LINE, ...how, ...x })));
    assert.deepEqual([whole.sent, whole.left], [LINE.length, undefined], way); for (const [name, r, left] of [['window', win, 'window'], ['program', app, 'window'], ['front', quick, 'window'], ['field', field, 'field'], ['stop', stop, 'stop']]) { assert.equal(r.left, left, `${way}, ${name}`); assert.ok(r.sent >= 20 && r.sent < 20 + 17, `${way}, ${name}: ${r.sent}`); assert.ok(r.down < whole.down, `${way}, ${name}: ${r.down} strokes`); }
    assert.deepEqual([soon.sent, soon.left], [LINE.length, undefined], `${way}: windows that change places for a moment`);
  }
});

test('Mac helper: a password goes only into a field for one, and a code goes on from box to box', { skip: !built }, () => {
  const box = (n, o = {}) => ({ role: 'AXTextField', x: 100 + 50 * n, y: 100, w: 40, h: 48, ...o }); const boxes = Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [n, box(n)])); const steps = [2, 3, 4, 5, 6].map((n) => ({ after: n - 1, field: n })); const S1 = { secret: true, text: 'Tulip-77-x', ...WAYS.slow };
  const [none, good, lost, code, search, list, tab] = play([{ ...S1, fields: { 1: { secret: false, w: 300, h: 30 } } }, { ...S1, fields: { 1: { secret: true, w: 300, h: 30 } } }, { ...S1, fields: { 1: { secret: true, w: 300, h: 30 }, 2: { w: 300, h: 30, y: 60 } }, turns: [{ after: 4, field: 2 }] },
    { text: '482913', ...WAYS.slow, careful: true, fields: boxes, turns: steps }, { text: LINE, ...WAYS.slow, fields: { 1: { role: 'AXTextField', w: 300, h: 30 }, 2: { role: 'AXButton', y: 300, w: 90, h: 30 } }, turns: [{ after: 10, field: 2 }] }, { text: LINE, ...WAYS.slow, fields: { 1: { role: 'AXTextField', w: 300, h: 30 }, 2: { role: 'AXRow', y: 40, w: 300, h: 20 } }, turns: [{ after: 10, field: 2 }] }, { text: 'Ana\tBerlin', ...WAYS.slow, fields: { 1: { w: 300, h: 30 }, 2: { w: 300, h: 30, y: 60 } }, turns: [{ after: 4, field: 2 }] }]);
  assert.deepEqual([none.left, none.sent, none.down], ['field', 0, 0]); assert.deepEqual([good.left, good.sent], [undefined, 10]); assert.deepEqual([lost.left, lost.sent], ['field', 4]); assert.deepEqual([code.left, code.sent], [undefined, 6]); assert.deepEqual([search.left, search.sent], ['field', 10], 'a button has the keyboard'); assert.deepEqual([list.left, list.sent], [undefined, LINE.length], 'the list of a field'); assert.deepEqual([tab.left, tab.sent], [undefined, 10]);
});

test('Mac helper: a slow program never has more than a few letters waiting, and those that did not arrive are told', { skip: !built }, () => {
  const text = `${LINE} ${LINE} ${LINE}`; const fields = { 1: { w: 300, h: 30 } };
  for (const [way, how, most] of [['field', WAYS.field, 21], ['slow', WAYS.slow, 21], ['long', WAYS.long, 18], ['careful', { ...WAYS.slow, careful: true }, 1]]) {
    const [whole, cut] = play([{ text, fields, takes: true, ...how }, { text, fields, takes: true, ...how, turns: [{ after: 40, win: 2 }] }]); assert.deepEqual([whole.sent, whole.left], [text.length, undefined], way);
    assert.equal(cut.left, 'window', way); assert.equal(cut.took, 40); assert.ok(cut.sent - 40 <= most, `${way}: ${cut.sent - 40} letters were on their way`); assert.equal(cut.sent - (cut.stray || 0), 40, `${way}: ${cut.sent} sent, ${cut.stray} astray`);
  }
  const [secret] = play([{ text: 'Tulip-77-x', secret: true, ...WAYS.slow, fields: { 1: { secret: true, w: 300, h: 30 } }, takes: true, turns: [{ after: 4, win: 2 }] }]); assert.deepEqual([secret.left, secret.sent, secret.stray], ['window', 4, 0], 'of a password not one');
});

// ---------------------------------------------------------------- the helper of Windows is built there; what must stand in it is looked at here
test('Windows helper: it is looked before every stroke, and a paste does not go into another window', () => {
  const cs = fs.readFileSync(path.join(__dirname, '..', 'native', 'computer-helper-win', 'AkronWinHelper.cs'), 'utf8'); const part = (from, to) => { const i = cs.indexOf(from); assert.ok(i > 0, from); return cs.slice(i, cs.indexOf(to, i)); };
  const chunks = part('static Dictionary<string, object> TypeChunks(', '\n  }\n'); assert.equal(chunks.split('Press(').length - 1, chunks.split('stay.GoesOn()').length - 1); const text = part('static Dictionary<string, object> TypeText(', 'static Dictionary<string, object> PasteText('); assert.ok(text.indexOf('stay.GoesOn()') < text.indexOf('Press(d, u)')); assert.ok(text.indexOf('stay.Begin(r)') < text.indexOf('Insert(s)'));
  const paste = part('static Dictionary<string, object> PasteText(', '\n  }\n'); assert.match(paste, /GetForegroundWindow\(\) != front[^\n]*"why", "window"/);
});
