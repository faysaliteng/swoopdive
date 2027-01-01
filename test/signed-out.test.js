'use strict';
/**
 * An AI program is on this computer, and nobody is signed in there. SwoopDive may not open the maker's sign-in page by itself: on 1 January 2027 Cursor did that again and again, because `cursor_login`, which SwoopDive
 * asked for before every session, opens the browser when nobody is signed in. Everything here is made up; no such program is started.
 */
require('./helpers/seal');
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const os = require('os'); const path = require('path'); const { EventEmitter } = require('events'); const { spawnSync } = require('./helpers/no-ai').raw;
const { agentModels, askAgent, createCliLines } = require('../src/cli-lines'); const { createSignIn } = require('../app/lib/sign-in'); const { createService } = require('../app/lib/service'); const { createStore } = require('../app/lib/store'); const services = require('../src/services');
const rest = (ms) => new Promise((r) => { setTimeout(r, ms); }); const until = async (f, what) => { for (let i = 0; i < 400 && !f(); i++) await rest(5); assert.ok(f(), what); };

/** An agent that behaves as Cursor does: who is signed in gets a session at once; for anybody else it refuses one, and opens its page when it is asked to sign in. */
function cursor({ signedIn: now, ways = [{ id: 'cursor_login' }], says = 'ready' }) {
  const x = { pages: 0, asked: [], started: 0, signedIn: now }; x.spawnFn = () => {
    x.started++; const { signedIn } = x; /* whoever started before the sign-in stays without it, as the real one does */ const c = new EventEmitter(); c.pid = 1; c.stdout = new EventEmitter(); c.stdout.setEncoding = () => {}; c.stderr = new EventEmitter(); c.stderr.setEncoding = () => {}; const put = (o) => { if (!c.dead) c.stdout.emit('data', `${JSON.stringify({ jsonrpc: '2.0', ...o })}\n`); };
    c.kill = () => { if (!c.dead) { c.dead = true; setImmediate(() => c.emit('close', 0)); } }; c.stdin = { on() {}, end: c.kill, write: (l) => {
      const m = JSON.parse(l); x.asked.push(m.method); if (m.id === undefined) return true; const no = { code: -32000, message: "Authentication required. Please run 'cursor-agent login' first, then call authenticate() with methodId 'cursor_login'." };
      setImmediate(() => { if (m.method === 'initialize') return put({ id: m.id, result: { protocolVersion: 1, agentCapabilities: {}, authMethods: ways } }); if (m.method === 'authenticate') { if (!signedIn) { x.pages++; return undefined; } return put({ id: m.id, result: {} }); }
        if (m.method === 'session/new') return put(signedIn ? { id: m.id, result: { sessionId: 's', models: { currentModelId: 'auto', availableModels: [{ modelId: 'auto', name: 'Auto' }] } } } : { id: m.id, error: no }); if (m.method === 'session/prompt') { put({ method: 'session/update', params: { sessionId: 's', update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: says } } } }); return put({ id: m.id, result: { stopReason: 'end_turn' } }); } return put({ id: m.id, result: {} }); }); return true; } };
    return c;
  }; return x;
}
const OUT = /^Cursor is not signed in on this computer\. Press “Sign in” on the page AI, or say “Sign in to the Cursor plan”\.$/;

