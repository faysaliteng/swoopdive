'use strict';
require('./helpers/seal');
/** A long text, such as a program for Blender: what comes before it is done while the AI still writes it, whoever looks on hears how far it is, and it goes in at once, beside the person too. */
const test = require('node:test'); const assert = require('node:assert'); const fs = require('node:fs'); const path = require('node:path');
const W = require('./helpers/world'); const { B, T, sleep } = W; const k = W(); const { createLiveList } = require('../src/early');
const ROOM = () => [B('New', 100, 100), B('Send', 100, 200), T('Text editor', 300, 50)]; const clicks = (w) => w.did.filter((d) => d[0] === 'click').map((d) => d[1]);
const CODE = Array.from({ length: 90 }, (_, i) => `tree${i} = make(${i})`).join('\\n');

/** One answer: `first`, then the long text in pieces; `seen(w)` looks when three quarters of it are written. */
async function writes(first, seen) {
  const events = []; const w = k.screen(ROOM()); w.onDid = () => w.touch(); let n = 0; let during = null; let before = 0;
  const put = (c, t, stop) => c.enqueue(Buffer.from(`data: ${JSON.stringify({ choices: [{ delta: { content: t }, ...(stop ? { finish_reason: 'stop' } : {}) }] })}\n\n`));
  const d = k.createChatDriver({ baseUrl: 'https://ai.example.org/v1', apiKey: 'svc_0123456789', model: 'm', tools: () => w.tools, hands: 'lines', retryMs: 1, fetchFn: async () => new Response(new ReadableStream({ async start(c) {
    n++; if (n === 1) { put(c, 'click Text editor\n', true); c.close(); return; } if (n > 2) { put(c, 'done Text editor | It stands there.\n', true); c.close(); return; } before = w.did.length;
    put(c, `${first}\n`); const at = Math.floor(CODE.length * 0.75); put(c, 'type '); for (let i = 0; i < at; i += 200) put(c, CODE.slice(i, Math.min(at, i + 200))); await sleep(700); during = seen(w) - before; put(c, `${CODE.slice(at)}\n`, true); c.close(); } }), { headers: { 'content-type': 'text/event-stream' } }) });
  const r = await d.run({ task: 'write the program', onEvent: (e) => events.push(e) }); await w.tools.close(); return { r, w, events, during };
}

test('long text: the click before it is done while the text is still being written, by its name and by its place', async () => {
  for (const line of ['click New', 'click 100 100', 'click 420 330']) { const x = await writes(line, (w) => clicks(w).length); assert.strictEqual(x.during, 1, `${line}: nobody waits for the end of the text (${JSON.stringify(x.w.did)})`); assert.strictEqual(clicks(x.w).length, 2, 'and only once, after the one of the first answer'); }
});

test('long text: what cannot be taken back still waits until the whole answer is there', async () => {
  for (const line of ['click Send', 'click 100 200']) { const x = await writes(line, (w) => clicks(w).length); assert.strictEqual(x.during, 0, line); }
});

test('long text: whoever looks on hears how far it is, and never a word of it', async () => {
  const x = await writes('click New', () => 0); const told = x.events.filter((e) => e.kind === 'writes'); assert.ok(told.length >= 2, JSON.stringify(told)); assert.ok(told.every((e, i) => !i || e.letters > told[i - 1].letters)); assert.ok(!JSON.stringify(told).includes('tree'));
  const { inWords } = require('../app/lib/steps'); assert.strictEqual(typeof inWords, 'function'); assert.match(fs.readFileSync(path.join(__dirname, '..', 'app', 'lib', 'service.js'), 'utf8'), /e\.kind === 'writes'\) emit\(\{[^}]*next: \[`Type a long text, /);
});

test('long text: the list tells what comes next as soon as it is known for what it is, and gives the step only when it is whole', async () => {
  const l = createLiveList(); l.push({ action: 'click' }); let near = null; let at = null; l.near(1).then((s) => { near = s; }); l.at(1).then((s) => { at = s; }); await sleep(5); assert.deepStrictEqual([near, at], [null, null]);
  l.soon({ action: 'type', text: 'imp', coming: true }); await sleep(5); assert.strictEqual(near.text, 'imp'); assert.strictEqual(at, null); l.push({ action: 'type', text: 'import' }); await sleep(5); assert.strictEqual(at.text, 'import'); assert.strictEqual((await l.near(1)).text, 'import');
  const p = l.upTo((s) => s.action !== 'type'); assert.strictEqual(await p.near(1), undefined, 'a step that is not taken is not told either'); assert.strictEqual(p.cut, 1); const q = l.near(2); l.end({}); assert.strictEqual(await q, undefined);
  const b = createLiveList(); const w = b.near(0); b.drop(); assert.strictEqual(await w, undefined);
});

test('mac: beside the person a long text goes in at once as well, except while they are typing in another app', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'native', 'computer-helper-mac', 'AkronComputerHelper.swift'), 'utf8'); const at = src.indexOf('case "paste":'); const body = src.slice(at, src.indexOf('case "key":', at));
  assert.doesNotMatch(body, /if beside \|\| targetPid != nil/, 'the app always works beside the person: so a program of 15,000 letters was typed letter by letter'); assert.match(body, /!isRealFront\(ownApp\) && busy/, 'their own paste never gets it'); assert.match(body, /targetPid = keyPid\(w\)/, 'the keys go to that app alone'); assert.match(body, /return try pasteText\(/);
});
