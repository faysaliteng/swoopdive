'use strict';
// What the window and the bar show of the microphone. The pieces of code are taken out of the pages and run with a made-up page: no window is opened.
require('./helpers/seal'); const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const path = require('path');
const at = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8'); const APP = at('app', 'ui', 'app.js'); const BOX = at('app', 'ui', 'box.js'); const MAIN = at('app', 'main.js'); const rest = (ms = 0) => new Promise((r) => { setTimeout(r, ms); });
const part = (js, a, b) => { const i = js.indexOf(a); assert.ok(i >= 0, a); const j = js.indexOf(b, i); assert.ok(j > i, b); return js.slice(i, j); };

test('the bar says “I hear you again” only when that is so', () => {
  const box = () => { const told = []; const el = () => ({ hidden: true, textContent: '', disabled: false, classList: { toggle() {} } }); const all = {}; const deaf = new Function('$', 'told', 'air', `${part(BOX, "let dumb = ''; function deaf(e)", '\nlet glance')}; return deaf;`)((id) => (all[id] = all[id] || el()), (t) => { if (t) told.push(t); }, { say() {} }); return { deaf, told, all }; };
  const on = { on: true, text: 'I cannot hear you.', button: 'Unmute it' }; let b = box(); b.deaf(on); assert.equal(b.all.deaf.hidden, false); b.deaf({ on: false }); assert.equal(b.all.deaf.hidden, true); assert.deepEqual(b.told, [], 'put away, or the voice was turned off'); b.deaf({ on: false }); assert.deepEqual(b.told, []);
  b = box(); b.deaf(on); b.deaf({ on: false }); b.deaf({ on: false, works: true }); assert.deepEqual(b.told, ['I hear you again.']); b = box(); b.deaf(on); b.deaf({ on: false, works: true }); assert.deepEqual(b.told, ['I hear you again.']);
});

/** The list of microphones of the page, with a made-up select. */
function list({ settings = {}, names = [], page = 'look', opened = '' } = {}) {
  const x = { asked: 0, drawn: 0, settings, names, page, opened }; const pick = { value: '', all: [], replaceChildren(...l) { x.drawn++; this.all = l; } }; const look = { get hidden() { return x.page !== 'look'; } };
  const code = part(APP, '/** The list on the page of the voice', "$('micName').addEventListener"); x.f = new Function('$', 'el', 'api', 'world', `let S = { get settings() { return world.settings; } }; let micNow = ''; let stream = null; ${code}; return { drawMics: () => { stream = world.opened ? {} : null; micNow = world.opened; drawMics(); }, micList, elsewhere };`)((id) => ({ micName: pick, look }[id]), (_t, p) => p, { call: async (op) => { assert.equal(op, 'micAll'); x.asked++; return { names: x.names }; } }, x);
  x.see = () => pick.all.map((o) => o.textContent); x.pick = pick; return x;
}
test('the list of microphones is there before one was ever opened, with the one that is chosen', async () => {
  assert.match(at('app', 'ui', 'index.html'), /<select id="micName"><option value="">The one of this computer<\/option><\/select>/); assert.match(part(APP, 'function drawVoice(s, v)', '\n}\n'), /drawMics\(\)/);
  let l = list({ settings: { micName: 'Yeti' }, names: [] }); l.f.drawMics(); assert.deepEqual(l.see(), ['The one of this computer', 'Yeti'], 'nobody knows yet whether it is here'); assert.equal(l.pick.value, 'Yeti'); await rest(); assert.equal(l.asked, 1);
  l = list({ settings: { micName: 'Yeti' }, names: ['Built-in Microphone', 'Headset'] }); l.f.drawMics(); await rest(); assert.deepEqual(l.see(), ['The one of this computer', 'Built-in Microphone', 'Headset', 'Yeti (not here now)']); l.f.drawMics(); await rest(); assert.equal(l.asked, 1, 'asked once'); const n = l.drawn; l.f.drawMics(); assert.equal(l.drawn, n, 'a list that somebody has open is not drawn anew for nothing');
  l.settings = { micName: 'Headset' }; l.f.drawMics(); assert.equal(l.pick.value, 'Headset', 'chosen by a sentence'); assert.deepEqual(l.see(), ['The one of this computer', 'Built-in Microphone', 'Headset']); l.settings = {}; l.opened = 'Headset'; l.f.drawMics(); assert.equal(l.see()[0], 'The one of this computer (Headset)');
  l.opened = ''; l.settings = {}; l.f.drawMics(); l.f.elsewhere('Webcam', ['Webcam', 'Headset']); assert.deepEqual(l.see(), ['The one of this computer (Webcam)', 'Webcam', 'Headset'], 'on Linux the app opens it, not the window');
  l = list({ page: 'job', names: ['Headset'] }); l.f.drawMics(); await rest(); assert.equal(l.asked, 0, 'nobody looks at it: the helper is not started for that');
});
test('the window says which one is open before the first sound of it arrives', () => { const f = part(APP, 'async function mic(on', '\n}\n'); const open = f.indexOf("api.call('micOpen'"); assert.ok(open > 0 && open < f.indexOf('sound.from.connect(sound.node)')); assert.ok(f.indexOf("api.call('micNames'") > open); });
test('the program gives the list, and the names come from the computer where no microphone is open', async () => {
  assert.match(MAIN, /micAll: async \(\) => \(\{ names: await care\.list\(\) \}\)/); const { createMicCare } = require('../app/lib/mic-care'); const ask = (platform, mics) => createMicCare({ platform, native: async (x) => (x.do === 'mics' ? { ok: true, mics } : { ok: true }), wanted: () => false, chosen: () => '' });
  const win = ask('win32', [{ id: 1, name: 'Microphone (USB)', state: 'on', usual: true }, { id: 2, name: 'Old', state: 'off' }, { id: 3, name: 'Jack', state: 'unplugged' }, { id: 4, name: 'Stereo Mix (Realtek)', state: 'on' }, { id: 5, name: 'Webcam', state: 'on' }]); assert.deepEqual(await win.list(), ['Microphone (USB)', 'Webcam']); assert.equal((await win.want('next')).why, 'I take “Webcam” from now on, as soon as I listen.'); assert.match((await win.want('use', 'usb')).why, /“Microphone \(USB\)” from now on/);
  const mac = ask('darwin', [{ id: 'a', name: 'MacBook Pro Microphone', usual: true }, { id: 'b', name: 'Yeti' }]); assert.deepEqual(await mac.list(), ['MacBook Pro Microphone', 'Yeti']); mac.names(['Yeti']); assert.deepEqual(await mac.list(), ['Yeti'], 'the window knows better');
  const old = createMicCare({ platform: 'darwin', native: async () => ({ ok: false, error: 'line' }), wanted: () => false }); assert.deepEqual(await old.list(), []); assert.match((await old.want('next')).error, /I know of no other/);
});
test('the helpers tell what the program asks them for', () => { assert.match(at('native', 'computer-helper-win', 'AkronWinHelper.cs'), /"usual", u != null && u\.Id == e\.Id, "form", e\.Form/); assert.match(at('native', 'computer-helper-mac', 'Line.swift'), /case "mics": return Line\.one\.mics\(\)/); });
