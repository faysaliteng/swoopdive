'use strict';
require('./helpers/seal');
/** What the switches in the window promise holds in every way of working, also when one is changed in the middle of a job. */
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const os = require('os'); const path = require('path');
const { createStore } = require('../app/lib/store'); const { createService } = require('../app/lib/service'); const { createJournal } = require('../src/journal'); const real = require('../src/mcp'); const { goesOut } = require('../src/sending'); const gate = require('../src/gate');
const rest = (ms = 0) => new Promise((r) => setTimeout(r, ms)); const cipher = { encrypt: (s) => Buffer.from(s).toString('base64'), decrypt: (s) => Buffer.from(s, 'base64').toString() }; const DAY = 86400000;

/** The app without windows. `live`: the AI with live video works, and its engine writes a line into its own log with every job. Otherwise a made-up Claude Code that holds the tools. */
function desk({ settings = {}, live = false, dir = fs.mkdtempSync(path.join(os.homedir(), 'switches-')), more = {} } = {}) {
  const x = { dir, agents: [], runs: [], file: path.join(dir, 'journal', 'journal.jsonl') }; x.store = createStore({ dir, cipher }); x.store.set({ agreed: true, ...(live ? { backend: 'openai' } : {}), ...settings }); if (live) x.store.setKey('openai', `sk-${'a1B2c3D4'.repeat(5)}`); let end = null; let on = null;
  const driver = (o1) => ({ installed: () => !live, here: () => true, warm() {}, close() {}, busy: () => !!end, steer: () => ({ ok: true }), stop: () => { x.finish('You stopped it.', 'stopped'); return true; }, run: (o) => { x.tools = o1.tools(); x.runs.push(o); on = o.onEvent; on({ kind: 'started', task: o.task }); return new Promise((r) => { end = r; }); } });
  const core = { sending: require('../src/sending'), secrets: require('../src/secrets'), memory: require('../src/memory'), gate: { isBrowser: () => false }, createRealtime: () => ({}), createJournal, createClaudeDriver: driver,
    createAgent: (o) => { x.agents.push(o); return { native: {}, close: async () => {}, hold: async () => true, warm() {}, stop() {}, run: async (r) => { x.runs.push(r); if (o.journal) o.journal.append({ at: Date.now(), kind: 'act', cmd: 'click "Emma"' }); if (o.emit) o.emit({ kind: 'started', task: r.task }); return { status: 'done', message: 'Done.', actions: 1 }; } }; } };
  const tools = { createBadge: () => ({ hide() {}, pointer() {}, show() {}, dim() {} }), createSign: () => ({ hud: {}, emit() {} }), askWithDialog: async () => true, createSwoopDiveTools: real.createSwoopDiveTools };
  x.finish = (message = 'Done.', status = 'done') => { const f = end; end = null; const r = { actions: 2, ms: 900, status, message }; on({ kind: 'ended', ...r }); f(r); };
  x.service = createService({ core, tools, store: x.store, cipher, dir, platform: 'darwin', installed: async () => true, emit() {}, access: { list: () => [], open() {} }, entry: { command: 'c', args: [], env: {} }, claudeFile: path.join(dir, 'c.json'), ...more });
  x.job = async (t) => { const n = x.runs.length; const r = await x.service.say(t); assert.ok(r.ok, r.error); for (let i = 0; i < 800 && x.runs.length === n; i++) await rest(2); assert.ok(x.runs[n], `no run for: ${t}`); return x.runs[n]; }; x.idle = async () => { for (let i = 0; i < 400 && x.service.busy(); i++) await rest(3); assert.ok(!x.service.busy()); };
  x.lines = () => (fs.existsSync(x.file) ? fs.readFileSync(x.file, 'utf8').split('\n').filter(Boolean).length : 0); x.set = async (s) => assert.deepStrictEqual(await x.service.call('set', s), { ok: true }); return x;
}

