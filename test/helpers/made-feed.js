'use strict';
/** A made-up page that one can write on, and the app with a made-up AI before it: the talk, its rules, the driver and the hands are the real ones. No network, no window, no sound. */
require('./seal');
const test = require('node:test'); const assert = require('node:assert'); const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const core = require('../..'); const mcp = require('../../src/mcp'); const { createService } = require('../../app/lib/service'); const { createStore } = require('../../app/lib/store');
const W = require('./world'); const { B, T, sleep } = W; const { screen } = W();
const box = (label, value, x, y, o = {}) => ({ kind: o.kind || 'text area', label, x, y, value, page: true, ...o }); const btn = (l, x, y) => B(l, x, y, { page: true });
/** `layout(s)`: what stands on the page; `press(label, s)`: what a click does; s.key: the field that has the keyboard. */
function site(state, layout, press) {
  const w = screen([]); w.s = state; const draw = () => { const items = layout(state); const f = items.find((i) => i.focused); w.focus = f ? { kind: f.kind, label: f.label, value: f.value, frame: { x: f.x - 40, y: f.y - 12, w: 80, h: 24 } } : null; w.set(items); };
  w.onDid = (k, hit, o) => { if (k === 'click' && hit) press(hit.label, state); else if (k === 'type' && state.key) state[state.key] = (state[state.key] || '') + String(o.text); draw(); }; draw(); return w;
}
const sse = (s) => new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: s } }] })}\n\ndata: [DONE]\n\n`, { headers: { 'content-type': 'text/event-stream' } });
const tidy = []; test.after(() => { for (const d of tidy) fs.rmSync(d, { recursive: true, force: true }); });
/** `ai(words, n)` gets the newest message and the number of the question, and answers with lines. */
async function talk(t, w, ai, { sends = 'auto', dir = fs.mkdtempSync(path.join(os.tmpdir(), 'doubt-')), history = true } = {}) {
  tidy.push(dir); const store = createStore({ dir, cipher: { encrypt: (s) => s, decrypt: (s) => s } }); store.set({ sends, history, approvals: 'task', talks: 'off', services: [{ id: 'made', url: 'https://ai.example.org/v1', model: 'm', format: 'openai', sees: false }], service: 'made' }); store.setKey('service:made', 'svc_0123456789'); store.set({ backend: 'service' });
  const me = { heard: [], events: [], n: 0, system: '' }; const was = global.fetch; global.fetch = async (u, q) => { assert.match(String(u), /ai\.example\.org/); const all = JSON.parse(q.body).messages; const text = (c) => (typeof c === 'string' ? c : c.map((x) => x.text || '').join('\n')); const words = text(all[all.length - 1].content); if (/^The talk, oldest first:/.test(words)) return sse('nothing'); me.heard.push(words); return sse(`${await ai(words, ++me.n)}\n`); };
  const badge = { pointer() {}, move() {}, pulse() {}, show() {}, hide() {}, dim() {}, click() {}, pid: async () => 777, drawn: () => [] };
  const s = createService({ core, tools: { createBadge: () => badge, createSign: () => ({ hud: {} }), askWithDialog: async () => false, createSwoopDiveTools: (o) => mcp.createSwoopDiveTools({ ...o, badge, agentOptions: { ...(o.agentOptions || {}), ...w.parts } }) }, store, cipher: null, dir, platform: 'darwin', installed: async () => false, emit: (e) => me.events.push(e), access: { list: () => [], open() {} }, entry: { command: '/usr/bin/true', args: [], env: {} }, claudeFile: path.join(dir, 'c.json'), ears: { able: () => false, start: async () => ({ ok: false }), close() {} }, agentOptions: w.parts });
  t.after(() => { global.fetch = was; try { s.close(); } catch (_) {} });
  me.say = async (words) => { me.heard.length = 0; me.events.length = 0; const r = await s.say(words, { spoken: true }); assert.ok(r.ok, r.error); for (const t0 = Date.now(); s.busy(); await sleep(5)) assert.ok(Date.now() - t0 < 20000, `${words}: it does not end`); const end = me.events.filter((e) => e.kind === 'ended').pop() || {}; return { status: end.status, message: end.message, asked: me.heard.length, heard: [...me.heard] }; };
  me.dir = dir; me.store = store; me.state = () => s.call('state'); me.run = async (x) => { const r = await s.run(x); assert.ok(r.ok !== false, r.error); while (s.busy()) await sleep(5); return r; }; me.quit = () => s.close(); return me;
}
const FERRY = 'The ferry on the lake runs again from Monday.';
/** A feed with a place to write, and a button for a picture beside it. */
const feed = ({ mode = 'ok', name = 'Post', kind = 'text area' } = {}) => site({ open: false, text: '', out: [], key: '', err: false }, (s) => (s.open ? [T('Create', 400, 20), box('What is new?', s.text, 400, 140, { focused: true, kind }), btn(name, 500, 200), btn('Add photo', 300, 200), ...(s.err ? [T('Your post could not be shared. Try again.', 400, 330)] : [])] : [T('Feed', 400, 20), btn('New post', 100, 60), ...s.out.map((p, i) => T(`You: ${p}`, 400, 200 + 40 * i))]),
  (l, s) => { if (l === 'New post') { s.open = true; s.key = 'text'; } else if (l === name && s.text) { if (mode === 'ok') { s.out.push(s.text); s.text = ''; s.open = false; s.key = ''; } else if (mode === 'error') s.err = true; } });
module.exports = { site, talk, feed, box, btn, T, FERRY };
