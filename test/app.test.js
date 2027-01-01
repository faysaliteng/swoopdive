'use strict';
require('./helpers/seal');
const test = require('node:test'); const assert = require('node:assert');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { parse } = require('../app/lib/quick'); const keys = require('../app/lib/keys'); const claude = require('../app/lib/claude');
const { createStore } = require('../app/lib/store'); const services = require('../src/services'); const { baseOf } = services; const { inWords } = require('../app/lib/steps'); const { createService } = require('../app/lib/service');

const KEY = `sk-${'x'.repeat(20)}wxyz`; // made up
const cipher = { encrypt: (s) => Buffer.from(s).reverse().toString('base64'), decrypt: (b) => Buffer.from(b, 'base64').reverse().toString() };
const temp = () => fs.mkdtempSync(path.join(os.homedir(), 'app-'));

test('app: simple commands are understood whole or not at all', () => {
  assert.deepStrictEqual(parse('open Calculator, type 12*34, press return', 'darwin'), [{ action: 'open', app: 'Calculator' }, { action: 'type', text: '12*34' }, { action: 'key', combo: 'return' }]);
  assert.deepStrictEqual(parse('Open Notes; wait 2 s, then type "milk, eggs and bread", press primary+s.', 'win32'), [{ action: 'open', app: 'Notes' }, { action: 'wait', ms: 2000, full: true }, { action: 'type', text: 'milk, eggs and bread' }, { action: 'key', combo: 'ctrl+s' }]);
  assert.deepStrictEqual(parse('press cmd+shift+page down'), [{ action: 'key', combo: 'cmd+shift+pagedown' }]);
  assert.strictEqual(parse('scroll up a lot')[0].dy, -60); assert.strictEqual(parse('scroll down a bit')[0].dy, 5);
  for (const t of ['open Notes and write a note titled Groceries', 'open the report and fix it', 'press the blue button', 'buy milk', '', 'open Notes, tidy it up', 'open https://example.org/x']) assert.strictEqual(parse(t), null, t);
});

test('app: a key is recognised, tried without sending anything, and never repeated in an error', async () => {
  let closed = 0; const good = () => ({ model: 'm', open: async () => ({ close: () => { closed++; }, sendFrame: () => assert.fail('a picture'), sendText: () => assert.fail('a text') }) });
  assert.strictEqual((await keys.testKey({ backend: 'openai', key: ` ${KEY} `, createRealtime: good })).ok, true); assert.strictEqual(closed, 1);
  const bad = (m) => () => ({ open: async () => { throw new Error(m); } });
  const r = await keys.testKey({ backend: 'openai', key: KEY, createRealtime: bad(`Incorrect API key provided: ${KEY}`) }); assert.match(r.error, /does not accept this key/);
  assert.ok(!(await keys.testKey({ backend: 'openai', key: KEY, createRealtime: bad(`odd ${KEY}`) })).error.includes(KEY));
  assert.match((await keys.testKey({ backend: 'gemini', key: 'AIza1', createRealtime: bad('closed (1011 Your prepayment credits are depleted)') })).error, /no credit left/);
  assert.match(keys.explain(new Error('429 Rate limit reached: 30 requests per minute'), 'Groq'), /no more requests for the moment/, 'busy is not poor'); assert.match(keys.explain(new Error('429 insufficient_quota'), 'Groq'), /no credit left/);
  assert.match(keys.explain(new Error('fetch failed ECONNREFUSED'), 'Ollama', '', 'here'), /Nothing answers there on this computer\. Start Ollama/); assert.match(keys.explain(new Error('fetch failed ECONNREFUSED'), '192.168.0.9:1234', '', 'near'), /Is that computer on/); assert.match(keys.explain(new Error('ENOTFOUND'), 'Groq'), /Is this computer online/);
});

test('app: keys and jobs rest encrypted, the window sees four characters, and without a cipher nothing private is written', () => {
  const dir = temp(); const s = createStore({ dir, cipher }); s.setKey('openai', KEY); s.save({ task: 'secret job' }); s.past({ at: 1, task: 'past job' });
  for (const f of fs.readdirSync(dir)) { const t = fs.readFileSync(path.join(dir, f), 'utf8'); assert.ok(!/sk-x|secret job|past job/.test(t), f); if (process.platform !== 'win32') assert.strictEqual(fs.statSync(path.join(dir, f)).mode & 0o77, 0, f); }
  const again = createStore({ dir, cipher }); assert.strictEqual(again.key('openai'), KEY); assert.deepStrictEqual(again.keyInfo(), { openai: { saved: true, end: 'wxyz' }, gemini: { saved: false } }); assert.strictEqual(again.jobs().saved[0].task, 'secret job');
  again.removeKey('openai'); assert.ok(!fs.existsSync(path.join(dir, 'keys.bin')));
  const open = temp(); const o = createStore({ dir: open }); o.setKey('gemini', 'AIza1'); o.past({ task: 'x' }); assert.strictEqual(o.key('gemini'), 'AIza1'); assert.deepStrictEqual(fs.readdirSync(open), []);
  o.set({ backend: 'nobody', approvals: 'never', speed: 'fast', more: 1 }); assert.deepStrictEqual([o.settings().backend, o.settings().approvals, o.settings().speed, o.settings().more], ['openai', 'task', 'fast', undefined]);
});

test('app: the Keychain is asked only when there is something to read or to save; a no loses nothing', () => {
  const asked = []; let no = false; const c = { encrypt: (s) => { asked.push('save'); if (no) throw new Error('denied'); return cipher.encrypt(s); }, decrypt: (b) => { asked.push('read'); if (no) throw new Error('denied'); return cipher.decrypt(b); } };
  const dir = temp(); const s = createStore({ dir, cipher: c }); s.keyInfo(); s.jobs(); s.set({ speed: 'fast' }); assert.deepStrictEqual(asked, []); s.setKey('openai', KEY); s.save({ task: 'my job' }); assert.deepStrictEqual(asked, ['save', 'save']);
  no = true; const t = createStore({ dir, cipher: c }); assert.strictEqual(t.key('openai'), ''); t.setKey('gemini', 'AIza1'); assert.deepStrictEqual([t.key('gemini'), t.sealed], ['AIza1', false], 'kept until the app quits'); const again = createStore({ dir, cipher }); assert.deepStrictEqual([again.key('openai'), again.jobs().saved[0].task], [KEY, 'my job'], 'nothing was written over');
  no = false; t.save({ task: 'new job' }); assert.strictEqual(t.sealed, true); assert.strictEqual(createStore({ dir, cipher }).jobs().saved[0].task, 'new job'); assert.ok(fs.existsSync(path.join(dir, 'jobs.bin.unread')), 'the old one is still there');
});

