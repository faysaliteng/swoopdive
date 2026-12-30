'use strict';
require('./helpers/seal');
/** Windows, from issue 1: an app that shows no window of its own is waited for, and Escape twice did not end that wait; and the sample job asked for an app that Windows does not have. */
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const os = require('os'); const path = require('path');
const { createStore } = require('../app/lib/store'); const { createService } = require('../app/lib/service');
const rest = (ms) => new Promise((r) => { setTimeout(r, ms); }); const cipher = { encrypt: (s) => Buffer.from(s).toString('hex'), decrypt: (s) => Buffer.from(s, 'hex').toString() };
const says = (text) => ({ content: [{ type: 'text', text }] });

/** The app with a computer on which "open" takes `openMs`. */
function desk(platform, openMs) {
  const dir = fs.mkdtempSync(path.join(os.homedir(), 'stops-')); const x = { events: [], calls: [], emit: null }; const store = createStore({ dir, cipher }); store.set({ backend: 'claude' });
  const core = { secrets: require('../src/secrets'), sending: require('../src/sending'), memory: require('../src/memory'), skills: require('../src/skills'), corrections: require('../src/corrections'), files: require('../src/files'), gate: { isBrowser: () => false }, createAgent: (o) => { x.emit = o.emit; return { native: {}, close: async () => {}, hold: async () => true }; }, createClaudeDriver: () => ({ installed: () => true, here: () => true, warm() {}, close() {}, busy: () => false, stop: () => false }) };
  const tools = { createBadge: () => ({ hide() {} }), createSign: () => ({ hud: {} }), askWithDialog: async () => false, createSwoopDiveTools: (o) => { o.createAgent({ emit() {} }); return { hold: async () => true, close: async () => {}, call: async (name, a = {}) => { x.calls.push([name, a.action, a.app || a.text]); if (a.action === 'open') await rest(openMs); return says('Picture 1, 100×100 pixels.'); } }; } };
  x.service = createService({ core, tools, store, cipher: null, dir, platform, browserMs: 20, installed: async () => true, emit: (e) => x.events.push({ ...e, at: Date.now() }), access: { list: () => [], open() {} }, entry: { command: 'c', args: [], env: {} }, claudeFile: path.join(dir, 'c.json') });
  x.ended = async (ms) => { for (const t = Date.now(); Date.now() - t < ms;) { const e = x.events.find((y) => y.kind === 'ended'); if (e) return e; await rest(3); } return null; }; return x;
}
const opening = async (x) => { const r = await x.service.say('open Quiet Thing, type "Hello"'); assert.ok(r.ok && r.quick, JSON.stringify(r)); for (let i = 0; i < 300 && !x.calls.some((c) => c[1] === 'open'); i++) await rest(3); return Date.now(); };

for (const [name, press] of [['Escape twice', (x) => x.emit({ kind: 'ended', status: 'stopped', message: 'Stopped (esc2).' })], ['the button Stop', (x) => x.service.stop()]]) {
  test(`Windows: ${name} ends a simple command at once, also while an app is still being opened`, async () => {
    const x = desk('win32', 1500); const t0 = await opening(x); press(x); const e = await x.ended(1200); assert.ok(e, 'it still waited for the app'); assert.strictEqual(e.status, 'stopped'); assert.ok(e.at - t0 < 300, `${e.at - t0} ms`);
    await rest(1700); assert.ok(!x.calls.some((c) => c[1] === 'type'), 'nothing is typed after it'); assert.strictEqual(x.events.filter((y) => y.kind === 'ended').length, 1); assert.ok(!x.service.busy());
    x.events.length = 0; x.calls.length = 0; const r = await x.service.say('type "again"'); assert.ok(r.ok); assert.strictEqual((await x.ended(1000)).status, 'done', 'the next job runs');
  });
}
test('Windows: a simple command that nobody stops still does all its steps', async () => { const x = desk('win32', 30); await opening(x); assert.strictEqual((await x.ended(2000)).status, 'done'); assert.deepStrictEqual(x.calls.filter((c) => c[0] === 'swoopdive_step').map((c) => c[1]), ['open', 'type']); });
test('the sample jobs name an app that the system has', () => { const line = fs.readFileSync(path.join(__dirname, '../app/ui/app.js'), 'utf8').split('\n').find((l) => l.startsWith('const NOTES =')); for (const [cls, app] of [['win32', 'Notepad'], ['linux', 'Text Editor'], ['mac', 'Notes']]) { const document = { documentElement: { classList: { contains: (c) => c === cls } } }; assert.strictEqual(new Function('document', `${line}\nreturn NOTES;`)(document), app); } }); // eslint-disable-line no-new-func