test('history off, or log off: the engine writes nothing down either, and what it had written goes at once', async () => {
  const x = desk({ live: true }); await x.job('look into the mail from Emma'); await x.idle(); assert.strictEqual(x.lines(), 1); await x.set({ history: false }); assert.ok(!fs.existsSync(x.file)); await x.job('look into the mail from Emma'); await x.idle(); assert.strictEqual(x.lines(), 0, 'no history is kept');
  await x.set({ history: true, logDays: 0 }); await x.job('look into the mail from Emma'); await x.idle(); assert.strictEqual(x.lines(), 0, 'no log is kept'); await x.set({ logDays: 7 }); await x.job('look into the mail from Emma'); await x.idle(); assert.strictEqual(x.lines(), 1); await x.service.call('clearLog'); assert.strictEqual(x.lines(), 0, '“Clear the log”'); await x.service.close();
  fs.mkdirSync(path.dirname(x.file), { recursive: true }); fs.writeFileSync(x.file, 'enc:old\n'); x.store.set({ history: false }); const y = desk({ live: true, dir: x.dir }); assert.ok(!fs.existsSync(x.file), 'what an earlier version left there goes at the start'); await y.service.close();
});

test('the engine\'s own log keeps to the shorter time of the two, also when it is changed later and while the app stays open', async () => {
  const dir1 = fs.mkdtempSync(path.join(os.homedir(), 'switches-')); fs.mkdirSync(path.join(dir1, 'journal')); const old = (...days) => fs.writeFileSync(path.join(dir1, 'journal', 'journal.jsonl'), days.map((d) => `enc:${cipher.encrypt(JSON.stringify({ at: Date.now() - d * DAY, d }))}\n`).join('')); old(20, 9, 5, 3, 0.5); const x = desk({ live: true, dir: dir1, settings: { historyDays: 30, logDays: 7 } }); await x.set({ logDays: 7 });
  await x.job('look into the mail from Emma'); await x.idle(); assert.strictEqual(x.lines(), 4, 'the log keeps seven days, so 5, 3 and a half stay, and the new one'); await x.set({ historyDays: 1 }); assert.strictEqual(x.lines(), 2, 'at once'); await x.service.close();
  let t = 100 * DAY; let days = 7; const dir = fs.mkdtempSync(path.join(os.homedir(), 'journal-')); const k = createJournal({ dir, cipher, ttlDays: () => days, now: () => t }); for (const d of [0, 1, 5]) { t = (100 + d) * DAY; k.append({ at: t, d }); } const left = () => k.tail().map((e) => e.d); assert.deepStrictEqual(left(), [0, 1, 5]); t = 108.5 * DAY; k.append({ at: t, d: 8 }); assert.deepStrictEqual(left(), [5, 8], 'it went on without a new start'); days = 1; k.expire(); assert.deepStrictEqual(left(), [8]);
});

test('history off: the words of a plan and what came of it are not in the log', () => {
  const { createSchedule } = require('../app/lib/schedule'); const { core } = require('./helpers/plans'); const said = []; let keeps = true; const s = createSchedule({ core, keep: { read: () => null, write() {} }, emit() {}, run: async () => ({ ok: false }), log: (d) => said.push(d), words: () => keeps, busy: () => false, asksFirst: () => false, publicOf: () => null, namesPublic: () => false, saysAI: () => '', asksBack: () => false, days: () => 2, now: () => new Date(2026, 11, 20, 12, 0).getTime(), timer: { set: () => 0, clear() {} } }); // at noon: after midnight it asks which day "tomorrow" is
  const add = () => assert.ok(s.press({ action: 'add', x: { kind: 'message', to: 'Anna Berg', by: 'Signal', words: 'The tests came back.', day: 'tomorrow', at: '08:00' } }).ok); add(); assert.match(said.pop().text, /Anna Berg/); keeps = false; add(); assert.strictEqual(said.pop().text, 'A planned job was written down'); s.close();
});

test('memory off in the middle of a job: nothing more is learned from it', async () => {
  const x = desk(); const o = await x.job('reply to Kim, always sign with Sam'); await x.set({ memory: false }); assert.strictEqual(o.memory.keep({ text: 'Always signs with Sam' }).ok, false); await x.set({ memory: true }); assert.ok(o.memory.keep({ text: 'Always signs with Sam' }).ok); x.finish(); await x.idle(); await x.service.close();
});