test('app: Claude gets one more tool, keeps its other settings and a copy of the old file; a broken file is left alone', () => {
  const file = path.join(temp(), 'claude.json'); const entry = { command: '/a b/SwoopDive', args: ['/x/swoopdive.js', 'mcp'], env: { ELECTRON_RUN_AS_NODE: '1' } };
  fs.writeFileSync(file, JSON.stringify({ theme: 'dark', mcpServers: { other: { command: 'x' } } }));
  claude.connect(entry, file); let c = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.deepStrictEqual(c, { theme: 'dark', mcpServers: { other: { command: 'x' }, swoopdive: entry } }); assert.ok(!fs.readFileSync(`${file}.before-swoopdive`, 'utf8').includes('swoopdive'));
  assert.strictEqual(claude.status(entry, file).current, true); assert.strictEqual(claude.status({ ...entry, command: '/new' }, file).current, false);
  claude.disconnect(file); c = JSON.parse(fs.readFileSync(file, 'utf8')); assert.deepStrictEqual(c, { theme: 'dark', mcpServers: { other: { command: 'x' } } });
  fs.writeFileSync(file, '{ broken'); assert.throws(() => claude.connect(entry, file), /left as it is/); assert.strictEqual(fs.readFileSync(file, 'utf8'), '{ broken'); assert.strictEqual(claude.status(entry, file).broken, true);
  assert.strictEqual(claude.commandLine(entry, 'darwin'), "claude mcp add --scope user swoopdive --env ELECTRON_RUN_AS_NODE=1 -- '/a b/SwoopDive' '/x/swoopdive.js' 'mcp'");
});

function setup({ on = true, answer = null, chat = null, local = null, shop = false, plans = null } = {}) {
  const x = { events: [], calls: [], runs: [], stops: [], made: [], away: 0, back: 0, dir: temp() };
  x.store = createStore({ dir: x.dir, cipher, shop });
  const kept = new Map([['shop.example|sam', 'S3cret-of-sam']]); x.copied = []; x.vault = { list: () => [...kept.keys()].map((k) => ({ site: k.split('|')[0], user: k.split('|')[1], at: 1, old: false })), reveal: async (a, b) => kept.get(`${a}|${b}`) || null, remove: async (a, b) => kept.delete(`${a}|${b}`) };
  const core = { secrets: require('../src/secrets'), services: { ...services, ...(local ? { findLocal: async () => local } : {}) },
    createRealtime: (o) => ({ ...o, model: o.model || 'usual', available: () => true, open: async () => { if (/bad/.test(o.apiKey)) throw new Error('invalid api key'); return { close() {} }; } }),
    createAgent: (o) => { x.made.push(o); return { native: { ping: async () => ({ version: 1 }) }, see: async () => ({ snapshot: { app: { name: 'Notes' }, elements: [1, 2] } }), run: async (r) => { x.runs.push({ ...r, backend: o.realtime().backend }); o.emit({ kind: 'started', task: r.task }); o.emit({ kind: 'frame' }); const end = await new Promise((res) => { x.finish = res; }); o.emit({ kind: 'ended', ...end }); return end; }, stop: (why) => { x.stops.push(why); x.finish({ status: 'stopped', message: 'stopped' }); }, steer: (t) => ({ ok: true, t }), resume: () => true, close: async () => {} }; },
  };
  if (chat) Object.assign(core, { baseOf, listModels: async (o) => { x.asked = o; return ['b', 'a']; }, findDoor: async (o) => ({ base: baseOf(o.baseUrl), format: /claude|anthropic/.test(o.baseUrl) ? 'anthropic' : 'openai', sees: !/words/.test(o.model), model: o.model, ms: 5, ok: true, ...(await chat(o)) }), createChatDriver: (o) => { baseOf(o.baseUrl); const d = { o, name: services.nameOf(o.baseUrl), model: o.model, busy: () => !!d.end, warm() {}, close() {}, stop: () => { d.end({ status: 'stopped', message: 'You stopped it.' }); }, steer: (t) => { x.word = t; return { ok: true }; }, test: async () => chat(o), run: ({ task, onEvent }) => new Promise((res) => { x.chat = d; onEvent({ kind: 'started', task }); d.end = (e) => { d.end = null; onEvent({ kind: 'ended', ...e }); res(e); }; }) }; x.chat = x.chat || d; return d; } });
  if (plans) Object.assign(core, { AGENTS: { codex: 'Codex', grok: 'Grok', kimi: 'Kimi' }, findAgent: (k) => (plans[k] ? `/x/${k}` : ''), agentModels: async ({ kind }) => plans[kind].models, askAgent: async (o) => { x.asked = o; if (plans[o.kind].bad) throw new Error(plans[o.kind].bad); return 'ready'; },
    createCliLines: (o) => { const d = { o, busy: () => !!d.end, warm() { x.warm = o.kind; }, close() { d.closed = true; }, stop: () => d.end({ status: 'stopped', message: 'You stopped it.' }), steer: (t) => { x.word = t; return { ok: true }; }, run: ({ task, onEvent }) => new Promise((res) => { x.plan = d; onEvent({ kind: 'started', task }); d.end = (e) => { d.end = null; onEvent({ kind: 'ended', ...e }); res(e); }; }) }; return d; } });
  const tools = { createBadge: () => ({ hide() {} }), createSign: (_b, f) => ({ hud: {}, emit: f }), askWithDialog: async () => false,
    createSwoopDiveTools: (o) => ({ ...(x.toolsFor = [...(x.toolsFor || []), o.approvals], {}), call: async (name, a) => { x.calls.push([name, a]); return (answer && answer(name, a)) || { content: [{ type: 'text', text: 'Done. Picture 3, 1000×600 pixels.' }] }; }, warm: () => { x.warmed = (x.warmed || 0) + 1; }, close: async () => {} }) };
  x.service = createService({ signs: (x.signs = { signedIn: async () => null, begin: async () => ({ ok: false }), stop() {} }), shop, vault: x.vault, copy: (t) => x.copied.push(t), core, tools, store: x.store, cipher, dir: temp(), emit: (e) => x.events.push(e), away: async () => { x.away++; }, back: () => { x.back++; }, access: { list: () => [{ id: 'screen', name: 'Screen Recording', needed: true, on, why: 'why' }], open() {} }, entry: { command: 'c', args: [], env: {} }, claudeFile: path.join(temp(), 'c.json') });
  return x;
}
const until = async (f) => { for (let i = 0; i < 200 && !f(); i++) await new Promise((r) => setTimeout(r, 5)); assert.ok(f()); };