test('Cursor is never asked to sign in: with an account it works without that, and without one nothing opens and it is said', async () => {
  const a = cursor({ signedIn: true }); assert.deepStrictEqual((await agentModels({ kind: 'cursor', command: '/x/cursor-agent', spawnFn: a.spawnFn })).map((m) => m.id), ['auto']); assert.strictEqual(await askAgent({ kind: 'cursor', command: '/x/cursor-agent', spawnFn: a.spawnFn }), 'ready'); assert.ok(!a.asked.includes('authenticate'), a.asked.join(' '));
  const b = cursor({ signedIn: false }); await assert.rejects(agentModels({ kind: 'cursor', command: '/x/cursor-agent', spawnFn: b.spawnFn, ms: 1500 }), { message: OUT }); await assert.rejects(askAgent({ kind: 'cursor', command: '/x/cursor-agent', spawnFn: b.spawnFn, ms: 1500 }), { message: OUT });
  const d = createCliLines({ kind: 'cursor', command: '/x/cursor-agent', env: { PATH: '/bin' }, tools: () => null, spawnFn: b.spawnFn }); d.warm(); await rest(60); d.close(); assert.strictEqual(b.pages, 0, 'no page of the maker was opened');
});
test('who signs in after a job that failed has the next one done: no program that was refused is kept for it', async () => {
  const c = cursor({ signedIn: false, says: 'done | The screen shows Step 2 of 2.\n' }); const call = async () => ({ content: [{ type: 'text', text: 'Started. Picture 1, 8\u00d75 pixels.' }] });
  const d = createCliLines({ kind: 'cursor', command: '/x/cursor-agent', env: { PATH: '/bin' }, tools: () => ({ call, begin: () => ({ push() {}, end: call, drop: call }) }), spawnFn: c.spawnFn });
  const a = await d.run({ task: 'Which step is this?' }); assert.match(a.message, OUT); assert.strictEqual(a.code, 'live_error'); await rest(60); c.signedIn = true; const b = await d.run({ task: 'Which step is this?' }); await rest(20); d.close(); assert.deepStrictEqual([b.status, b.message], ['done', 'The screen shows Step 2 of 2.']);
});
test('the others are still asked for the sign-in that they have saved, and never for one that is not known to take only that', async () => {
  const a = cursor({ signedIn: true, ways: [{ id: 'grok.com' }, { id: 'cached_token' }] }); await agentModels({ kind: 'grok', command: '/x/grok', spawnFn: a.spawnFn }); assert.ok(a.asked.includes('authenticate')); const b = cursor({ signedIn: true, ways: [{ id: 'grok.com' }] }); await agentModels({ kind: 'grok', command: '/x/grok', spawnFn: b.spawnFn }); assert.ok(!b.asked.includes('authenticate'));
});
test('Cursor says by its own command whether somebody is signed in, and only the yes or no is taken', async () => {
  const s = (out, code = 0) => { const ran = []; const x = createSignIn({ spawn: (f, a) => { ran.push(a); const c = new EventEmitter(); c.stdout = new EventEmitter(); c.kill = () => {}; setImmediate(() => { if (out) c.stdout.emit('data', Buffer.from(out)); c.emit('exit', code); c.emit('close', code); }); return c; } }); return { ran, ask: () => x.signedIn({ id: 'cursor', command: '/x/cursor-agent' }) }; };
  const yes = s('{\n  "status": "authenticated",\n  "isAuthenticated": true\n}'); assert.strictEqual(await yes.ask(), true); assert.deepStrictEqual(yes.ran, [['status', '--format', 'json']]); assert.strictEqual(await s('{"status":"unauthenticated","isAuthenticated":false,"message":"Not logged in"}').ask(), false); assert.strictEqual(await s('', 1).ask(), null, 'an older one that does not know the question'); assert.strictEqual(await s('{"status":"error"}', 1).ask(), null);
});