test('mouse in the background: the AIs with live video work like that; Claude Code and the others keep the pointer, because what is sent behind the window does not reach a page in Safari', async () => {
  const x = desk({ settings: { mode: 'background' } }); await x.job('write down the names in Notes'); const at = async (a) => { const n = x.runs.length; await x.tools.call('swoopdive_start', { task: 'write down the names', app: 'Notes', ...a }); return x.runs[n].mode; }; assert.strictEqual(await at({}), undefined); assert.strictEqual(await at({ show: true }), 'show'); x.finish(); await x.idle(); await x.service.close();
  const y = desk({ live: true, settings: { mode: 'background' } }); assert.strictEqual((await y.job('write down the names in Notes')).mode, 'background'); await y.idle(); await y.service.close();
});

test('standby and the emergency mode have hands of their own: the switches hold for these too', () => {
  const x = desk(); let made = null; const { createAbsent } = require('../app/lib/absent'); assert.ok(createAbsent); const src = fs.readFileSync(path.join(__dirname, '../app/lib/service.js'), 'utf8'); const code = /agent: \(\) => core\.createAgent\((\{.*?\})\), makeWay/.exec(src)[1]; const get = new Function('now1', 'process', 'o', `return (${code})`); made = get({ hideManagers: () => x.store.settings().hideManagers !== false, systemQuestions: () => x.store.settings().systemQuestions !== false }, process, {}); assert.deepStrictEqual([made.hideManagers(), made.systemQuestions()], [true, true]); x.store.set({ systemQuestions: false, hideManagers: false }); assert.deepStrictEqual([made.hideManagers(), made.systemQuestions()], [false, false]);
});

test('"Ask for every app and every risky step" reaches Claude\'s own entry at once', async () => {
  const x = desk(); const line = async () => (await x.service.call('state')).claude.line; await x.service.call('connect'); assert.doesNotMatch(await line(), /--ask/); await x.set({ approvals: 'ask' }); assert.match(await line(), /--ask/); const args = JSON.parse(fs.readFileSync(path.join(x.dir, 'c.json'), 'utf8')).mcpServers.swoopdive.args; assert.ok(args.includes('--ask'), JSON.stringify(args)); await x.set({ approvals: 'task' }); assert.doesNotMatch(await line(), /--ask/); await x.service.close();
});

test('"Ask first": a mail goes out by its keys, a form by Return and a line in the terminal as well, and these wait too', () => {
  const at = (command, app, focused = null, o = {}) => goesOut({ command, app, focused, verdict: gate.decide({ command, app, focused, element: null }), ...o }); const key = (combo, app, focused, o) => at({ cmd: 'key', combo }, app, focused, o); const body = { kind: 'text area', label: 'Message body' };
  for (const [k, a] of [['cmd+shift+d', { name: 'Mail', bundleId: 'com.apple.mail' }], ['shift+cmd+d', { name: 'メール', bundleId: 'com.apple.mail' }], ['alt+s', { name: 'Outlook', bundleId: 'OUTLOOK.EXE' }], ['cmd+return', { name: 'Microsoft Outlook' }], ['ctrl+enter', { name: 'Thunderbird' }]]) assert.strictEqual(key(k, a, body), 'send', `${k} in ${a.name}`);
  for (const [k, a] of [['cmd+shift+d', { name: 'Finder' }], ['cmd+d', { name: 'Mail', bundleId: 'com.apple.mail' }], ['alt+s', { name: 'Notes' }], ['return', { name: 'Mail', bundleId: 'com.apple.mail' }], ['cmd+s', { name: 'Mail' }]]) assert.strictEqual(key(k, a, body), '', `${k} in ${a.name}`);
  const f = (label, y, m = {}) => ({ kind: 'text field', label, page: true, frame: { x: 10, y, w: 200, h: 20 }, ...m }); const b = (label, y) => ({ kind: 'button', label, page: true, frame: { x: 10, y, w: 80, h: 20 } }); const mail = f('Your mail', 50); const Safari = { name: 'Safari', bundleId: 'com.apple.Safari' }; const form = (...elements) => key('return', Safari, mail, { view: { elements } });
  assert.strictEqual(form(f('Name', 20), mail, b('Send message', 90)), 'send'); assert.strictEqual(at({ cmd: 'type', text: 'kim@example.com\n' }, Safari, mail, { view: { elements: [mail, b('Senden', 90)] } }), 'send'); assert.strictEqual(form(mail, b('Add', 90), b('Send feedback', 300)), '', 'a line for a list'); assert.strictEqual(form(mail, f('Password', 70, { secure: true }), b('Submit', 90)), '', 'signing in');
  const Terminal = { name: 'Terminal', bundleId: 'com.apple.Terminal' }; const run = (text) => at({ cmd: 'type', text: `${text}\n` }, Terminal); for (const t of ['mail -s "Hello" kim@example.com < a.txt', 'osascript -e \'tell application "Messages" to send "Hi" to buddy "Kim"\'', 'echo hi | sendmail kim@example.com', 'Send-MailMessage -To kim@example.com']) assert.strictEqual(run(t), 'send', t); for (const t of ['ls -la', 'cat mail.txt', 'cd ~/mail', 'git log --grep send', 'osascript -e \'display dialog "send"\'']) assert.strictEqual(run(t), '', t);
  assert.strictEqual(key('return', Terminal, body, { line: 'mail -s Hi kim@example.com < a.txt' }), 'send'); assert.strictEqual(key('return', Terminal, body, { line: 'ls' }), '');
});