test('app: a job needs a key and access; the engine runs it, the windows step aside, and it lands in the history', async () => {
  const x = setup(); const c = x.service.call;
  assert.strictEqual((await c('run', { task: 'tidy my desktop' })).needsKey, true); assert.strictEqual((await c('saveKey', { key: 'sk-bad' })).ok, false); assert.strictEqual(x.store.keyInfo().openai.saved, false);
  assert.strictEqual((await c('saveKey', { key: KEY })).ok, true);
  assert.strictEqual((await c('run', { task: 'tidy my desktop' })).ok, true); await until(() => x.runs.length);
  assert.match((await c('run', { task: 'another' })).error, /already working/); assert.deepStrictEqual([x.runs[0].task, x.runs[0].mode, x.runs[0].backend], ['tidy my desktop', 'drive', 'openai']);
  x.finish({ status: 'done', message: 'Tidy.', actions: 4, ms: 900 }); await until(() => !x.service.busy());
  assert.deepStrictEqual(x.events.map((e) => e.kind).filter((k) => k !== 'ai'), ['started', 'ended', 'idle']); assert.strictEqual(x.away, 1); assert.strictEqual(x.back, 1); assert.strictEqual(x.store.jobs().past[0].message, 'Tidy.');
  await c('run', { task: 'again please' }); await until(() => x.runs.length === 2); await c('stop'); await until(() => !x.service.busy()); assert.strictEqual(x.store.jobs().past[0].status, 'stopped');
  await c('set', { approvals: 'ask' }); await c('run', { task: 'with questions' }); await until(() => x.runs.length === 3); const hands = x.made[0]; assert.strictEqual(x.made.length, 1); assert.deepStrictEqual([hands.approvals(), hands.humanChecks()], ['ask', false]);
  await c('set', { approvals: 'task', captcha: true }); assert.deepStrictEqual([hands.approvals(), hands.humanChecks()], ['task', true], 'a switch reaches the hands in the middle of a job'); await c('set', { captcha: false }); assert.strictEqual(hands.humanChecks(), false); await c('stop');
  assert.ok(!JSON.stringify(await c('state')).includes(KEY)); assert.strictEqual((await c('constructor')).ok, false);
  assert.strictEqual((await setup({ on: false }).service.call('run', { task: 'scroll down' })).needsAccess, true);
});

test('app: once started its hands are made ready for the first job, without a look, a word to an AI or a missing permission', async () => {
  const mk = (on, key) => { const x = setup({ on }); if (key) x.store.setKey('openai', KEY); return { x, s: x.service }; };
  const a = mk(true, false); a.s.ready(); assert.strictEqual(a.x.warmed, 1, 'the hands of this process'); assert.deepStrictEqual([a.x.calls.length, a.x.runs.length, a.x.events.length], [0, 0, 0]);
  const b = mk(true, true); b.s.ready(); assert.deepStrictEqual([b.x.made.length, b.x.runs.length, b.x.events.length], [1, 0, 0], 'a live model has hands of its own');
  const c = mk(false, false); c.s.ready(); assert.strictEqual(c.x.warmed, undefined, 'not before the system lets it');
});

test('app: simple commands run without a key through the tools Claude uses; a refusal ends them', async () => {
  const x = setup(); assert.strictEqual((await x.service.call('run', { task: 'open Calculator, scroll down, press return' })).quick, true); await until(() => !x.service.busy());
  assert.deepStrictEqual(x.calls.map((c) => [c[0].replace(/^swoopdive_/, ''), c[1] && c[1].action]), [['start', undefined], ['step', 'open'], ['step', 'scroll'], ['step', 'key'], ['finish', undefined]]);
  assert.deepStrictEqual([x.calls[2][1].x, x.calls[2][1].y], [500, 300]); assert.strictEqual(x.store.jobs().past[0].status, 'done'); assert.strictEqual(x.runs.length, 0);
  const y = setup({ answer: (n, a) => (a && a.action === 'open' ? { isError: true, content: [{ type: 'text', text: 'Not done: no app named "Nope". Picture 2, 10×10 pixels.' }] } : null) });
  await y.service.call('run', { task: 'open Nope, press return' }); await until(() => !y.service.busy());
  assert.deepStrictEqual([y.store.jobs().past[0].status, y.store.jobs().past[0].message], ['failed', 'no app named "Nope".']); assert.ok(!y.calls.some((c) => c[1] && c[1].action === 'key'));
});