const cipher = { encrypt: (s) => Buffer.from(s).toString('hex'), decrypt: (s) => Buffer.from(s, 'hex').toString() };
/** The app without windows; Cursor is its only AI. `is`: what Cursor says of the sign-in. */
function desk(is, set = { backend: 'plan', plan: 'cursor' }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'signed-out-')); const x = { is, did: [], events: [], store: createStore({ dir, cipher }) }; x.store.set({ agreed: true, memory: false, ...set });
  const core = { services, baseOf: services.baseOf, sending: require('../src/sending'), secrets: require('../src/secrets'), memory: require('../src/memory'), gate: { isBrowser: () => false }, AGENTS: { cursor: 'Cursor' }, findAgent: () => '/x/cursor-agent', createAgent: () => ({ native: {}, close: async () => {}, hold: async () => true }),
    createCliLines: () => ({ installed: () => true, here: () => true, warm() { x.did.push('warm'); }, close() {}, busy: () => false, stop: () => true, run: async () => { x.did.push('job'); return { status: 'done', message: 'Done.', actions: 0, ms: 1 }; } }), agentModels: async () => { x.did.push('models'); return [{ id: 'composer-2', name: 'Composer 2' }]; }, askAgent: async () => { x.did.push('ask'); return 'ready'; } };
  const tools = { createBadge: () => ({ hide() {} }), createSign: () => ({ hud: {} }), askWithDialog: async () => false, createSwoopDiveTools: () => ({ warm() {}, call: async () => ({ content: [] }), close: async () => {} }) };
  x.service = createService({ core, tools, store: x.store, cipher, dir, platform: 'darwin', browserMs: 20, installed: async () => false, emit: (e) => x.events.push(e), signs: { signedIn: async () => { x.did.push('status'); return x.is; }, begin: async () => ({ ok: true }), stop() {} }, access: { list: () => [], open() {} }, entry: { command: 'c', args: [], env: {} }, claudeFile: path.join(dir, 'c.json') }); x.c = x.service.call; x.take = () => x.did.splice(0); return x;
}
test('it is asked first whether somebody is signed in: without, Cursor is not started to be ready sooner, nor for its models, and the row has the button', async () => {
  const x = desk(false); x.service.writing(true); await rest(200); assert.deepStrictEqual(x.take(), ['status'], 'only asked'); assert.match((await x.c('planModels', { id: 'cursor' })).error, OUT); assert.strictEqual((await x.c('state')).plans.find((p) => p.id === 'cursor').out, true); assert.deepStrictEqual(x.take(), []);
  await x.service.say('use Composer'); await rest(30); assert.ok(!x.take().includes('models'), 'a name of a model is not looked for in a program without an account');
  x.is = true; const r = await x.c('signIn', { id: 'cursor' }); assert.ok(r.ok, r.error); assert.deepStrictEqual(x.take(), ['ask'], 'signed in just now: not asked again'); assert.strictEqual((await x.c('state')).plans.find((p) => p.id === 'cursor').out, false);
});
test('with an account it is asked once and is ready as before, and who signed in by themselves need not wait', async () => {
  const x = desk(true); x.service.writing(true); await until(() => x.did.includes('warm'), 'ready sooner'); assert.deepStrictEqual(x.take(), ['status', 'warm']); assert.ok((await x.c('planModels', { id: 'cursor' })).ok); assert.deepStrictEqual(x.take(), ['models']);
  const y = desk(false, { backend: 'openai' }); assert.match((await y.c('usePlan', { id: 'cursor' })).error, OUT); y.is = true; assert.ok((await y.c('usePlan', { id: 'cursor' })).ok, 'asked again when the person presses “Use”'); assert.deepStrictEqual(y.take(), ['status', 'status', 'ask']);
  const z = desk(null); z.service.writing(true); await until(() => z.did.includes('warm'), 'one that cannot say it counts as signed in');
});
test('an AI program that is in the middle of an answer ends with SwoopDive', { skip: process.platform === 'win32' && 'a program without an ending' }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ends-')); const f = path.join(dir, 'cursor-program'); fs.writeFileSync(f, `#!/bin/sh\necho $$ > '${dir}/pid'\nexec /bin/sleep 60\n`, { mode: 0o755 }); const env = { ...process.env }; delete env.NODE_OPTIONS; delete env.NODE_TEST_CONTEXT;
  const r = spawnSync(process.execPath, ['-e', `const fs = require('fs'); require('./src/cli-lines').agentModels({ kind: 'cursor', command: ${JSON.stringify(f)} }).catch(() => {}); const t = setInterval(() => { if (fs.existsSync(${JSON.stringify(path.join(dir, 'pid'))}) && fs.readFileSync(${JSON.stringify(path.join(dir, 'pid'))}, 'utf8').trim()) process.exit(0); }, 10);`], { cwd: path.join(__dirname, '..'), env, encoding: 'utf8', timeout: 20000 }); assert.strictEqual(r.status, 0, r.stderr);
  const pid = Number(fs.readFileSync(path.join(dir, 'pid'), 'utf8')); const there = () => { try { process.kill(pid, 0); return true; } catch (_) { return false; } }; for (let i = 0; i < 100 && there(); i++) await rest(20); const left = there(); if (left) process.kill(pid, 'SIGKILL'); fs.rmSync(dir, { recursive: true, force: true }); assert.ok(!left, 'it went on without anybody');
});
