'use strict';
// Linux, the app in Rust: the microphone comes from the sound server through Rust (tiny/js/linux.js), and from the page only when that does not work. No microphone is opened here: Rust is made up.
const test = require('node:test'); const assert = require('assert'); const path = require('path'); const js = path.join(__dirname, '..', 'tiny', 'js');
function made() {
  const ears = new Map(); const asked = []; const wants = []; const opened = []; let answer = () => ({ ok: true });
  const bridge = { oops: (e) => { throw e; }, on: (k, f) => { ears.set(k, f); }, go: async (op, a) => { asked.push([op, a.n]); if (a.want !== undefined) wants.push(a.want); return { v: op === 'app.log' ? {} : await answer(op, a) }; } };
  require.cache[path.join(js, 'bridge.js')] = { id: 'bridge', filename: path.join(js, 'bridge.js'), loaded: true, exports: bridge }; delete require.cache[path.join(js, 'linux.js')];
  const heard = []; const failed = []; const page = []; const all = require(path.join(js, 'linux.js'))({ entry: 1 }); const switched = all.microphone({ hear: (x) => heard.push([...x]), failed: (e) => failed.push(e), opened: (e) => opened.push([e, heard.length]), page: (on) => { page.push(on); return 'the page says when'; } });
  const say = (e, x) => ears.get('mic')({ k: 'mic', ...e }, x && new Uint8Array(new Uint8Array([9, ...new Uint8Array(new Float32Array(x).buffer)]).buffer, 1)); return { all, wants, opened, switched, say, heard, failed, page, asked, answers: (f) => { answer = f; } };
}
const soon = () => new Promise((r) => { setImmediate(r); });

test('it is opened and closed as often as somebody wants, and what is said arrives only in between', async () => {
  const m = made(); m.say({ kind: 'sound' }, [1]); for (let i = 1; i < 4; i++) { assert.strictEqual(m.switched(true), null); await soon(); m.say({ kind: 'sound' }, [0.5, i]); await m.switched(false); m.say({ kind: 'sound' }, [7]); }
  assert.deepStrictEqual(m.heard, [[0.5, 1], [0.5, 2], [0.5, 3]]); assert.deepStrictEqual(m.asked, [['sound.mic', 1], ['sound.mic-stop', 2], ['sound.mic', 3], ['sound.mic-stop', 4], ['sound.mic', 5], ['sound.mic-stop', 6]]); assert.deepStrictEqual([m.failed, m.page], [[], []]);
});

test('no microphone, and one that is unplugged, are said in the words of the page', async () => {
  const m = made(); m.answers(() => ({ ok: false, none: true, error: 'no microphone' })); m.switched(true); await soon(); assert.deepStrictEqual(m.failed, ['This computer has no microphone.']); m.answers(() => ({ ok: true })); m.switched(true); await soon(); m.say({ kind: 'over', why: 'x', detail: 'y' }); m.say({ kind: 'sound' }, [1]);
  assert.deepStrictEqual([m.failed[1], m.heard, m.page], ['The microphone was unplugged.', [], []]); const { readFileSync } = require('fs'); const ui = readFileSync(path.join(__dirname, '..', 'app', 'ui', 'app.js'), 'utf8'); for (const t of m.failed) assert.ok(ui.includes(`'${t}'`), t);
});

test('without a sound server that answers the page opens it, and closes it; an answer that comes too late opens nothing', async () => {
  const m = made(); m.answers(() => ({ ok: false, none: false, error: 'neither' })); m.switched(true); await soon(); assert.deepStrictEqual(m.page, [true]); assert.strictEqual(m.switched(false), 'the page says when'); assert.deepStrictEqual(m.page, [true, false]);
  let late; m.answers((op) => (op === 'sound.mic' ? new Promise((r) => { late = r; }) : { ok: true })); m.switched(true); await soon(); m.switched(false); late({ ok: false, error: 'neither' }); await soon(); assert.deepStrictEqual([m.page, m.failed], [[true, false], []]);
});

test('the one that the user has chosen is asked for, and which one is open is told before its first sound', async () => {
  const m = made(); m.switched(true, 'Headset Mono'); await soon(); m.say({ kind: 'open', name: 'Headset Mono', id: 'alsa_input.usb', other: '', names: ['Built-in Audio', 'Headset Mono'] }); m.say({ kind: 'sound' }, [0.5]); await m.switched(false); m.switched(true); await soon(); assert.deepStrictEqual(m.wants, ['Headset Mono', '']);
  assert.deepStrictEqual(m.opened, [[{ name: 'Headset Mono', id: 'alsa_input.usb', other: '', names: ['Built-in Audio', 'Headset Mono'] }, 0]]); await m.switched(false); m.say({ kind: 'open', name: 'x', id: 'x', other: '', names: [] }); assert.strictEqual(m.opened.length, 1, 'nothing that comes after the end');
  m.answers(() => ({ ok: true, mics: [{ id: 'a', name: 'Built-in Audio', usual: true }] })); assert.deepStrictEqual(await m.all.mics(), { ok: true, mics: [{ id: 'a', name: 'Built-in Audio', usual: true }] }); m.answers(() => { throw new Error('gone'); }); assert.strictEqual((await m.all.mics()).ok, false);
});

test('the program passes the wish on, tells its own care and the window what is open, and asks Rust for the names', async () => {
  const main = require('fs').readFileSync(path.join(__dirname, '..', 'app', 'main.js'), 'utf8'); assert.match(main, /own\(on, store\.settings\(\)\.micName\)/); assert.match(main, /opened: \(p\) => \{ if \(care\) care\.opened\(p\);[^}]*kind: 'mic_names'/); assert.match(main, /x\.do === 'mics' && linux && linux\.mics \? linux\.mics\(\)/);
  const { createMicCare } = require('../app/lib/mic-care'); const ran = []; const said = []; let wish = ''; const care = createMicCare({ platform: 'linux', native: async () => ({ ok: true, mics: [{ id: 'a', name: 'Built-in Audio', usual: true }, { id: 'b', name: 'Headset Mono' }] }), chosen: () => wish, choose: async (n) => { wish = n; return { ok: true }; }, wanted: () => false, emit: (e) => said.push(e), run: async (f, a) => { ran.push(a); return a[0] === 'get-source-mute' ? 'Mute: no' : 'Volume: 90%'; }, every: 1e6 });
  assert.deepStrictEqual(await care.list(), ['Built-in Audio', 'Headset Mono']); assert.match((await care.want('next')).why, /“Headset Mono” from now on/); assert.strictEqual(wish, 'Headset Mono'); assert.match((await care.want('next')).why, /“Built-in Audio” from now on/);
  care.opened({ name: 'Headset Mono', id: 'alsa_input.usb', other: 'chosen', names: ['Built-in Audio', 'Headset Mono'] }); assert.match(said.at(-1).text, /I listen through “Headset Mono”, because the microphone that you have chosen is not here/); await care.fix(); assert.ok(ran.some((a) => a.includes('alsa_input.usb')) && !ran.some((a) => a.includes('@DEFAULT_SOURCE@')), JSON.stringify(ran)); care.close();
});