test('app: the check says what works, and the windows cannot run scripts from elsewhere', async () => {
  const x = setup(); x.store.setKey('openai', KEY); const list = await x.service.call('check'); assert.deepStrictEqual(list.map((l) => l.ok), [true, true, true, true]); assert.match(list[2].note, /2 controls in Notes/);
  const dir = path.join(__dirname, '..', 'app');
  for (const f of ['index.html', 'box.html', 'card.html']) { const t = fs.readFileSync(path.join(dir, 'ui', f), 'utf8'); assert.match(t, /default-src 'none'; script-src 'self'/); assert.ok(!/<script(?! src="(app|box|picker|files|absent|log|skills|schedule|wallet|reach|updates|find|look|wear|older|air|wave|card|brands|ai-menu|own|camera|words|mic|note|model-name)\.js")|\son\w+=/.test(t), f); }
  for (const f of ['ui/app.js', 'ui/mic.js', 'ui/box.js', 'ui/picker.js', 'ui/absent.js', 'ui/log.js', 'ui/skills.js', 'ui/words.js', 'ui/schedule.js', 'ui/reach.js', 'ui/updates.js', 'ui/look.js', 'ui/wear.js', 'ui/older.js', 'ui/air.js', 'ui/find.js', 'ui/brands.js', 'ui/ai-menu.js', 'ui/wave.js', 'ui/card.js', 'ui/own.js', 'ui/note.js', 'ui/model-name.js', 'call/ear.js']) assert.ok(!/innerHTML|insertAdjacentHTML|eval\(/.test(fs.readFileSync(path.join(dir, f), 'utf8')), f);
  assert.match(fs.readFileSync(path.join(dir, 'call', 'ear.html'), 'utf8'), /default-src 'none'; script-src 'self'/);
  const main = fs.readFileSync(path.join(dir, 'main.js'), 'utf8'); assert.match(main, /contextIsolation: true, nodeIntegration: false, sandbox: true/); assert.ok(!/createServer|\.listen\(/.test(main));
});

test('app: any AI service: address, key and model are tried and saved as one, and a key goes only to its own address', async () => {
  const seen = []; const x = setup({ chat: (o) => { seen.push([o.baseUrl, o.apiKey, o.model]); if (o.model === 'mute') throw new Error('This model does not call functions, so it cannot work a computer.'); if (/wrong/.test(o.apiKey)) throw new Error('401 invalid api key'); return {}; } }); const c = (op, p) => x.service.call(op, p); const url = 'https://ai.example/v1';
  assert.match((await c('saveService', { url, key: KEY, model: 'mute' })).error, /does not call functions/); assert.match((await c('saveService', { url, key: 'wrong', model: 'm' })).error, /ai\.example does not accept this key/); assert.match((await c('saveService', { url: 'http://ai.example', key: KEY, model: 'm' })).error, /https/); assert.match((await c('saveService', { url, key: KEY, model: ' ' })).error, /Choose a model/);
  assert.deepStrictEqual([x.store.settings().services, (await c('state')).who, fs.existsSync(path.join(x.dir, 'keys.bin'))], [[], '', false], 'nothing of a bad one is kept'); const r = await c('saveService', { url: `${url}/chat/completions`, key: KEY, model: 'm' }); assert.deepStrictEqual([r.ok, r.name, r.sees], [true, 'ai.example', true]);
  let s = await c('state'); assert.deepStrictEqual([s.who, s.service.name, s.service.model, s.services.length, s.services[0].url, s.services[0].key], ['service', 'ai.example', 'm', 1, url, { saved: true, end: 'wxyz' }]); assert.ok(!JSON.stringify(s).includes(KEY)); const first = s.services[0].id;
  await c('set', { services: [{ id: first, url: 'https://evil.example/v1', model: 'm' }], service: '' }); assert.strictEqual(x.store.settings().services[0].url, url, 'the address alone cannot be changed'); seen.length = 0; await c('saveService', { id: first, model: 'm2' }); await c('saveService', { url: 'https://ai.example', model: 'm3' }); await c('saveService', { url: 'https://evil.example/v1', model: 'mute' }); await c('testService', { id: first, url: 'https://evil.example/v1' });
  assert.deepStrictEqual(seen, [[url, KEY, 'm2'], ['https://ai.example', KEY, 'm3'], ['https://evil.example/v1', '', 'mute'], ['https://evil.example/v1', '', 'm3']]); await c('serviceModels', { url: 'https://evil.example/v1' }); assert.deepStrictEqual([x.asked.apiKey, x.asked.detail], ['', true]);
  // A second and a third service: each with its own key, in its own format; the last one saved is in use, and any of them can be chosen.
  await c('saveService', { url: 'https://api.anthropic.com/v1', key: 'sk-ant-api03-1111', model: 'claude-sonnet-5-6' }); await c('saveService', { url: 'http://localhost:11434/v1', model: 'words-only' }); s = await c('state');
  assert.deepStrictEqual(s.services.map((v) => [v.name, v.model, v.format, v.sees, v.own, v.key.end]), [['ai.example', 'm3', 'openai', true, '', 'wxyz'], ['Anthropic', 'claude-sonnet-5-6', 'anthropic', true, '', '1111'], ['Ollama', 'words-only', 'openai', false, 'here', undefined]]); assert.deepStrictEqual([s.service.name, s.service.own], ['Ollama', 'here']);
  await c('run', { task: 'read my notes aloud' }); await until(() => x.chat.end); assert.deepStrictEqual([x.chat.o.apiKey, x.chat.o.sees, x.chat.o.format], ['', false, 'openai'], 'a program on this computer gets no key of another'); x.chat.end({ status: 'done', message: 'Read.', actions: 1 }); await until(() => !x.service.busy());
  await c('useService', { id: s.services[1].id }); assert.strictEqual((await c('state')).service.name, 'Anthropic'); await c('useService', { id: first }); assert.strictEqual((await c('useService', { id: 'gone' })).ok, false);
  await c('run', { task: 'tidy my desktop' }); await until(() => x.chat.end); assert.ok((await c('steer', { text: 'the files too' })).ok); assert.strictEqual(x.word, 'the files too'); x.chat.end({ status: 'done', message: 'Tidy.', actions: 2 }); await until(() => !x.service.busy()); assert.deepStrictEqual([x.store.jobs().past[0].status, x.store.jobs().past[0].by, x.runs.length], ['done', 'service', 0]);
  await c('run', { task: 'tidy it again' }); await until(() => x.chat.end); await c('stop'); await until(() => !x.service.busy()); assert.strictEqual(x.store.jobs().past[0].status, 'stopped'); await c('run', { task: 'once more, please' }); await until(() => x.chat.end); x.chat.end({ status: 'failed', message: 'ai.example: 402 no credit', code: 'live_error' }); await until(() => !x.service.busy()); assert.strictEqual(x.events.filter((e) => e.kind === 'ended').pop().message, 'The ai.example account has no credit left.');
  await c('removeService', { id: first }); s = await c('state'); assert.deepStrictEqual([s.services.length, s.service.name, x.store.key(`service:${first}`)], [2, 'Anthropic', '']); for (const v of s.services) await c('removeService', { id: v.id }); s = await c('state'); assert.deepStrictEqual([s.who, s.service, s.services], ['', null, []]);
});

test('app: what 0.7 had saved is still there: one service, its model and its key', () => {
  const dir = temp(); fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ backend: 'service', serviceUrl: 'https://ai.example/v1', models: { openai: 'x', service: 'm' } })); fs.writeFileSync(path.join(dir, 'keys.bin'), cipher.encrypt(JSON.stringify({ openai: 'sk-1', service: KEY })));
  const s = createStore({ dir, cipher }); assert.deepStrictEqual(s.settings().services, [{ id: 'first', url: 'https://ai.example/v1', model: 'm', format: 'openai', sees: true }]); assert.deepStrictEqual([s.settings().service, s.settings().backend, s.key('service:first'), s.key('openai'), s.settings().models.openai], ['first', 'service', KEY, 'sk-1', 'x']);
  s.set({ speed: 'fast' }); assert.strictEqual(createStore({ dir, cipher }).key('service:first'), KEY, 'and after the next start');
});

