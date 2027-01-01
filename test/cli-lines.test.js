'use strict';
// Jobs through the other command-line agents (Codex, and those that speak the Agent Client Protocol), with made-up processes.
const test = require('node:test'); const assert = require('node:assert/strict'); const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path'); const { EventEmitter } = require('node:events');
const world = require('./helpers/world')(); const { B, T } = require('./helpers/world'); const { createCliLines, createCliAsker, askAgent, findAgent, agentModels, codexConfig, serversOf, wordsFor } = require('../src/cli-lines');

/** A made-up process that speaks JSON lines. `on(method, params, me)` → the answer, or { error }. */
function fake(on) {
  const made = []; const spawnFn = (command, args, opt) => {
    const c = new EventEmitter(); Object.assign(c, { command, args, opt, heard: [], stdout: new EventEmitter(), stderr: new EventEmitter() }); c.stdout.setEncoding = c.stderr.setEncoding = () => {};
    c.tell = (method, params) => { if (!c.dead) c.stdout.emit('data', `${JSON.stringify({ jsonrpc: '2.0', method, params })}\n`); }; c.want = (id, method, params) => c.stdout.emit('data', `${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
    c.kill = () => { if (!c.dead) { c.dead = true; setImmediate(() => c.emit('close', 0)); } };
    c.stdin = { on() {}, end: c.kill, write: (l) => { const m = JSON.parse(l); c.heard.push(m); if (!m.method || m.id === undefined) return true; Promise.resolve(on(m.method, m.params, c)).then((r) => { if (!c.dead) c.stdout.emit('data', `${JSON.stringify({ jsonrpc: '2.0', id: m.id, ...(r && r.error ? { error: r.error } : { result: r || {} }) })}\n`); }); return true; } };
    made.push(c); return c;
  }; return { made, spawnFn, said: (method) => made.flatMap((c) => c.heard).filter((m) => m.method === method).map((m) => m.params) };
}
/** Codex, with its answers one after the other. */
const codex = (answers, more = {}) => { let n = 0; return fake((method, p, c) => {
  if (more[method]) { const r = more[method](p, c); if (r !== undefined) return r; }
  if (method === 'thread/start') return { thread: { id: 't1' } };
  if (method === 'turn/start') { const id = `u${++n}`; const text = answers[n - 1]; setImmediate(() => {
    c.tell('turn/started', { threadId: 't1', turn: { id } }); if (typeof text === 'function') return text(c, id);
    c.tell('item/started', { threadId: 't1', turnId: id, item: { type: 'agentMessage' } }); c.tell('item/agentMessage/delta', { threadId: 'other', delta: 'click "Wrong"\n' }); for (const x of String(text).match(/.{1,7}|\n/gs)) c.tell('item/agentMessage/delta', { threadId: 't1', turnId: id, delta: x });
    c.tell('thread/tokenUsage/updated', { threadId: 't1', tokenUsage: { last: { inputTokens: 100, cachedInputTokens: 60, outputTokens: 7 } } }); c.tell('turn/completed', { threadId: 't1', turn: { id, status: 'completed' } }); }); return { turn: { id } }; }
  return {}; }); };
const acp = (answers, more = {}) => { let n = 0; return fake(async (method, p, c) => {
  if (more[method]) { const r = more[method](p, c); if (r !== undefined) return r; }
  if (method === 'initialize') return { protocolVersion: 1, agentCapabilities: { promptCapabilities: { image: true } }, authMethods: [{ id: 'browser' }, { id: 'cached_token' }] };
  if (method === 'session/new') return { sessionId: 's1', configOptions: [{ id: 'model', category: 'model', currentValue: 'a/one', options: [{ group: 'a', options: [{ value: 'a/one' }, { value: 'a/two' }] }] }, { id: 'effort', category: 'thought_level', currentValue: 'high', options: [{ value: 'low' }, { value: 'high' }] }] };
  if (method === 'session/prompt') { const text = answers[n++]; if (typeof text === 'function') return text(c); c.tell('session/update', { sessionId: 's1', update: { sessionUpdate: 'agent_thought_chunk', content: { type: 'text', text: 'click "Wrong"' } } }); for (const x of String(text).match(/.{1,7}|\n/gs)) c.tell('session/update', { sessionId: 's1', update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: x } } }); return { stopReason: 'end_turn', usage: { inputTokens: 90, cachedReadTokens: 50, outputTokens: 5 } }; }
  return {}; }); };
const screen = () => { const w = world.screen([B('Next', 100, 100), B('Save', 220, 100), T('Welcome', 300, 50)]); w.onDid = () => w.set([B('Next', 100, 100), B('Save', 220, 100), T(`Step ${w.did.length} of 2`, 300, 50)]); return w; };
const clicks = (w) => w.did.filter((d) => d[0] === 'click').map((d) => d[1]);
const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'cli-lines-')); test.after(() => fs.rmSync(empty, { recursive: true, force: true }));
const JOB = ['click "Next"\nclick "Save"\n', 'done Step 2 of 2 | The screen shows Step 2 of 2.\n'];

test('Codex: a quick look is taken by the quicker sister of the large model, when the plan has it, and by the chosen model otherwise', async () => {
  const list = (ids) => ({ 'model/list': () => ({ data: ids.map((id) => ({ id, model: id, inputModalities: /blind/.test(id) ? ['text'] : ['text', 'image'] })) }) }); const look = async (model, ids) => {
    const f = codex(['2', '0'], list(ids)); const d = createCliLines({ kind: 'codex', command: '/x/codex', model, effort: 'medium', env: { PATH: '/bin' }, home: empty, tools: () => null, spawnFn: f.spawnFn }); const g = d.glance('Say the number.'); const said = [await g.ask('AAAA')]; await g.rest(); said.push(await g.ask('AAAA')); g.close(); d.close();
    assert.deepEqual(said, ['2', '0']); assert.equal(f.said('turn/start')[0].effort, 'low'); assert.equal(f.said('thread/start').length, 1); return f.said('thread/start')[0].model || ''; };
  const all = ['gpt-6.3-astra', 'gpt-6.3-blind-sol', 'gpt-6.2-sol', 'gpt-6.1-sol']; assert.equal(await look('gpt-6.3-astra', all), 'gpt-6.2-sol'); assert.equal(await look('', all), 'gpt-6.2-sol'); assert.equal(await look('gpt-6.1-terra', all), 'gpt-6.1-terra', 'whoever chose another one gets that'); assert.equal(await look('gpt-6.3-astra', ['gpt-6.3-astra', 'gpt-6-luna']), 'gpt-6.3-astra');
});
test('Codex: the job runs over its own interface for programs, with its tools, servers and web off', async () => {
  fs.writeFileSync(path.join(empty, 'config.toml'), '[mcp_servers.files]\ncommand="x"\n[mcp_servers."my-notes"]\ncommand="y"\n[mcp_servers.files.env]\nA="1"\n');
  const w = screen(); const f = codex(JOB); const d = createCliLines({ kind: 'codex', command: '/x/codex', model: 'gpt-6-luna', env: { PATH: '/bin', CODEX_HOME: empty }, home: empty, tools: () => w.tools, spawnFn: f.spawnFn });
  const out = await d.run({ task: 'Press Next, then Save.' }); d.close();
  assert.equal(out.status, 'done', JSON.stringify(out)); assert.deepEqual(clicks(w), ['Next', 'Save'], 'what another thread says is not carried out');
  assert.deepEqual(f.made[0].args, ['-c', 'model_reasoning_effort=low', 'app-server']); const s = f.said('thread/start')[0];
  assert.deepEqual([s.model, s.approvalPolicy, s.sandbox, s.ephemeral, s.config.web_search], ['gpt-6-luna', 'never', 'read-only', true, 'disabled']); assert.match(s.baseInstructions, /click/); assert.notEqual(s.cwd, process.cwd(), 'an empty folder of its own');
  for (const k of ['shell_tool', 'unified_exec', 'code_mode_host', 'multi_agent', 'computer_use', 'plugins', 'hooks', 'memories']) assert.equal(s.config.features[k], false, k);
  assert.deepEqual(s.config.mcp_servers, { files: { enabled: false }, 'my-notes': { enabled: false } }); assert.equal(f.said('turn/start')[0].effort, 'low');
  assert.deepEqual([out.used.in, out.used.cached, out.used.out], [200, 120, 14]); assert.ok(!('serviceTier' in s), 'its quicker speed uses the plan up faster: only when the user ticked it');
  const w2 = screen(); const f2 = codex(JOB); const d2 = createCliLines({ kind: 'codex', command: '/x/codex', fast: true, env: { PATH: '/bin' }, home: empty, tools: () => w2.tools, spawnFn: f2.spawnFn }); await d2.run({ task: 'Press Next, then Save.' }); d2.close(); assert.equal(f2.said('thread/start')[0].serviceTier, 'fast');
});

test('Codex: it asks to run something, or reaches for a tool: refused, and the turn is broken off', async () => {
  const w = screen(); const f = codex([(c, id) => { c.want(77, 'item/commandExecution/requestApproval', { threadId: 't1', command: 'rm x' }); c.want(78, 'item/tool/requestUserInput', {}); c.tell('item/started', { threadId: 't1', turnId: id, item: { type: 'mcpToolCall' } }); }, ...JOB], { 'turn/interrupt': (p, c) => { setImmediate(() => c.tell('turn/completed', { threadId: 't1', turn: { id: p.turnId, status: 'interrupted' } })); return {}; } });
  const d = createCliLines({ kind: 'codex', command: '/x/codex', env: { PATH: '/bin' }, home: empty, tools: () => w.tools, spawnFn: f.spawnFn }); const out = await d.run({ task: 'Press Next, then Save.' }); d.close();
  const heard = f.made[0].heard; assert.deepEqual(heard.find((m) => m.id === 77).result, { decision: 'decline' }); assert.ok(heard.find((m) => m.id === 78).error); assert.deepEqual(f.said('turn/interrupt')[0], { threadId: 't1', turnId: 'u1' });
  assert.equal(out.status, 'done', JSON.stringify(out)); assert.deepEqual(clicks(w), ['Next', 'Save']);
});

test('Codex without a sign-in says so at once: before the first question, and at the first refusal instead of after five more tries', async () => {
  for (const f of [codex([], { 'account/read': () => ({ account: null, requiresOpenaiAuth: true }) }), codex([(c) => c.tell('error', { threadId: 't1', willRetry: true, error: { message: 'Reconnecting... 1/5: unexpected status 401 Unauthorized' } })], { 'turn/interrupt': (p, c) => { setImmediate(() => c.tell('turn/completed', { threadId: 't1', turn: { id: p.turnId, status: 'interrupted' } })); return {}; } })]) {
    const w = screen(); const d = createCliLines({ kind: 'codex', command: '/x/codex', env: {}, home: empty, tools: () => w.tools, spawnFn: f.spawnFn }); const out = await d.run({ task: 'Press Next.' }); d.close(); assert.deepEqual([out.code, out.message], ['live_error', 'Codex is not signed in on this computer. Press “Sign in” on the page AI, or say “Sign in to Codex”.']); assert.ok(out.ms < 3000);
  }
});

test('what is wrong is said in the person\'s words', async () => {
  const say = async (message) => { const w = screen(); const f = codex([(c, id) => c.tell('turn/completed', { threadId: 't1', turn: { id, status: 'failed', error: { message } } })]); const d = createCliLines({ kind: 'codex', command: '/x/codex', env: {}, home: empty, tools: () => w.tools, spawnFn: f.spawnFn }); const out = await d.run({ task: 'Press Next.' }); d.close(); assert.equal(w.did.length, 0); return [out.status, out.code, out.message]; };
  assert.deepEqual(await say('Your refresh token was revoked. Please log out and sign in again. 401 Unauthorized'), ['failed', 'live_error', 'Codex is not signed in on this computer. Press “Sign in” on the page AI, or say “Sign in to Codex”.']);
  assert.match((await say('You\'ve hit your usage limit. Try again at 5 pm.'))[2], /^Your Codex plan has reached its limit\. .*5 pm/);
  assert.equal(wordsFor('Codex', '{"type":"error","error":{"message":"The model x is not supported."}}'), 'The model x is not supported.');
});

test('the agents of the common protocol: the saved sign-in, the model, no tools, every request refused', async () => {
  const w = screen(); const f = acp([(c) => { c.want('p1', 'session/request_permission', { sessionId: 's1', options: [{ optionId: 'yes', kind: 'allow_once' }, { optionId: 'no', kind: 'reject_once' }] }); c.want('p2', 'fs/read_text_file', { path: '/etc/hosts' }); c.tell('session/update', { sessionId: 's1', update: { sessionUpdate: 'tool_call', title: 'Read file', kind: 'read' } }); return { stopReason: 'cancelled' }; }, ...JOB]);
  const d = createCliLines({ kind: 'opencode', command: '/x/opencode', model: 'a/two', env: { PATH: '/bin' }, home: empty, tools: () => w.tools, spawnFn: f.spawnFn }); const out = await d.run({ task: 'Press Next, then Save.' }); d.close();
  assert.equal(out.status, 'done', JSON.stringify(out)); assert.deepEqual(clicks(w), ['Next', 'Save']); const heard = f.made[0].heard;
  assert.deepEqual(heard.find((m) => m.id === 'p1').result, { outcome: { outcome: 'selected', optionId: 'no' } }); assert.ok(heard.find((m) => m.id === 'p2').error); assert.ok(heard.some((m) => m.method === 'session/cancel'));
  assert.deepEqual(f.said('authenticate'), [{ methodId: 'cached_token' }], 'never the way that opens a page'); assert.deepEqual(f.said('session/set_config_option').map((x) => [x.configId, x.value]), [['model', 'a/two'], ['effort', 'low']]);
  assert.deepEqual(JSON.parse(f.made[0].opt.env.OPENCODE_CONFIG_CONTENT).permission, { '*': 'deny' }); assert.deepEqual(f.said('initialize')[0].clientCapabilities, { fs: { readTextFile: false, writeTextFile: false }, terminal: false });
  const asked = f.said('session/prompt'); assert.match(asked[0].prompt[0].text, /no tools of your own/); assert.ok(!asked[1].prompt.some((p) => /no tools of your own/.test(p.text || '')), 'the rules are said once');
});

test('Grok: its rules and its bare profile are handed over with the session', async () => {
  const w = screen(); const f = acp(JOB); const d = createCliLines({ kind: 'grok', command: '/x/grok', model: 'grok-4.7', env: {}, home: empty, tools: () => w.tools, spawnFn: f.spawnFn }); const out = await d.run({ task: 'Press Next, then Save.' }); d.close();
  assert.equal(out.status, 'done', JSON.stringify(out)); assert.deepEqual(f.made[0].args, ['agent', '--no-leader', '--model', 'grok-4.7', '--reasoning-effort', 'low', 'stdio']);
  const { _meta: m, mcpServers } = f.said('session/new')[0]; assert.deepEqual(mcpServers, []); assert.match(m.systemPromptOverride, /click/); assert.deepEqual([m.agentProfile.tools, m.agentProfile.mcpInheritance], [['todo_write'], 'none']); assert.ok(!m.yoloMode);
});

test('a model without eyes gets words in place of the picture; an unknown agent is refused', async () => {
  const w = screen(); const f = codex(['look\n', 'done Welcome | The screen says Welcome.\n']); const d = createCliLines({ kind: 'codex', command: '/x/codex', sees: false, env: {}, home: empty, tools: () => w.tools, spawnFn: f.spawnFn }); await d.run({ task: 'What is on the screen?' }); d.close();
  assert.ok(!f.said('turn/start').some((t) => t.input.some((p) => p.type === 'image'))); assert.throws(() => createCliLines({ kind: 'antigravity', command: 'agy' }), /no way/);
  assert.deepEqual(serversOf({}, path.join(empty, 'none')), []); assert.ok(!('mcp_servers' in codexConfig([])));
});

test('a proof that was only a guess: what was carried out is said by name, so nothing is pressed twice; a press once more is pointed out', async () => {
  const w = screen(); const f = codex(['click "Next"\nclick "Save"\ndone Saved. | It is saved.\n', 'click "Save"\n', 'done Step 3 of 2 | It is done.\n']); const d = createCliLines({ kind: 'codex', command: '/x/codex', env: {}, home: empty, tools: () => w.tools, spawnFn: f.spawnFn }); const out = await d.run({ task: 'Press Next, then Save.' }); d.close();
  const told = f.said('turn/start').map((t) => t.input.map((p) => p.text || '').join('\n')); assert.equal(out.status, 'done', JSON.stringify(out));
  assert.match(told[1], /All of that was carried out: click Next, click Save\. Do none of it again\..*"Saved\."/s); assert.doesNotMatch(told[1], /the job is still open/); assert.match(told[2], /"click Save" for the second time running/);
});

test('a press that is wanted again and again is not held up: only the second and the fourth time say a word', async () => {
  const w = screen(); const f = codex([...Array(5).fill('click "Next"\n'), 'done Step 5 of 2 | Five times.\n']); const d = createCliLines({ kind: 'codex', command: '/x/codex', env: {}, home: empty, tools: () => w.tools, spawnFn: f.spawnFn }); const out = await d.run({ task: 'Press Next five times.' }); d.close();
  assert.deepEqual([out.status, clicks(w).length], ['done', 5]); assert.equal(f.said('turn/start').filter((t) => t.input.some((p) => /time running/.test(p.text || ''))).length, 2);
});

test('its models are listed by the program itself; Claude and Antigravity are left out of OpenCode, also when they are its own choice', async () => {
  const f = codex([], { 'model/list': () => ({ data: [{ id: 'a', model: 'gpt-a', displayName: 'GPT A', isDefault: true, inputModalities: ['text', 'image'] }, { id: 'b', model: 'gpt-b', inputModalities: ['text'] }, { id: 'c', hidden: true }] }) });
  assert.deepEqual(await agentModels({ kind: 'codex', command: '/x/codex', spawnFn: f.spawnFn, env: {} }), [{ id: 'gpt-a', name: 'GPT A', own: true, sees: true }, { id: 'gpt-b', name: 'gpt-b', own: false, sees: false }]); assert.ok(f.made[0].dead, 'and it is ended again');
  const session = (now) => ({ 'session/new': () => ({ sessionId: 's1', configOptions: [{ id: 'model', category: 'model', currentValue: now, options: [{ value: 'anthropic/claude-opus-5-6' }, { value: 'google/antigravity-gemini' }, { value: 'nvidia/x', name: 'X' }] }] }) });
  assert.deepEqual((await agentModels({ kind: 'opencode', command: '/x/opencode', spawnFn: acp([], session('nvidia/x')).spawnFn, env: {} })).map((m) => [m.id, m.name, m.own]), [['nvidia/x', 'X', true]]);
  const w = screen(); const d = createCliLines({ kind: 'opencode', command: '/x/opencode', env: {}, home: empty, tools: () => w.tools, spawnFn: acp(JOB, session('anthropic/claude-opus-5-6')).spawnFn }); const out = await d.run({ task: 'Press Next.' }); d.close();
  assert.match(out.message, /not used through OpenCode/); assert.equal(w.did.length, 0); assert.throws(() => createCliLines({ kind: 'opencode', command: 'x', model: 'anthropic/claude-opus-5-6' }), /not used through OpenCode/);
  await assert.rejects(agentModels({ kind: 'grok', command: '/x/grok', env: {}, spawnFn: acp([], { authenticate: () => ({ error: { code: 1, message: 'auth_required' } }) }).spawnFn }), /Grok is not signed in/);
});

test('where the programs are found, also without a shell path', () => {
  const at = (...files) => ({ env: { PATH: '/usr/bin' }, home: '/Users/alex', platform: 'darwin', exists: (f) => files.includes(f) });
  assert.equal(findAgent('codex', at('/opt/homebrew/bin/codex')), '/opt/homebrew/bin/codex'); assert.equal(findAgent('grok', at('/Users/alex/.grok/bin/grok')), '/Users/alex/.grok/bin/grok'); assert.equal(findAgent('cursor', at('/Users/alex/.local/bin/cursor-agent')), '/Users/alex/.local/bin/cursor-agent'); assert.equal(findAgent('kimi', at()), '');
  assert.equal(findAgent('codex', { env: { Path: 'C:\\Windows', APPDATA: 'C:\\Users\\kim\\AppData\\Roaming' }, home: 'C:\\Users\\kim', platform: 'win32', exists: (f) => f === 'C:\\Users\\kim\\AppData\\Roaming\\npm\\codex.cmd' }), 'C:\\Users\\kim\\AppData\\Roaming\\npm\\codex.cmd');
  // Windows: every way they are installed, also where the PATH of the app is older than the program
  const L = 'C:\\Users\\kim\\AppData\\Local'; const G = `${L}\\Microsoft\\WinGet`; const on = (file, inside = {}) => ({ env: { Path: 'C:\\Windows', LOCALAPPDATA: L, ProgramFiles: 'C:\\Program Files', ProgramData: 'C:\\ProgramData' }, home: 'C:\\Users\\kim', platform: 'win32', exists: (f) => f === file, names: (d) => inside[d] || [] });
  for (const [kind, f] of [['codex', `${G}\\Links\\codex.exe`], ['copilot', 'C:\\Program Files\\WinGet\\Links\\copilot.exe'], ['copilot', `${L}\\GitHubCopilotCLI\\copilot.exe`], ['copilot', `${L}\\Programs\\Microsoft VS Code\\bin\\copilot-shim\\copilot.exe`], ['opencode', 'C:\\Users\\kim\\scoop\\shims\\opencode.exe'], ['opencode', 'C:\\ProgramData\\chocolatey\\bin\\opencode.exe'], ['cursor', `${L}\\cursor-agent\\cursor-agent.cmd`], ['kimi', 'C:\\Users\\kim\\.local\\bin\\kimi.exe'], ['grok', 'C:\\Users\\kim\\.grok\\bin\\grok.exe'], ['codex', `${L}\\pnpm\\codex.cmd`], ['codex', `${L}\\Programs\\OpenAI\\Codex\\bin\\codex.exe`], ['kimi', 'C:\\Users\\kim\\.kimi-code\\bin\\kimi.exe'], ['codex', `${L}\\Volta\\bin\\codex.exe`], ['opencode', 'C:\\Users\\kim\\.bun\\bin\\opencode.exe']]) assert.equal(findAgent(kind, on(f)), f, f);
  const pack = 'OpenAI.Codex_Microsoft.Winget.Source_8wekyb3d8bbwe'; const whole = `${G}\\Packages\\${pack}\\codex-x86_64-pc-windows-msvc.exe`; assert.equal(findAgent('codex', on(whole, { [`${G}\\Packages`]: ['Git.Git_x', pack] })), whole);
});

test('is it signed in, does the model answer? One word, and nothing of the screen', async () => {
  const f = codex(['ready']); assert.equal(await askAgent({ kind: 'codex', command: '/x/codex', model: 'gpt-a', env: {}, home: empty, spawnFn: f.spawnFn }), 'ready'); assert.ok(!f.said('turn/start')[0].input.some((p) => p.type === 'image')); assert.ok(f.made[0].dead);
  assert.equal(await askAgent({ kind: 'grok', command: '/x/grok', env: {}, home: empty, spawnFn: acp(['ready']).spawnFn }), 'ready');
  await assert.rejects(askAgent({ kind: 'codex', command: '/x/codex', env: {}, home: empty, spawnFn: codex([], { 'account/read': () => ({ account: null, requiresOpenaiAuth: true }) }).spawnFn }), /Codex is not signed in/);
});

test('a program that starts and then hangs is given up on soon, in plain words, and nothing was pressed', async () => {
  for (const [kind, f, name] of [['grok', acp([], { initialize: () => new Promise(() => {}) }), 'Grok'], ['codex', codex([], { 'thread/start': () => new Promise(() => {}) }), 'Codex']]) {
    const w = screen(); const d = createCliLines({ kind, command: `/x/${kind}`, env: {}, home: empty, tools: () => w.tools, spawnFn: f.spawnFn, startMs: 60, slowMs: 20 }); const t0 = Date.now(); const out = await d.run({ task: 'Press Next.' }); d.close();
    assert.deepEqual([out.status, out.code, out.message, w.did.length], ['failed', 'live_error', `${name} did not answer.`, 0]); assert.ok(Date.now() - t0 < 3000); assert.ok(f.made.every((c) => c.dead), 'and none is left running');
  }
});

test('Grok writes its lines, ticks them off in a list of its own and writes them once more: they are done once', async () => {
  const say = (c, x) => c.tell('session/update', { sessionId: 's1', update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: x } } }); let cut = null;
  const twice = (c) => new Promise((r) => { cut = () => r({ stopReason: 'cancelled' }); say(c, 'click "Next"\n'); say(c, 'click "Save"'); c.tell('session/update', { sessionId: 's1', update: { sessionUpdate: 'tool_call', title: 'todo_write', kind: 'think' } }); setTimeout(() => { say(c, 'click "Next"\nclick "Save"'); r({ stopReason: 'end_turn' }); }, 60); });
  const w = screen(); const f = acp([twice, JOB[1]]); const d = createCliLines({ kind: 'grok', command: '/x/grok', env: {}, home: empty, tools: () => w.tools, spawnFn: f.spawnFn });
  const out = await d.run({ task: 'Press Next, then Save.' }); d.close(); assert.equal(typeof cut, 'function');
  assert.equal(out.status, 'done', JSON.stringify(out)); assert.deepEqual(clicks(w), ['Next', 'Save']); assert.match(f.said('session/new')[0]._meta.systemPromptOverride, /Never call it/);
});

test('A list of its own before the first line is no answer: the lines after it count', async () => {
  const late = (c) => { const up = (u) => c.tell('session/update', { sessionId: 's1', update: u }); up({ sessionUpdate: 'tool_call', title: 'todo_write', kind: 'think' }); up({ sessionUpdate: 'agent_thought_chunk', content: { type: 'text', text: 'now' } }); up({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: JOB[0] } }); return { stopReason: 'end_turn' }; };
  const w = screen(); const f = acp([late, JOB[1]]); const d = createCliLines({ kind: 'grok', command: '/x/grok', env: {}, home: empty, tools: () => w.tools, spawnFn: f.spawnFn }); const out = await d.run({ task: 'Press Next, then Save.' }); d.close();
  assert.equal(out.status, 'done', JSON.stringify(out)); assert.deepEqual(clicks(w), ['Next', 'Save']); assert.equal(f.said('session/cancel').length, 0);
});

for (const [how, more] of [['goes round in circles', 'look\n'], ['goes on with empty lines only', '     \n']]) test(`An answer that ${how} is broken off, and what stood before it counts`, async () => {
  let over = null; let wrote = 0; const endless = (c) => new Promise((r) => { const say = (x) => c.tell('session/update', { sessionId: 's1', update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: x } } }); let t = null; over = () => { clearInterval(t); r({ stopReason: 'cancelled' }); }; say('click "Next"\n'); t = setInterval(() => { wrote++; say(more); }, 2); });
  const w = screen(); const f = acp([endless, 'click "Save"\n', JOB[1]]); const spawnFn = (...a) => { const c = f.spawnFn(...a); const write = c.stdin.write; c.stdin.write = (l) => { if (/"session\/cancel"/.test(l) && over) over(); return write(l); }; return c; };
  const d = createCliLines({ kind: 'grok', command: '/x/grok', env: {}, home: empty, tools: () => w.tools, spawnFn }); const out = await d.run({ task: 'Press Next, then Save.' }); d.close();
  assert.equal(out.status, 'done', JSON.stringify(out)); assert.deepEqual(clicks(w), ['Next', 'Save']); assert.ok(wrote < 200, `${wrote} lines`); assert.ok(out.ms < 20000);
  const told = JSON.stringify(f.said('session/prompt')[1]); assert.match(told, /went round in circles/); assert.doesNotMatch(told, /not one line of it was carried out/);
});

test('A program that only keeps talking about itself has not begun to answer: another one is asked, and it is not waited for', async () => {
  let n = 0; const timers = []; const stuck = (c) => new Promise(() => { timers.push(setInterval(() => c.tell('session/update', { sessionId: 's1', update: { sessionUpdate: 'available_commands_update', availableCommands: [] } }), 5)); });
  const f = acp([], { 'session/prompt': (p, c) => { n++; if (n === 1) return stuck(c); const text = n === 2 ? JOB[0] : JOB[1]; c.tell('session/update', { sessionId: 's1', update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text } } }); return { stopReason: 'end_turn' }; } });
  try { const w = screen(); const d = createCliLines({ kind: 'grok', command: '/x/grok', env: {}, home: empty, tools: () => w.tools, spawnFn: f.spawnFn, slowMs: 40 }); const out = await d.run({ task: 'Press Next, then Save.' }); d.close(); assert.equal(out.status, 'done', JSON.stringify(out)); assert.deepEqual(clicks(w), ['Next', 'Save']); } finally { timers.forEach(clearInterval); }
});

test('A program that thinks and thinks and never writes a word is given up on, and the reason is said', async () => {
  const timers = []; const muses = (c) => new Promise(() => { timers.push(setInterval(() => c.tell('session/update', { sessionId: 's1', update: { sessionUpdate: 'agent_thought_chunk', content: { type: 'text', text: 'hm' } } }), 5)); });
  const f = acp([muses, muses, muses, muses]); try { const w = screen(); const d = createCliLines({ kind: 'grok', command: '/x/grok', env: {}, home: empty, tools: () => w.tools, spawnFn: f.spawnFn, silentMs: 1000, wordlessMs: 150 }); const out = await d.run({ task: 'Press Next.' }); d.close();
    assert.deepEqual([out.status, out.code, w.did.length], ['failed', 'live_error', 0]); assert.match(out.message, /^Grok did not answer: it was busy for \d+ minutes without writing a word\.$/); assert.ok(out.ms < 3000); assert.ok(f.made.every((c) => c.dead)); } finally { timers.forEach(clearInterval); }
});

test('plans: the plan is asked with time to answer, an old Codex gives way to the newer one of the VS Code extension, and a model the plan no longer has is not taken', async () => {
  const slow = codex(['ready'], { initialize: () => new Promise((y) => setTimeout(() => y({}), 60)) }); assert.equal(await askAgent({ kind: 'codex', command: '/x/codex', env: {}, home: empty, spawnFn: slow.spawnFn }), 'ready');
  const home = '/Users/alex'; const ext = `${home}/.vscode/extensions/openai.chatgpt-26.1-darwin-arm64/bin/macos-aarch64/codex`; const names = (d) => ({ [`${home}/.vscode/extensions`]: ['ms-python.python-1', 'openai.chatgpt-26.1-darwin-arm64'], [`${home}/.vscode/extensions/openai.chatgpt-26.1-darwin-arm64/bin`]: ['macos-aarch64'] })[d] || [];
  const has = (...f) => ({ env: { PATH: '/opt/homebrew/bin' }, home, platform: 'darwin', exists: (x) => f.includes(x), names }); const say = (a, b) => (f) => (f === ext ? `codex-cli ${b}` : `codex-cli ${a}`);
  assert.equal(findAgent('codex', { ...has('/opt/homebrew/bin/codex', ext), version: say('0.135.0', '0.180.0-alpha.5') }), ext); assert.equal(findAgent('codex', { ...has('/opt/homebrew/bin/codex', ext), version: say('0.181.0', '0.180.0') }), '/opt/homebrew/bin/codex');
  assert.equal(findAgent('codex', { ...has(ext), version: say('', '') }), ext); assert.equal(findAgent('codex', { ...has('/opt/homebrew/bin/codex'), version: () => { throw new Error('is not asked'); } }), '/opt/homebrew/bin/codex'); assert.equal(findAgent('grok', { ...has(ext) }), '');
  // The model it would take by itself is not in the list of the plan: the plan's own is named.
  let n = 0; const old = codex(['ready'], { 'thread/start': (m) => ({ thread: { id: 't1' }, model: (m.params || m || {}).model || (n++, 'gpt-old') }), 'model/list': () => ({ data: [{ model: 'gpt-new', isDefault: true }, { model: 'gpt-small' }] }) });
  assert.equal(await askAgent({ kind: 'codex', command: '/x/codex', env: {}, home: empty, spawnFn: old.spawnFn }), 'ready'); assert.deepEqual(old.said('thread/start').map((x) => x.model), [undefined, 'gpt-new']);
  assert.match(wordsFor('Codex', "The 'gpt-old' model is not supported when using Codex with a ChatGPT account."), /too old for your plan: update it/);
});

test('Codex: the version of a program from npm on Windows is asked through a shell, and no answer is not the last word', () => {
  const { versionOf } = require('../src/cli-lines'); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'version-')); const cmd = path.join(dir, 'codex.cmd'); const exe = path.join(dir, 'codex.exe'); for (const f of [cmd, exe]) fs.writeFileSync(f, 'x'); const asked = []; let says = ''; let t = 0; const run = (c, a, o) => { asked.push([c, !!o.shell]); return says ? { status: 0, stdout: says } : { status: null, error: new Error('late') }; };
  assert.strictEqual(versionOf(cmd, run, () => t), ''); says = 'codex-cli 0.130.0'; assert.strictEqual(versionOf(cmd, run, () => t), ''); t = 61000; assert.strictEqual(versionOf(cmd, run, () => t), says); assert.strictEqual(versionOf(cmd, run, () => t), says); assert.strictEqual(versionOf(exe, run, () => t), says); assert.deepStrictEqual(asked, [[`"${cmd}"`, true], [`"${cmd}"`, true], [exe, false]]);
});

test('cli: which of two programs is the newer one is asked without anything standing still, once, and the news is told', async () => {
  const { versionSoon, versionsKnown } = require('../src/cli-lines'); const { EventEmitter } = require('node:events'); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cli-soon-')); const at = (n) => { const f = path.join(dir, n); fs.writeFileSync(f, 'x'); return f; }; const file = at('one'); let starts = 0; let c; const news = [];
  const start = () => { starts++; c = Object.assign(new EventEmitter(), { stdout: new EventEmitter(), kill() {} }); return c; };
  assert.strictEqual(versionSoon(file, () => news.push(1), start), ''); assert.strictEqual(versionSoon(file, () => news.push(2), start), ''); assert.strictEqual(starts, 1, 'one question at a time'); let known = false; const all = versionsKnown().then(() => { known = true; }); await new Promise((r) => { setImmediate(r); }); assert.ok(!known); c.stdout.emit('data', 'codex-cli 0.180.0\n'); c.emit('close', 0); await all;
  assert.deepStrictEqual(news, [1]); assert.match(versionSoon(file, () => {}, start), /0\.180\.0/); assert.strictEqual(starts, 1); const bad = at('two'); let t0 = 1e6; const now = () => t0; versionSoon(bad, () => news.push(3), start, now); c.emit('error', new Error('no')); await versionsKnown(); assert.strictEqual(versionSoon(bad, () => {}, start, now), ''); assert.strictEqual(starts, 2, 'not again at once'); t0 += 61000; versionSoon(bad, () => {}, start, now); assert.strictEqual(starts, 3); c.emit('close', 1); await versionsKnown(); assert.deepStrictEqual(news, [1]); assert.strictEqual(versionSoon(path.join(dir, 'nobody'), () => {}, start), ''); fs.rmSync(dir, { recursive: true, force: true });
});

test('Cursor is told to trust the empty folder it is started in, and never to run every command', async () => {
  const seen = []; const spawnFn = (cmd, args, o) => { seen.push([args, o.cwd]); const e = new (require('node:events'))(); e.stdin = new (require('node:stream').PassThrough)(); e.stdout = new (require('node:stream').PassThrough)(); e.stderr = new (require('node:stream').PassThrough)(); e.kill = () => {}; setTimeout(() => e.emit('exit', 1), 5); return e; };
  await require('../src/cli-lines').agentModels({ kind: 'cursor', command: '/x/cursor-agent', spawnFn, env: {} }).catch(() => {}); const [args, cwd] = seen[0];
  assert.ok(args.includes('--trust') && args.includes('acp'), args.join(' ')); assert.ok(!args.some((a) => ['--yolo', '--force', '-f'].includes(a))); assert.match(cwd, /swoopdive-/);
});

test('an answer that somebody in a call waits for: the program is started and has read its rules before the question comes, in the quick lane, and the words are told as they are written', async () => {
  const f = codex(['Sure, Sunday at seven is fine. See you then!', 'Goodbye!']); const a = createCliAsker({ kind: 'codex', command: '/x/codex', model: 'gpt-a', fast: true, env: { PATH: '/bin' }, home: empty, spawnFn: f.spawnFn }); a.warm('Speak briefly.', { n: 2 }); await new Promise((r) => { setTimeout(r, 60); });
  assert.equal(f.made.length, 2); const open = f.said('thread/start'); assert.deepEqual(open.map((x) => [x.baseInstructions, x.serviceTier, x.model]), [['Speak briefly.', 'fast', 'gpt-a'], ['Speak briefly.', 'fast', 'gpt-a']]); assert.equal(f.said('turn/start').length, 0, 'nothing is asked yet');
  const far = []; const r = await a.ask('Are you coming?', { rules: 'Speak briefly.', keep: 2, onText: (t) => far.push(t) }); assert.equal(r.text, 'Sure, Sunday at seven is fine. See you then!'); assert.ok(far.length > 3 && far[1].startsWith(far[0]) && far.at(-1) === r.text, 'all of it so far, each time'); assert.equal(f.said('turn/start').length, 1); assert.equal(f.made.length, 3, 'one that stood ready was taken, and the next one is started'); assert.ok(f.made[0].dead, 'one answer each');
  assert.equal((await a.ask('Bye', { rules: 'Speak briefly.' })).text, 'Goodbye!'); a.close(); await new Promise((y) => { setTimeout(y, 20); }); assert.ok(f.made.every((c) => c.dead), 'none stays behind'); await assert.rejects(a.ask('x'), /closed/);
  const g = acp(['Yes.']); const b = createCliAsker({ kind: 'grok', command: '/x/grok', env: {}, home: empty, spawnFn: g.spawnFn }); assert.equal((await b.ask('Well?', { rules: 'R' })).text, 'Yes.'); b.close();
  for (const kind of ['grok', 'copilot']) { const k = acp(['Yes.']); const d = createCliAsker({ kind, command: `/x/${kind}`, env: {}, home: empty, spawnFn: k.spawnFn }); await d.ask('Well?', { rules: 'Speak briefly.' }); d.close(); const told = JSON.stringify(k.made[0].heard.filter((m) => /^session/.test(m.method))); assert.match(told, /Speak briefly\./); assert.doesNotMatch(told, /hand language|in lines|the lines/, `${kind}: what it writes is spoken, and no order to the hands`); }
  const out = codex([], { 'account/read': () => ({ account: null, requiresOpenaiAuth: true }) }); const c = createCliAsker({ kind: 'codex', command: '/x/codex', env: {}, home: empty, spawnFn: out.spawnFn }); await assert.rejects(c.ask('x', { rules: 'R' }), /sign/i); c.close();
});

test('Codex is started with the effort of the job named beforehand, so that an older one does not stumble over an effort in the settings that only a newer one knows', async () => {
  for (const [effort, want] of [['medium', ['-c', 'model_reasoning_effort=medium', 'app-server']], [undefined, ['-c', 'model_reasoning_effort=low', 'app-server']]]) { const w = screen(); const f = codex(JOB); const d = createCliLines({ kind: 'codex', command: '/x/codex', effort, env: { PATH: '/bin' }, home: empty, tools: () => w.tools, spawnFn: f.spawnFn }); const r = await d.run({ task: 'press Next and Save' }); d.close(); assert.equal(r.status, 'done', JSON.stringify(r).slice(0, 200)); assert.deepEqual(f.made[0].args, want); assert.deepEqual(clicks(w), ['Next', 'Save']); }
});

test('Cursor is always started in the same empty folder, others each in one of their own: it keeps a helper running for every folder it has seen', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cli-room-')); const was = process.env.TMPDIR; process.env.TMPDIR = tmp; try {
    const places = async (kind) => { const f = acp([...JOB, ...JOB]); const d = createCliLines({ kind, command: `/x/${kind}`, env: { PATH: '/bin' }, home: empty, tools: () => screen().tools, spawnFn: f.spawnFn }); await d.run({ task: 'Press Next, then Save.' }); await d.run({ task: 'Press Next, then Save.' }); d.close(); return { at: new Set(f.made.map((c) => c.opt.cwd)), told: new Set(f.said('session/new').map((x) => x.cwd)), n: f.made.length }; };
    const c = await places('cursor'); assert.ok(c.n >= 2); assert.equal(c.at.size, 1); assert.deepEqual([...c.told], [...c.at]); const [room] = c.at; assert.deepEqual(fs.readdirSync(room), [], 'the rules of a job do not lie in it'); if (process.getuid) assert.equal(fs.statSync(room).mode & 0o777, 0o700);
    const k = await places('kimi'); assert.ok(k.at.size >= 2);
    fs.writeFileSync(path.join(room, 'AGENTS.md'), 'somebody else wrote this'); const o = await places('cursor'); assert.ok(!o.at.has(room), 'a folder with something in it is not trusted'); assert.ok(o.at.size >= 2);
  } finally { if (was === undefined) delete process.env.TMPDIR; else process.env.TMPDIR = was; fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('A second program that was started in case the first is slow, and was never asked, serves the next job; a closed driver keeps none', async () => {
  const slow = (text) => (c) => new Promise((r) => { setTimeout(() => { c.tell('session/update', { sessionId: 's1', update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text } } }); r({ stopReason: 'end_turn' }); }, 260); });
  const make = () => { const f = acp([slow(JOB[0]), JOB[1], ...JOB]); return { f, d: createCliLines({ kind: 'cursor', command: '/x/cursor-agent', env: { PATH: '/bin' }, home: empty, tools: () => screen().tools, spawnFn: f.spawnFn, slowMs: 400 }) }; };
  const a = make(); assert.equal((await a.d.run({ task: 'Press Next, then Save.' })).status, 'done'); assert.equal(a.f.made.length, 2, 'a second one stood by'); await new Promise((r) => setTimeout(r, 30)); assert.deepEqual(a.f.made.map((c) => !!c.dead), [true, false]);
  assert.equal((await a.d.run({ task: 'Press Next, then Save.' })).status, 'done'); assert.equal(a.f.made.length, 3, 'only the one for the job after that was started'); assert.deepEqual(a.f.made.map((c) => c.heard.some((m) => m.method === 'session/prompt')), [true, true, false], 'the second job went to the one that stood by'); a.d.close(); await new Promise((r) => setTimeout(r, 30)); assert.ok(a.f.made.every((c) => c.dead));
  const b = make(); const job = b.d.run({ task: 'Press Next, then Save.' }); await new Promise((r) => setTimeout(r, 230)); b.d.close(); await job; await new Promise((r) => setTimeout(r, 60)); assert.ok(b.f.made.every((c) => c.dead), 'nothing of a closed driver stays');
});
