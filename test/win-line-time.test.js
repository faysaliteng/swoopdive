'use strict';
// Windows: the page with the switch for the microphone takes ten seconds and more to open on a slow PC. The helper is not cut off before, and what it could not turn on is said by its name. The helper and the clock are made up.
require('./helpers/seal'); const test = require('node:test'); const assert = require('node:assert'); const { EventEmitter } = require('events');
const { createWinNative } = require('../src/native'); const { createCallLine } = require('../app/lib/call-line'); const { createMicCare } = require('../app/lib/mic-care');

function pc(t, { ms, answer, off = () => ['desktop'] }) {
  t.mock.timers.enable({ apis: ['setTimeout'] }); const x = { killed: 0, starts: 0, asked: [] };
  const spawnFn = () => { x.starts++; const c = new EventEmitter(); c.stdout = new EventEmitter(); c.stderr = new EventEmitter(); c.stdin = new EventEmitter(); c.kill = () => { x.killed++; }; c.stdin.end = () => {}; c.stdin.write = (l) => { if (!l.trim()) return; const m = JSON.parse(l); x.asked.push(m.do); const a = m.do === 'mics' ? { ok: true, mics: [], off: off() } : m.do === 'state' ? { ok: true } : answer; setTimeout(() => c.stdout.emit('data', `${JSON.stringify({ ...a, id: m.id })}\n`), !x.stuck && ['mics', 'state'].includes(m.do) ? 5 : ms); }; return c; };
  const native = createWinNative({ spawnFn, scriptPath: 'x.ps1' }); x.line = createCallLine({ native: () => native }); x.pass = async (n) => { for (let i = 0; i < n; i += 100) { await new Promise((r) => { setImmediate(r); }); t.mock.timers.tick(100); } await new Promise((r) => { setImmediate(r); }); }; return x;
}
const over = async (x, p, n) => { let r; let done = false; p.then((v) => { r = v; done = true; }); await x.pass(n); return done ? r : 'still waits'; };

test('a page that opens slowly, and a microphone that is switched on slowly, are waited for', async (t) => {
  const x = pc(t, { ms: 20000, answer: { ok: true, done: ['a'], left: [] } }); await over(x, x.line.mics({ do: 'mics' }), 300); const r = await over(x, x.line.mics({ do: 'flip' }), 21000); assert.equal(r.ok, true, JSON.stringify(r)); assert.deepEqual([x.killed, x.starts], [0, 1]);
  t.mock.timers.reset(); const y = pc(t, { ms: 9000, answer: { ok: true } }); await over(y, y.line.mics({ do: 'mics' }), 300); assert.equal((await over(y, y.line.mics({ do: 'mend', mic: 'a' }), 10000)).ok, true); assert.equal(y.killed, 0);
});
test('a helper that hangs is given up all the same, and a look is not waited for that long', async (t) => {
  const x = pc(t, { ms: 9e6, answer: { ok: true } }); await over(x, x.line.mics({ do: 'mics' }), 300); const r = await over(x, x.line.mics({ do: 'flip' }), 61000); assert.equal(r.ok, false); assert.match(r.error, /timed out/); assert.ok(x.killed);
  await over(x, x.line.mics({ do: 'mics' }), 300); x.stuck = true; const s = await over(x, x.line.mics({ do: 'state' }), 6000); assert.equal(s.ok, false, JSON.stringify(s));
});
test('the switch that Windows did not turn on is named, and the page is open', async (t) => {
  const x = pc(t, { ms: 1000, answer: { ok: false, done: [], left: ['Let desktop apps access your microphone'] } }); let pages = 0; const care = createMicCare({ platform: 'win32', native: (a) => x.line.mics(a), allowed: () => 'denied', settings: () => { pages++; }, every: 1e6 }); t.after(() => care.close());
  care.failed({ why: 'off' }); await x.pass(300); const r = await over(x, care.fix(), 4000); assert.equal(r.ok, false); assert.match(r.error, /“Let desktop apps access your microphone”/); assert.equal(pages, 1);
});
test('a switch that is on after all, though the answer was lost, counts as on', async (t) => {
  let on = false; const x = pc(t, { ms: 9e6, answer: { ok: true }, off: () => (on ? [] : ['desktop']) }); let pages = 0; const care = createMicCare({ platform: 'win32', native: (a) => x.line.mics(a), allowed: () => 'granted', wanted: () => false, settings: () => { pages++; }, every: 1e6 }); t.after(() => care.close());
  care.failed({ why: 'off' }); await x.pass(300); const p = care.fix(); await x.pass(300); on = true; const r = await over(x, p, 62000); assert.equal(r.ok, true, JSON.stringify(r)); assert.match(r.why, /Windows lets me use the microphone now/); assert.equal(pages, 0);
});