test('app: AI on this computer is looked for only when asked, and a key says whose it is', async () => {
  const x = setup({ chat: () => ({}), local: [{ id: 'ollama', name: 'Ollama', url: 'http://localhost:11434/v1', models: ['qwen-vl'] }] }); assert.strictEqual((await x.service.call('findLocal')).found[0].models[0], 'qwen-vl');
  assert.deepStrictEqual([(await x.service.call('whose', { key: 'sk-ant-1' })).id, (await x.service.call('whose', { key: KEY })).sure], ['anthropic', false]); assert.match((await x.service.call('saveKey', { key: 'sk-ant-api03-x', backend: 'openai' })).error, /key of Anthropic/);
  const cat = (await x.service.call('state')).catalog; assert.ok(cat.length > 15 && cat.every((v) => v.name && !v.key)); const names = ['openai', 'gemini']; assert.deepStrictEqual(cat.filter((v) => v.live).map((v) => v.id), names);
});

test('app: steps are told in words, for the box beside the work and for the list', async () => {
  const w = (c, o) => inWords(c, { platform: 'darwin', ...o });
  assert.deepStrictEqual([w('click 5 5', { under: 'window "* Untitled"' }), w('click 5 5', { under: 'window "* Untitled"', target: 'the table top' }), w('click 5 5', { under: 'button "Save"' })], ['Click', 'Click “the table top”', 'Click “Save”'], 'a place in a drawing: the title of the window says nothing about it');
  assert.deepStrictEqual([w('click 120 300', { under: 'button "Save"' }), w('click "Save as…"'), w('click 5 6', { target: 'the blue one' }), w('click 5 6'), w('double 5 6', { under: 'cell "A "1""' }), w('type (24 chars)'), w('type 1 characters'), w('key cmd+shift+s'), w('press return'), w('open "Notes"'), w('open browser'), w('scroll 5 6 0 -4'), w('scroll down'), w('wait 500 ms'), w('point to "Print"'), w('drag 1 2 to 3 4'), w('drag 1 2 to 3 4 through 9 points'), w('click 5 6 holding cmd+shift', { under: 'row "b.txt"' }), w('say "hello"'), w('done "x"'), w('')],
    ['Click “Save”', 'Click “Save as…”', 'Click “the blue one”', 'Click', 'Double-click “A "1"”', 'Type 24 characters', 'Type 1 character', 'Press ⌘Shift S', 'Press Return', 'Open Notes', 'Open browser', 'Scroll up', 'Scroll down', 'Wait for the screen', 'Point to “Print”', 'Drag', 'Draw', 'Click “b.txt” with ⌘Shift', '', '', '']); assert.strictEqual(inWords('key primary+s', { platform: 'win32' }), 'Press Ctrl S');
  const x = setup(); x.store.setKey('openai', KEY); await x.service.call('run', { task: 'write a note' }); await until(() => x.runs.length); const emit = x.made[0].emit; emit({ kind: 'doing', command: 'click 5 6', target: 'New' }); emit({ kind: 'model_text', text: ' I open  a new note ' }); emit({ kind: 'action', command: 'click 5 6', under: 'button "New"', ok: true }); emit({ kind: 'action', command: 'type (3 chars)', ok: false, why: 'the user took over' }); emit({ kind: 'action', command: 'done "x"', ok: true });
  assert.deepStrictEqual(x.events.filter((e) => e.kind === 'step').map(({ at, kind, ...e }) => e), [{ now: 'Click “New”' }, { thought: 'I open a new note' }, { did: 'Click “New”', ok: true }, { did: 'Type 3 characters', ok: false, why: 'the user took over' }]); assert.deepStrictEqual(x.events.filter((e) => e.kind === 'action').map((e) => e.text), ['Click “New”', 'Type 3 characters', '']);
  x.events.length = 0; emit({ kind: 'next', commands: ['click New', 'type 3 characters', 'press return', 'click Save'] }); emit({ kind: 'next', commands: [] }); assert.deepStrictEqual(x.events.map((e) => e.next), [['Click “New”', 'Type 3 characters', 'Press Return'], []], 'the next moves, three at most');
  x.finish({ status: 'done', message: 'Written.', actions: 1 }); await until(() => !x.service.busy());
});