test('live: a line that was typed into the terminal first waits at the Return after it', async () => {
  const { computer } = require('./helpers/computer'); const front = { name: 'Terminal', bundleId: 'com.apple.Terminal', pid: 7 }; const asked = []; const pc = computer({ front, controls: [{ kind: 'text area', label: 'shell', x: 100, y: 100, w: 400, h: 300 }], deps: { asksFirst: (what) => { asked.push(what); return true; } } }); await pc.begin('send Kim a mail with the terminal'); const keys = () => pc.calls.filter((c) => c[0] === 'key').length;
  await pc.do('type', { text: 'mail -s Hi kim@example.com < a.txt' }); const r = await pc.do('key', { combo: 'return' }); assert.deepStrictEqual([asked, r.ok, keys()], [['send'], false, 0], JSON.stringify(r)); await pc.do('key', { combo: 'ctrl+u' }); await pc.do('type', { text: 'ls' }); await pc.do('key', { combo: 'return' }); assert.deepStrictEqual([asked.length, keys()], [1, 2]); await pc.end();
});

test('command line: with --calls Claude Code starts a server of its own, and what the user has switched goes along to it', () => {
  const src = fs.readFileSync(path.join(__dirname, '../bin/swoopdive.js'), 'utf8'); const code = /entry: \{ command: process\.execPath, args: (\[__filename, 'mcp'.*?\])(?= \}, \.\.\.\(tools)/.exec(src)[1]; const args = (...argv) => new Function('__filename', 'CAPTCHA', 'process', `return ${code}`)('f.js', argv.includes('--allow-captcha'), { argv });
  assert.deepStrictEqual(args('run', 'x', '--calls'), ['f.js', 'mcp']); const all = ['--allow-captcha', '--ask', '--show-password-managers', '--leave-system-questions']; assert.deepStrictEqual(args('run', 'x', '--calls', ...all), ['f.js', 'mcp', ...all]);
});

test('mouse in the background: the window says for what it does not count, and a simple command does not have it', () => {
  const ui = (f) => fs.readFileSync(path.join(__dirname, '..', 'app', 'ui', f), 'utf8'); const text = /<select id="mode">.*?<p class="more" hidden>([^<]*)<\/p>/.exec(ui('index.html')); assert.ok(text);
  for (const re of [/only for an AI with live video/, /a page in Safari does not/, /Every other AI, Claude Code too, works with its own pointer/, /simple commands/, /other programs that use SwoopDive/]) assert.match(text[1], re);
  const service = fs.readFileSync(path.join(__dirname, '..', 'app', 'lib', 'service.js'), 'utf8'); const byHand = service.split('\n').find((l) => l.includes('const byHand =')); assert.ok(byHand && !/\bmode:/.test(byHand), 'when simple commands get it too, the text has to change');
});
