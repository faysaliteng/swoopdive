'use strict';
require('./helpers/seal');
/** The person's Stop: the job is over at once, whatever is under way (an answer of the AI, a text, a wait, a screen that takes seconds to read because its program is busy), nothing comes after it, and the next job is not disturbed. */
const test = require('node:test'); const assert = require('node:assert');
const W = require('./helpers/world'); const { B, T, sleep } = W; const k = W(); const SLOW = 3000; const SOON = 700; // a slow test machine needs a moment itself; before, it was as long as the screen or the AI took
const put = (c, t, stop) => c.enqueue(Buffer.from(`data: ${JSON.stringify({ choices: [{ delta: { content: t }, ...(stop ? { finish_reason: 'stop' } : {}) }] })}\n\n`));

function desk(answers) {
  const w = k.screen([B('New', 100, 100), T('Text editor', 300, 50)]); w.onDid = () => w.touch(); const x = { w, n: 0, slow: 0, ev: [], cut: 0 }; const see = w.parts.engine.see; w.parts.engine.see = async (...a) => { if (x.slow) await sleep(x.slow); return see(...a); };
  let left = ''; w.parts.native.letGo = () => { left = 'stop'; return true; }; w.parts.native.type = async (o) => { left = ''; w.did.push(['type', '', o, Date.now()]); w.touch(); const all = String(o.text || '').length; let sent = 0; while (sent < all && !left) { await sleep(10); sent++; } x.cut = sent; return { ok: true, sent, ...(left ? { left } : {}) }; };
  x.d = k.createChatDriver({ baseUrl: 'https://ai.example.org/v1', apiKey: 'svc_0123456789', model: 'm', tools: () => w.tools, hands: 'lines', retryMs: 1, fetchFn: async () => new Response(new ReadableStream({ async start(c) { const a = answers[Math.min(x.n++, answers.length - 1)]; try { for (const p of a) { if (typeof p === 'number') await sleep(p); else put(c, p); } put(c, '', true); c.close(); } catch (_) {} } }), { headers: { 'content-type': 'text/event-stream' } }) });
  x.run = (task) => x.d.run({ task, onEvent: (e) => x.ev.push({ at: Date.now(), task, ...e }) }); return x;
}
const until = async (f, ms = 8000) => { for (const t = Date.now(); !f() && Date.now() - t < ms;) await sleep(5); assert.ok(f(), 'it came to that point'); };
const LONG = Array.from({ length: 40 }, (_, i) => `tree${i} = make`).join(' ');
const WHEN = [
  ['while the AI thinks', [['click Text editor\n'], [SLOW, 'done x\n']], (x) => x.n >= 2],
  ['while a text is typed', [['click Text editor\n'], [`type ${LONG}\n`], ['done x\n']], (x) => x.w.did.some((d) => d[0] === 'type')],
  ['while it waits', [['click Text editor\n'], ['wait 6\n'], ['done x\n']], (x) => x.n >= 2 && x.w.did.length >= 1],
  ['right after a click', [['click Text editor\n'], ['click New\n'], ['done x\n']], (x) => x.w.did.length >= 2],
];

for (const [name, answers, when] of WHEN) test(`stop: at once ${name}, also when the screen takes seconds to read, and nothing is done or told after it`, async () => {
  const x = desk(answers); const job = x.run('write it'); await until(() => when(x)); x.slow = SLOW; await sleep(60); const t0 = Date.now(); assert.ok(x.d.stop()); const out = await job; const ms = Date.now() - t0;
  assert.strictEqual(out.status, 'stopped'); assert.ok(ms < SOON, `${ms} ms`); const end = x.ev.findIndex((e) => e.kind === 'ended'); assert.strictEqual(x.ev[end].message, 'You stopped it.'); const did = x.w.did.length;
  await sleep(400); assert.strictEqual(x.w.did.length, did, 'nothing is done any more'); assert.deepStrictEqual(x.ev.slice(end + 1).map((e) => e.kind), [], 'nothing is told any more'); if (name.includes('typed')) assert.ok(x.cut < 60, `the text ends where it is: ${x.cut} letters`); x.slow = 0; await x.w.tools.close();
});

test('stop: a new order right after it waits until the old one has run out, and is carried out whole', async () => {
  const x = desk([['click Text editor\n'], [400, 'click New\n'], ['click New\n'], ['done New | It is done.\n']]); const first = x.run('one'); await until(() => x.n >= 2); x.slow = 600; await sleep(60); x.d.stop(); assert.strictEqual((await first).status, 'stopped'); const did = x.w.did.length;
  x.slow = 0; const out = await x.run('two'); assert.strictEqual(out.status, 'done', JSON.stringify(out)); assert.deepStrictEqual(x.w.did.slice(did).map((d) => d[1]), ['New']); const later = x.ev.filter((e) => e.kind === 'ended'); assert.deepStrictEqual(later.map((e) => [e.task, e.status]), [['one', 'stopped'], ['two', 'done']]); await x.w.tools.close();
});

test('stop: the engine itself says at once that it is over, once, and takes the next job only when the old one has run out', async () => {
  const dd = require('..'); assert.strictEqual(typeof dd.createAgent, 'function'); const x = desk([['done x\n']]); x.slow = SLOW; const p = x.w.tools.call('swoopdive_start', { task: 'a' }); await sleep(150); const t0 = Date.now(); await x.w.tools.call('swoopdive_stop'); assert.ok(Date.now() - t0 < SOON, `${Date.now() - t0} ms`);
  x.slow = 0; const r = await x.w.tools.call('swoopdive_start', { task: 'b' }); assert.ok(!r.isError, JSON.stringify(r).slice(0, 300)); await p.catch(() => {}); await x.w.tools.call('swoopdive_stop'); await x.w.tools.close();
});