test('app: the floating bar lies on top of everything and stays put, SwoopDive works underneath; it takes no keyboard by itself, is not in the pictures, and may do only what its buttons say', async () => {
  const main = fs.readFileSync(path.join(__dirname, '..', 'app', 'main.js'), 'utf8'); assert.match(main, /const w = new BrowserWindow\(\{[^;]*focusable: false/); assert.match(main, /else w\.setContentProtection\(true\)/); assert.match(main, /w\.setAlwaysOnTop\(true, 'pop-up-menu'\)/); assert.match(main, /box = floating\(/, 'the bar'); assert.match(main, /const w = floating\(size, 'SwoopDive asks'\)/, 'and the card at the top');
  const code = main.slice(main.indexOf('async function makeWay'), main.indexOf('function showWindow() {')); const run = (mac) => { const did = []; const box = { isDestroyed: () => false, isVisible: () => true, getBounds: () => ({ x: 1000, y: 60, width: 330, height: 200 }), setOpacity: (n) => did.push(`seen ${n}`), setIgnoreMouseEvents: (x) => did.push(x ? 'lets pass' : 'takes') }; const o = new Function('box', 'mac', 'screen', `const held = null; const paper = null; let worked = null; const onScreen = (p) => (mac ? p : screen.screenToDipPoint(p)); const dot = null; const shape = 'bar'; const spot = null; const aired = false; const opened = false; const pass = () => box.setIgnoreMouseEvents(passes); ${main.slice(main.indexOf('const round = (s) =>'), main.indexOf('\n', main.indexOf('const round = (s) =>')))}\n ${code}; return { makeWay, solid };`)(box, mac, { screenToDipPoint: (p) => p }); return { did, ...o }; };
  const m = run(true); await m.makeWay([{ x: 500, y: 500 }]); assert.deepStrictEqual(m.did, [], 'a click elsewhere does not touch it'); await m.makeWay([{ x: 1100, y: 100 }]); await m.makeWay([{ x: 1101, y: 100 }]); assert.deepStrictEqual(m.did, ['seen 0.3'], 'on a Mac the click goes to the window below by itself, so its own buttons keep working'); m.solid(); assert.deepStrictEqual(m.did, ['seen 0.3', 'seen 1']);
  const w = run(false); await w.makeWay([{ x: 992, y: 100 }]); assert.deepStrictEqual(w.did, ['seen 0.3', 'lets pass'], 'its edge counts too; on Windows the click is the real mouse'); w.solid(); assert.deepStrictEqual(w.did.slice(2), ['seen 1', 'takes']); const d = run(true); await d.makeWay([{ x: 5, y: 5 }, { x: 1100, y: 100 }]); assert.deepStrictEqual(d.did, ['seen 0.3', 'lets pass'], 'a drag is the real mouse on a Mac too'); d.solid();
  const may = /if \(float && !\[([^\]]*)\]\.includes\(op\)\) return \{ ok: false/.exec(main)[1]; assert.deepStrictEqual(may.match(/\w+/g), ['fit', 'near', 'stop', 'rest', 'hide', 'write', 'tell', 'state', 'window', 'settings', 'listen', 'held', 'release', 'done', 'unlisten', 'grab', 'sends', 'yes', 'addFiles', 'pasteFile', 'dropFile', 'pickFiles', 'watch', 'standby', 'schedule', 'facts', 'saveFacts', 'unnote', 'micState', 'micFix', 'micHide', 'ai', 'menu'], 'no key, no password, no setting but those its buttons are for'); assert.match(main, /return \['cancel', 'later', 'now', 'leave'\]\.includes\(action\) \? service\.call\('schedule', \{ action, n \}\) : \{ ok: false/, 'of the plans it answers for the one that it shows, and changes and deletes none'); assert.match(main, /if \(float && \['watch', 'standby'\]\.includes\(op\) && !\['ok', 'help', 'stop', 'state'\]\.includes\(payload && payload\.action\)\) return \{ ok: false/, 'it answers and ends, it sets nothing up');
});

test('app: the bar grows with a long answer, so that the question at its end is seen', () => {
  const dir = path.join(__dirname, '..', 'app'); const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  assert.match(read('ui/box.js'), /const fit = [^\n]*const need = Math\.ceil\(\(b\.offsetHeight \+ 20\) \* size\); inside\(b, need, size\); api\.call\('fit', \{ height: need \}\)[^\n]*\nnew ResizeObserver\(fit\)\.observe\(\$\('box'\)\)/); assert.match(read('main.js'), /op === 'fit'.*payload && payload\.height.*set\(\{ \.\.\.b, height: h/); assert.match(read('ui/style.css'), /#box\.bar #now[^{]*\{[^}]*overflow: auto/);
});

test('app: a password in a job goes to the job only; the ones SwoopDive made are copied, never shown', async () => {
  const x = setup(); const c = (op, p) => x.service.call(op, p); x.store.setKey('openai', KEY); const task = 'Sign in to the shop as sam, the password is Tr0ub4dor&3'; await c('run', { task }); await until(() => x.runs.length);
  assert.strictEqual(x.runs[0].task, task, 'the job has it'); assert.match((await c('state')).busy.task, /password is ••••/); await c('save', { task }); await c('stop'); await until(() => x.store.jobs().past.length);
  const s = JSON.stringify([await c('state'), x.events, x.store.jobs()]); assert.ok(!s.includes('Tr0ub4dor')); assert.match(x.store.jobs().past[0].task, /password is ••••/);
  assert.deepStrictEqual((await c('state')).logins.map((l) => [l.site, l.user]), [['shop.example', 'sam']]); assert.ok(!s.includes('S3cret-of-sam')); const r = await c('copyLogin', { site: 'shop.example', user: 'sam' }); assert.deepStrictEqual([r, x.copied], [{ ok: true }, ['S3cret-of-sam']]);
  assert.strictEqual((await c('copyLogin', { site: 'other', user: 'sam' })).ok, false); assert.strictEqual((await c('dropLogin', { site: 'shop.example', user: 'sam' })).ok, true); assert.deepStrictEqual((await c('state')).logins, []);
});

test('app: removing one service leaves the keys alone that could not be read at this start', () => {
  const no = { encrypt() { throw new Error('denied'); }, decrypt() { throw new Error('denied'); } }; const dir = temp(); let s = createStore({ dir, cipher }); s.set({ services: [{ id: 'one', url: 'https://a.example/v1', model: 'm' }, { id: 'two', url: 'https://b.example/v1', model: 'm' }], service: 'one' }); s.setKey('openai', KEY);
  s = createStore({ dir, cipher: no }); assert.strictEqual(s.key('openai'), ''); s.removeKey('service:two'); assert.strictEqual(createStore({ dir, cipher }).key('openai'), KEY);
});

test('app: "ask for every step" holds for simple commands too, also when it is changed later', async () => {
  const x = setup(); const go = async () => { await x.service.call('run', { task: 'open Mail, press cmd+shift+d' }); await until(() => !x.service.busy()); };
  await x.service.call('set', { approvals: 'ask' }); await go(); const [said] = x.toolsFor.filter(Boolean); assert.strictEqual(said(), 'ask'); await x.service.call('set', { approvals: 'task' }); await go(); assert.deepStrictEqual([x.toolsFor.filter(Boolean).length, said()], [1, 'task']);
});

test('app: a password of the job is covered in what the AI says at the end, on the screen and in the history; a full disk does not hold the app up', async () => {
  const x = setup({ chat: () => ({}) }); await x.service.call('saveService', { url: 'https://ai.example/v1', key: 'k', model: 'm' });
  for (const said of ['I signed in with the password Tr0ub4dor&3.', 'Signed in as sam with Tr0ub4dor&3.']) {
    x.events.length = 0; await x.service.call('run', { task: 'log in at shop.example with the password Tr0ub4dor&3' }); await until(() => x.chat && x.chat.end); x.chat.end({ status: 'done', message: said, actions: 1 }); await until(() => !x.service.busy());
    assert.doesNotMatch(JSON.stringify(x.events), /Tr0ub4dor/); assert.doesNotMatch(JSON.stringify(x.store.jobs().past[0]), /Tr0ub4dor/);
  }
  const back = x.back; x.store.past = () => { throw new Error('ENOSPC'); }; await x.service.call('run', { task: 'scroll down' }); await until(() => !x.service.busy() && x.back === back + 1);
});

test('app: the version from the Microsoft Store asks once before an AI sees the screen, the yes can be taken back, and it has no CAPTCHA tick', async () => {
  const x = setup({ shop: true }); const c = x.service.call; let s = await c('state'); assert.deepStrictEqual([s.shop, s.agreed, s.who], [true, false, '']);
  assert.strictEqual((await c('saveKey', { key: KEY })).ok, true); assert.strictEqual((await c('state')).who, '', 'a key alone is no yes');
  let r = await c('run', { task: 'tidy my desktop' }); assert.deepStrictEqual([r.ok, r.needsYes, r.needsKey], [false, true, undefined]); assert.match(r.error, /say yes/);
  r = await c('tell', { text: 'tidy my desktop' }); assert.strictEqual(r.needsYes, true, 'nor from the bar'); assert.strictEqual(x.runs.length + x.away, 0);
  r = await c('run', { task: 'open Calculator, type 12*34' }); assert.deepStrictEqual([r.ok, r.quick], [true, true], 'a simple command needs no AI'); await until(() => !x.service.busy()); assert.strictEqual(x.runs.length, 0);
  await c('set', { agreed: 'yes' }); assert.strictEqual((await c('state')).agreed, false, 'only a real yes counts');
  await c('set', { agreed: true }); s = await c('state'); assert.deepStrictEqual([s.agreed, s.who], [true, 'openai']); assert.strictEqual((await c('run', { task: 'tidy my desktop' })).ok, true); await until(() => x.runs.length);
  await c('set', { agreed: false }); await until(() => !x.service.busy()); assert.strictEqual(x.stops.length, 1, 'the running job stops'); assert.strictEqual((await c('run', { task: 'tidy my desktop' })).needsYes, true);
  await c('set', { captcha: true }); assert.strictEqual(x.store.settings().captcha, false); fs.writeFileSync(path.join(x.dir, 'settings.json'), JSON.stringify({ captcha: true })); assert.strictEqual(createStore({ dir: x.dir, cipher, shop: true }).settings().captcha, false, 'also not from an older file');
  assert.match((await c('connect')).error, /cannot be connected/);
  const usual = await setup().service.call('state'); assert.deepStrictEqual([usual.shop, usual.agreed], [false, true], 'the other downloads are as before');
});

test('app: the CAPTCHA tick is off until the user sets it; then every way of working has it, and the entry in Claude follows', async () => {
  const x = setup(); const c = x.service.call; assert.strictEqual(x.store.settings().captcha, false); assert.strictEqual(createStore({ dir: temp(), cipher: null }).settings().captcha, false);
  await c('connect'); let s = await c('state'); assert.strictEqual(s.claude.connected, true); assert.ok(!s.claude.line.includes('--allow-captcha'));
  assert.deepStrictEqual(await c('set', { captcha: 'yes' }), { ok: true }); assert.strictEqual(x.store.settings().captcha, false, 'only a real tick counts');
  assert.deepStrictEqual(await c('set', { captcha: true }), { ok: true }); s = await c('state'); assert.strictEqual(s.settings.captcha, true); assert.ok(s.claude.line.includes('--allow-captcha')); assert.strictEqual(s.claude.current, true, 'the entry in Claude was written anew');
  await c('set', { captcha: false }); s = await c('state'); assert.ok(!s.claude.line.includes('--allow-captcha')); assert.strictEqual(s.claude.current, true);
  const page = fs.readFileSync(path.join(__dirname, '..', 'app', 'ui', 'index.html'), 'utf8'); assert.match(page, /<input type="checkbox" id="captcha">/); assert.ok(!/id="captcha"[^>]*checked/.test(page));
  assert.match(page.match(/id="captcha">([^<]*)/)[1], /CAPTCHA/, 'with this word in it SwoopDive hands the tick to the user instead of setting it itself');
});

test('the Store copy: the engine has no switch for "I am not a robot", and nothing else is changed', () => {
  const { usersPart } = require('../tiny/pack/store'); const os = require('os'); const root = fs.mkdtempSync(path.join(os.tmpdir(), 'shop-')); const f = path.join(root, 'engine.js'); const was = fs.readFileSync(path.join(__dirname, '..', 'bin', 'swoopdive.js'), 'utf8'); fs.writeFileSync(f, was); usersPart(f);
  const now = fs.readFileSync(f, 'utf8'); assert.ok(!/argv\.includes\('--allow-captcha'\)/.test(now)); assert.strictEqual(now.split('\n').length, was.split('\n').length); assert.throws(() => usersPart(f), /has changed/); fs.rmSync(root, { recursive: true, force: true });
});
test('the Store copy: its number never begins with 0 and goes up with the app\'s; its own identity, all three names or none', () => {
  const { number, identity, manifest } = require('../tiny/pack/store'); for (const [v, want] of [['0.10.1', '1.10.1.0'], ['0.13.0', '1.13.0.0'], ['1.0.0', '2.0.0.0']]) assert.strictEqual(number(v), want);
  const all = { SWOOPDIVE_STORE_IDENTITY: 'A.B', SWOOPDIVE_STORE_PUBLISHER: 'CN=1', SWOOPDIVE_STORE_PUBLISHER_NAME: 'A' }; assert.match(identity({})[0], /Test$/); assert.deepStrictEqual(identity(all), ['A.B', 'CN=1', 'A']); assert.throws(() => identity({ ...all, SWOOPDIVE_STORE_PUBLISHER: '' }), /not complete/); assert.throws(() => identity({ ...all, SWOOPDIVE_STORE_PUBLISHER: '1' }), /CN=/);
  const m = manifest({ version: '0.13.0', arch: 'arm64', env: all }); assert.match(m, /Version="1\.13\.0\.0"/); assert.match(m, /ProcessorArchitecture="arm64"/); for (const c of ['runFullTrust', 'microphone']) assert.ok(m.includes(`"${c}"`), c); for (const f of ['StoreLogo', 'Square150x150Logo', 'Square44x44Logo', 'Wide310x150Logo', 'SplashScreen']) assert.ok(fs.existsSync(path.join(__dirname, '..', 'app', 'icons', 'appx', `${f}.png`)), f);
});

test('app: the plan of another program on this computer does the jobs: tried first, chosen with its model, and the one before stays when it does not answer', async () => {
  const x = setup({ plans: { codex: { models: [{ id: 'gpt-a', name: 'A', own: true, sees: true }] }, grok: { models: [], bad: 'Grok is not signed in on this computer. Sign in to it, then try again.' } } }); const c = x.service.call;
  assert.deepStrictEqual((await c('state')).plans.map((p) => [p.id, p.name, p.model]), [['codex', 'Codex', ''], ['grok', 'Grok', '']], 'only what is on this computer'); assert.strictEqual((await c('state')).who, '', 'found is not chosen');
  assert.deepStrictEqual((await c('planModels', { id: 'codex' })).models.map((m) => m.id), ['gpt-a']); assert.match((await c('planModels', { id: 'kimi' })).error, /Kimi is not on this computer/);
  assert.match((await c('usePlan', { id: 'grok' })).error, /not signed in/); assert.strictEqual((await c('state')).who, '');
  assert.strictEqual((await c('usePlan', { id: 'codex', model: 'gpt-a', sees: false })).ok, true); assert.deepStrictEqual([x.asked.kind, x.asked.model, x.asked.command], ['codex', 'gpt-a', '/x/codex']); assert.strictEqual((await c('state')).who, 'plan');
  assert.match((await c('usePlan', { id: 'grok' })).error, /not signed in/); assert.strictEqual(x.store.settings().plan, 'codex');
  assert.strictEqual((await c('run', { task: 'tidy my desktop' })).ok, true); await until(() => x.plan); assert.deepStrictEqual([x.plan.o.kind, x.plan.o.model, x.plan.o.sees, x.plan.o.effort, x.plan.o.humanChecks], ['codex', 'gpt-a', false, 'low', false]);
  await c('steer', { text: 'and the trash' }); assert.strictEqual(x.word, 'and the trash'); const mid = await c('usePlan', { id: 'codex' }); assert.deepStrictEqual([mid.ok, mid.next, !!x.plan.closed], [true, true, false], 'it counts from the next job on, and this one goes on'); x.plan.end({ status: 'done', message: 'Tidy.', actions: 2, ms: 9 }); await until(() => !x.service.busy()); assert.strictEqual(x.store.jobs().past[0].message, 'Tidy.');
  await c('run', { task: 'once more please' }); await until(() => x.plan.end); await c('stop'); await until(() => !x.service.busy()); assert.strictEqual(x.store.jobs().past[0].status, 'stopped');
  assert.ok((await c('check')).some((l) => l.name === 'Codex answers' && l.ok)); assert.deepStrictEqual(createStore({ dir: x.dir, cipher }).settings().planModels, { codex: { id: 'gpt-a', sees: false } }, 'and it is remembered');
});
test('store: a settings file that nobody can read is put aside and said, not written over in silence; what could not be saved does not count, and is said in words; "Erase everything" takes what was put aside', { skip: process.platform === 'win32' && 'folders without the right to write are different there' }, () => {
  for (const text of ['{"speed":"fast","payLi', 'null', '\u0000\u0000\u0000']) { const dir = temp(); fs.writeFileSync(path.join(dir, 'settings.json'), text); const s = createStore({ dir, cipher }); assert.strictEqual(s.lost, true, JSON.stringify(text)); assert.strictEqual(fs.readFileSync(path.join(dir, 'settings.json.unread'), 'utf8'), text); s.set({ speed: 'fast' }); assert.strictEqual(createStore({ dir, cipher }).lost, false); assert.ok(fs.existsSync(path.join(dir, 'settings.json.unread'))); }
  const dir = temp(); assert.strictEqual(createStore({ dir, cipher }).lost, false, 'the first start is no loss'); const s = createStore({ dir, cipher }); s.set({ speed: 'fast' }); s.save({ task: 'first' }); fs.chmodSync(dir, 0o500);
  try { if (process.getuid && process.getuid() === 0) return; for (const f of [() => s.set({ speed: 'deliberate' }), () => s.save({ task: 'second' }), () => s.setKey('openai', KEY), () => s.unsave(s.jobs().saved[0].id)]) assert.throws(f, (e) => /This was not saved: SwoopDive may not write into its own folder\./.test(e.message) && !e.message.includes(dir)); assert.strictEqual(s.settings().speed, 'fast'); assert.deepStrictEqual(s.jobs().saved.map((j) => j.task), ['first']); assert.strictEqual(s.key('openai'), ''); } finally { fs.chmodSync(dir, 0o700); }
  for (const f of ['jobs.bin.unread', 'keys.bin.unread', 'memory.bin.unread', 'settings.json.unread', 'settings.json.new']) fs.writeFileSync(path.join(dir, f), 'x'); fs.writeFileSync(path.join(dir, 'mine.unread'), 'x'); s.reset({ all: false }); assert.ok(fs.existsSync(path.join(dir, 'jobs.bin.unread')), 'only “Erase everything” does'); s.reset({ all: true }); assert.deepStrictEqual(fs.readdirSync(dir).filter((f) => /unread|new/.test(f)), ['mine.unread']);
});
test('store: the same job saved twice is one', () => { const s = createStore({ dir: temp(), cipher }); s.save({ task: 'a', app: 'Notes' }); s.save({ task: 'a', app: 'Notes' }); s.save({ task: 'a' }); assert.strictEqual(s.jobs().saved.length, 2); });

test('app: who is signed in stands on the page before anybody tries, and signing in there takes the plan into use', async () => {
  const x = setup({ plans: { codex: { models: [{ id: 'gpt-a', name: 'A', own: true, sees: true }] }, grok: { models: [] } } }); const c = x.service.call; const begun = []; x.signs.signedIn = async ({ id }) => (id === 'codex' ? false : null); x.signs.begin = async (p) => { begun.push(p); return x.signs.end; }; const row = async (id) => (await c('state')).plans.find((p) => p.id === id);
  assert.strictEqual((await c('whoIsIn')).news, true); assert.deepStrictEqual([(await row('codex')).out, (await row('grok')).out], [true, false]); assert.strictEqual((await c('whoIsIn')).news, false, 'the same is no news'); assert.match((await c('state')).lines.claude, /claude\.ai\/install/);
  x.signs.end = { ok: false, error: 'Codex did not finish the sign-in.' }; assert.match((await c('signIn', { id: 'codex' })).error, /did not finish/); assert.strictEqual((await row('codex')).out, true); x.signs.end = { ok: true }; const r = await c('signIn', { id: 'codex' }); assert.deepStrictEqual([r.ok, r.name], [true, 'Codex']); assert.deepStrictEqual([begun[1].id, begun[1].command, begun[1].setUp], ['codex', '/x/codex', false]);
  assert.deepStrictEqual([(await row('codex')).out, (await c('state')).who], [false, 'plan']); assert.match((await c('signIn', { id: 'kimi' })).error, /not on this computer/); assert.match((await c('signIn', { id: 'nobody' })).error, /does not know/); assert.strictEqual(begun.length, 2);
});
