'use strict';
require('./helpers/seal');
/**
 * What was written and has not gone out (src/unsent.js): nobody is told "it is posted" when nothing was pressed, a clear yes means the text that was left open, and a draft stays one while it is changed.
 * The whole way: the talk of the app, its rules, the driver and the hands on a made-up page; the AI is a function, and no network is used.
 */
const test = require('node:test'); const assert = require('node:assert'); const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const core = require('..'); const mcp = require('../src/mcp'); const { createService } = require('../app/lib/service'); const { createStore } = require('../app/lib/store'); const sending = require('../src/sending'); const { computer, button } = require('./helpers/computer');
const W = require('./helpers/world'); const { B, T, sleep } = W; const { screen, createChatDriver, createClaudeDriver } = W();

const TEXT = 'We rowed across the lake before breakfast.'; const MORE = 'The water was like glass.';
/** A page where something is written and posted. `name`: what its button is called; `more`: what else lies beside it. */
function page({ name = 'Post', more = [], text = '' } = {}) {
  const w = screen([]); Object.assign(w, { posted: [], text, open: !!text });
  const draw = () => { w.focus = w.open ? { kind: 'text area', label: 'Your text', value: w.text, frame: { x: 360, y: 128, w: 80, h: 24 } } : null; w.set(w.open ? [T('New post', 400, 20), { kind: 'text area', label: 'Your text', x: 400, y: 140, value: w.text, focused: true, page: true }, B('Photos', 200, 300, { page: true }), B(name, 500, 200, { page: true }), ...more] : [T('Home', 400, 20), B('New post', 100, 60, { page: true }), T('Sam: Good morning, all', 400, 120), ...w.posted.map((p, i) => T(`You: ${p}`, 400, 240 + i * 60))]); };
  w.onDid = (k, hit, o) => {
    if (k === 'click' && hit && hit.label === 'New post') { w.open = true; w.text = ''; } else if (k === 'click' && hit && hit.label === name && w.text) { w.posted.push(w.text); w.text = ''; w.open = false; } else if (k === 'type' && w.open) w.text += String(o.text); draw();
  }; draw(); return w;
}
const sse = (s) => new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: s } }] })}\n\ndata: [DONE]\n\n`, { headers: { 'content-type': 'text/event-stream' } });
const tidy = []; test.after(() => { for (const d of tidy) fs.rmSync(d, { recursive: true, force: true }); });
/** The app with a made-up AI: `ai(words, n)` gets the newest message and answers with lines. */
async function talk(t, w, ai, { sends = 'auto' } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'unsent-')); tidy.push(dir); const store = createStore({ dir, cipher: { encrypt: (s) => s, decrypt: (s) => s } }); store.set({ sends, approvals: 'task', talks: 'off', services: [{ id: 'made', url: 'https://ai.example.org/v1', model: 'm', format: 'openai', sees: false }], service: 'made' }); store.setKey('service:made', 'svc_0123456789'); store.set({ backend: 'service' });
  const me = { heard: [], events: [] }; const was = global.fetch; global.fetch = async (u, q) => { assert.match(String(u), /ai\.example\.org/); const all = JSON.parse(q.body).messages; const c = all[all.length - 1].content; const words = typeof c === 'string' ? c : c.map((x) => x.text || '').join('\n'); if (/^The talk, oldest first:/.test(words)) return sse('nothing'); /* what it keeps of the talk for itself is no part of the job */ me.heard.push(words); return sse(`${await ai(words, me.heard.length)}\n`); };
  const badge = { pointer() {}, move() {}, pulse() {}, show() {}, hide() {}, dim() {}, click() {}, pid: async () => 777, drawn: () => [] };
  const s = createService({ core, tools: { createBadge: () => badge, createSign: () => ({ hud: {} }), askWithDialog: async () => false, createSwoopDiveTools: (o) => mcp.createSwoopDiveTools({ ...o, badge, agentOptions: { ...(o.agentOptions || {}), ...w.parts } }) }, store, cipher: null, dir, platform: 'darwin', installed: async () => false, emit: (e) => me.events.push(e), access: { list: () => [], open() {} }, entry: { command: '/usr/bin/true', args: [], env: {} }, claudeFile: path.join(dir, 'c.json'), ears: { able: () => false, start: async () => ({ ok: false }), close() {} }, agentOptions: w.parts });
  t.after(() => { global.fetch = was; try { s.close(); } catch (_) {} });
  me.say = async (words) => { me.heard.length = 0; me.events.length = 0; const r = await s.say(words, { spoken: true }); assert.ok(r.ok, r.error); for (const t0 = Date.now(); s.busy(); await sleep(5)) assert.ok(Date.now() - t0 < 20000, `${words}: it does not end`); const end = me.events.filter((e) => e.kind === 'ended').pop() || {}; return { status: end.status, message: end.message, asked: me.heard.length, heard: [...me.heard] }; };
  return me;
}
const WRITES = `click New post\ntype ${TEXT}`; const LEFT = `done ${TEXT.slice(0, 20)} | The post is written and not posted yet.`; const back = (q) => /Not the end yet/.test(q);

test('unsent: "it is posted" without a press goes back to the AI once, and it posts then', async (t) => {
  for (const sends of ['auto', 'ask']) for (const claim of ['done | The post is posted.', `done ${TEXT.slice(0, 20)} | The post is posted.`, 'done | Der Beitrag ist veröffentlicht.']) {
    const w = page(); let part = 0; const ai = (q) => (part === 0 ? WRITES : part === 1 ? LEFT : back(q) ? 'click Post' : w.posted.length ? `done You: ${TEXT.slice(0, 20)} | The post is posted.` : claim); const me = await talk(t, w, (q) => { const a = ai(q); part++; return a; }, { sends });
    const one = await me.say('Write a post about the lake, but let me see it first.'); assert.deepStrictEqual([one.status, w.posted.length], ['done', 0], claim);
    const two = await me.say('Post it.'); assert.deepStrictEqual(w.posted, [TEXT], `${sends} ${claim}`); assert.strictEqual(two.heard.filter(back).length, 1); assert.deepStrictEqual([two.status, two.message], ['done', 'The post is posted.']);
  }
});

test('unsent: who says it a second time without having pressed anything is not believed: the user hears that it is not sent', async (t) => {
  for (const order of ['Post it.', 'Yes.']) { const w = page(); let n = 0; const me = await talk(t, w, () => [WRITES, LEFT][n++] || 'done | The post is posted.');
    await me.say('Write a post about the lake, but let me see it first.'); const r = await me.say(order); assert.strictEqual(r.status, 'failed', order); assert.match(r.message, /^It is not sent: nothing was pressed/); assert.ok(r.asked <= 3, `${order}: asked ${r.asked} times`); assert.strictEqual(w.posted.length, 0);
    const again = await me.say('Do it.'); assert.match(again.heard[0], /Their words now are their yes to that/, 'what was owed is still meant'); }
});

test('unsent: what others sent is told as it is, and the rest of an answer stays when the claim in it is put right', async (t) => {
  const w = page(); let n = 0; const me = await talk(t, w, () => [WRITES, `done ${TEXT.slice(0, 20)} | Sam sent a greeting. The answer is written and not posted yet.`][n++] || 'done | Sam has sent a second one. “It is posted.” stands in it. The answer is posted.'); const one = await me.say('Read what Sam sent and draft an answer'); assert.deepStrictEqual([one.asked, one.message], [2, 'Sam sent a greeting. The answer is written and not posted yet.']);
  const two = await me.say('Did Sam send the plan?'); assert.strictEqual(two.asked, 1); const r = await me.say('Post it.'); assert.deepStrictEqual([r.status, r.message], ['failed', 'Sam has sent a second one. “It is posted.” stands in it. It is not sent: nothing was pressed in this job that could send it. The text is still open.']);
});

test('unsent: a bare yes after an answer without a question means the text that was left open', async (t) => {
  for (const sends of ['auto', 'ask']) for (const yes of ['Yes.', 'ok', 'Go ahead', 'Ja', 'হ্যাঁ']) {
    const w = page(); let n = 0; const me = await talk(t, w, () => [WRITES, LEFT, 'click Post', `done You: ${TEXT.slice(0, 20)} | It is posted.`][n++], { sends }); await me.say('Write a post about the lake, but let me see it first.');
    const r = await me.say(yes); assert.match(r.heard[0], /You had told the user: “The post is written and not posted yet\.”.*Their words now are their yes to that\./s, `${sends} ${yes}`); assert.deepStrictEqual(w.posted, [TEXT], `${sends} ${yes}`);
  }
});

test('unsent: who quotes an addition that was never written hears it once, and is not believed after that', async (t) => {
  const more = 'The water was like glass.'; const lie = `done | The post now ends with “${more}” – not posted yet.`; const first = [WRITES, LEFT];
  let w = page(); let n = 0; let me = await talk(t, w, () => [...first, lie, `type ${more}`, `done | The post now ends with “${more}” It is not posted yet.`][n++] || 'done | Done.'); await me.say('Write a post about the lake, but let me see it first'); let r = await me.say(`Add: ${more}`); assert.match(r.heard[1], /you quote a text as if it stood there/); assert.ok(w.text.includes(more), w.text); assert.deepStrictEqual([r.status, r.asked, w.posted], ['done', 3, []]);
  w = page(); n = 0; me = await talk(t, w, () => [...first][n++] || lie); await me.say('Write a post about the lake, but let me see it first'); r = await me.say(`Add: ${more}`); assert.deepStrictEqual([r.status, r.message, r.asked], ['failed', 'Nothing was written in this job: the text that was left open stands there as it was. It is not sent yet.', 2]);
  // What stands there may be quoted, also in part, and what is said to be missing as well.
  for (const say of [`The post still reads “${TEXT}”`, `It begins with “${TEXT.slice(0, 14)}…”`, `I have not added “${more}” because you stopped me.`]) { w = page(); n = 0; me = await talk(t, w, () => [...first][n++] || `done | ${say}`); await me.say('Write a post about the lake, but let me see it first'); r = await me.say(`Keep it as it is, without ${more}`); assert.deepStrictEqual([r.status, r.asked, r.message], ['done', 1, say]); }
});

test('unsent: a text that the answer quotes is no part of its question, and a yes to it means the text', async (t) => {
  const { waitsFor } = require('../src/sending'); const on = (said) => waitsFor({ said });
  for (const q of ['It is in the box, unsent: "We watched the geese come in while it rained." Shall I press Post?', 'I wrote “How we met, and where we go next.” Shall I send it?', 'Shall I post “Who wants to buy my old bike this week”?', 'The mail says: «Dove siamo e come stiamo.» Shall I send it?', 'Shall I press “Post”?', 'Shall I post “All done.” now?']) assert.strictEqual(on(q), 'send', q);
  for (const q of ['I wrote “We will send the plan.” Which photo do you want?', 'The list says “Please send milk to Ana.” Shall I add bread?', 'Where shall I post “The geese are back on the lake”?']) assert.strictEqual(on(q), 'ask', q); assert.strictEqual(on('The order reads “Where is my parcel, please.” Shall I buy it?'), 'pay');
  for (const sends of ['auto', 'ask']) {
    const w = page(); let n = 0; const text = 'We watched the geese come in while it rained.'; const me = await talk(t, w, () => [`click New post\ntype ${text}`, `done ${text.slice(0, 20)} | It is in the box, unsent: "${text}" Shall I press Post?`, 'NOTFORME', 'click Post', 'done You: We watched | The post is up.'][n++] || 'done | Done.', { sends });
    await me.say('Write a post about the geese, but let me see it first'); const r = await me.say('Yes.'); assert.deepStrictEqual([sends, r.status, w.posted], [sends, 'done', [text]]);
  }
  const w = page(); let n = 0; const ask = 'Who is coming along to the lake tonight?'; const me = await talk(t, w, () => [`click New post\ntype ${ask}`, `done ${ask.slice(0, 20)} | The post reads “${ask}”`, 'click Post', `done | Posted: “${ask}”`][n++] || 'done | Done.'); await me.say('Write a post that asks who comes along tonight, but let me see it first'); await me.say('Yes.'); assert.deepStrictEqual(w.posted, [ask]);
});

test('unsent: "saved" without a step is asked about once; a file that the order names is looked for by the hands themselves', async () => {
  const { createUnsent } = require('../src/unsent'); const un = createUnsent(); un.begin({ order: 'Save the list' }); assert.match(await un.doubt('The list is saved.'), /nothing was done on the screen/); assert.strictEqual(await un.doubt('The list is saved.'), ''); assert.match(un.truth('The list is saved.').message, /^The list is saved\. \(Nothing was done on the screen in this job/);
  un.begin({ order: 'Save the list as list.txt' }); assert.strictEqual(await un.doubt('The list is saved.', '', true), ''); un.begin({ order: 'Save the list' }); un.acted(); assert.strictEqual(await un.doubt('The list is saved.'), '');
});

test('unsent: an idle answer to that yes is not the end either', async (t) => {
  const w = page(); let n = 0; const me = await talk(t, w, (q) => { n++; return n === 1 ? WRITES : n === 2 ? LEFT : back(q) ? 'click Post' : w.posted.length ? `done You: ${TEXT.slice(0, 20)} | It is posted.` : 'done | All right.'; });
  await me.say('Write a post about the lake, but let me see it first.'); const r = await me.say('Yes.'); assert.strictEqual(r.heard.filter(back).length, 1); assert.deepStrictEqual(w.posted, [TEXT]);
});

test('unsent: praise, thanks, a question about something else and another job in between are no yes to it', async (t) => {
  const YES = /Their words now are their yes to that/;
  for (const words of ['Thanks', 'Great', 'Nice, thank you', 'No', 'I will read it later']) { const w = page(); let n = 0; const me = await talk(t, w, () => [WRITES, LEFT][n++] || 'done | Fine.'); await me.say('Write a post about the lake, but let me see it first.'); const r = await me.say(words); assert.doesNotMatch(r.heard[0], YES, words); assert.strictEqual(r.asked, 1, `${words}: ${r.heard[1]}`); assert.strictEqual(w.posted.length, 0); }
  { const w = page(); let n = 0; const me = await talk(t, w, () => [WRITES, `done ${TEXT.slice(0, 20)} | The post is written and not posted yet. Shall I add a photo of the lake?`][n++] || 'done | Which photo?'); await me.say('Write a post about the lake, but let me see it first.'); const r = await me.say('Yes.'); assert.doesNotMatch(r.heard[0], YES); }
  { const w = page({ name: 'Share' }); let n = 0; const me = await talk(t, w, () => [WRITES, `done ${TEXT.slice(0, 20)} | The note is written.`][n++] || 'done | Fine.'); await me.say('Write a note about the lake'); const r = await me.say('ok'); assert.doesNotMatch(r.heard[0] || '', YES, 'a note beside a button that could share it'); assert.strictEqual(w.posted.length, 0); }
  { const w = page(); let n = 0; const me = await talk(t, w, () => [WRITES, LEFT, 'done | The lake is 40 metres deep.'][n++] || 'done | Fine.'); await me.say('Write a post about the lake, but let me see it first.'); await me.say('How deep is the lake?'); const r = await me.say('Yes.'); assert.doesNotMatch(r.heard[0], YES); }
});

test('unsent: what is added to a draft leaves it a draft, in "Auto" too; a new post goes out at once', async (t) => {
  for (const order of ['Add that the water was like glass.', 'Bitte etwas länger.', 'Put in something about the water']) {
    const w = page(); let n = 0; const me = await talk(t, w, (q) => [WRITES, LEFT, `type ${MORE}\nclick Post`][n++] || (/call this a draft/.test(q) ? 'done The water was like glass | It is added, and the post is still open.' : 'done | It is added.')); await me.say('Write a post about the lake, but let me see it first.');
    const r = await me.say(order); assert.strictEqual(w.posted.length, 0, order); assert.strictEqual(w.text, TEXT + MORE); assert.ok(r.heard.some((q) => /call this a draft/.test(q)), order);
  }
  for (const order of ['Write a new post that says: The shop is open again on Sunday.', 'Post it.', 'Add that the water was like glass and post it.']) {
    const w = page(); let n = 0; const me = await talk(t, w, () => [WRITES, LEFT, /new/.test(order) ? 'click New post\ntype The shop is open again on Sunday.\nclick Post' : /^Add/.test(order) ? `type ${MORE}\nclick Post` : 'click Post', 'done You: | It is posted.'][n++] || 'done | It is posted.'); await me.say('Write a post about the lake, but let me see it first.'); if (/new/.test(order)) { w.open = false; w.onDid('none'); }
    await me.say(order); assert.strictEqual(w.posted.length, 1, order);
  }
});

test('unsent: a plain order goes out at once, without a word more to the AI', async (t) => {
  for (const order of [`Write a new post that says: ${TEXT}`, 'Write a post about the lake']) { const w = page(); const me = await talk(t, w, (q, n) => (n === 1 ? `${WRITES}\nclick Post` : `done You: ${TEXT.slice(0, 20)} | The post is posted.`)); const r = await me.say(order); assert.deepStrictEqual([w.posted.length, r.status, r.message, r.asked], [1, 'done', 'The post is posted.', 2], order); assert.ok(!r.heard.some(back)); }
});

test('unsent: what others sent, and what went out in the job before, costs no extra question', async (t) => {
  for (const [order, answer] of [['What did Sam send?', 'Sam sent: Good morning, all.'], ['Is my post out?', 'Your post is not there.'], ['Has Ana sent the file?', 'Yes, Ana has sent it.'], ['Tell me when the parcel was sent', 'It was sent on Monday.']]) { const w = page(); const me = await talk(t, w, () => `done | ${answer}`); const r = await me.say(order); assert.deepStrictEqual([r.asked, r.status, r.message], [1, 'done', answer], order); }
  const w = page(); let n = 0; const me = await talk(t, w, () => [`${WRITES}\nclick Post`, `done You: ${TEXT.slice(0, 20)} | It is posted.`][n++] || 'done | It is posted already.'); await me.say('Write a post about the lake'); for (const again of ['Post it.', 'Thanks']) { const r = await me.say(again); assert.deepStrictEqual([r.asked, r.message], [1, 'It is posted already.'], again); }
});

test('unsent: buttons such as Reply, Share and Schedule are held for a draft where they let it go, and free elsewhere', async () => {
  const box = (o = {}) => ({ kind: 'text area', role: 'AXTextArea', label: 'Your text', value: TEXT, x: 300, y: 100, w: 400, h: 60, ...o });
  const press = async (task, controls, name) => { const pc = computer({ controls }); await pc.begin(task); const r = await pc.do('click', { name }); await pc.end(); return [r.ok === true, pc.clicks()]; };
  for (const name of ['Reply', 'Reply all', 'Share', 'Share now', 'Comment', 'Schedule', 'Antworten']) {
    assert.deepStrictEqual(await press('Draft a post about the lake', [box(), button(name, 480, 160)], name), [false, 0], `${name} beside the text`);
    assert.deepStrictEqual(await press('Write a post about the lake', [box(), button(name, 480, 160)], name), [true, 1], `${name}: no draft`);
    assert.deepStrictEqual(await press('Draft a reply to Ana', [button(name, 480, 160)], name), [true, 1], `${name} opens the place to write in`);
    assert.deepStrictEqual(await press('Draft a post about the lake', [box(), button('Post', 480, 160), button(name, 480, 220)], name), [true, 1], `${name} is another thing where Post stands beside the text`);
  }
  const asks = Object.assign((what) => what === 'send', { given: () => false, reads: (what) => what === 'send' }); const asked = async (controls) => { const pc = computer({ controls, deps: { asksFirst: asks } }); await pc.begin('Write to Ana that I come on Friday'); const r = await pc.do('click', { name: 'Reply' }); await pc.end(); return r.ok === true; };
  assert.deepStrictEqual([await asked([box(), button('Reply', 480, 160)]), await asked([button('Reply', 480, 160)])], [false, true], '"Ask before sending" asks about it where a text stands beside it, and not where it opens one');
  for (const name of ['Next', 'Save', 'Done', 'Weiter']) assert.deepStrictEqual(await press('Draft a post about the lake', [box(), button(name, 480, 160)], name), [true, 1], name);
});

test('unsent: in "Ask before sending" a text with a Return at its end is held whole, and the AI hears that it does not stand there', async () => {
  const chat = { name: 'WhatsApp', bundleId: 'net.whatsapp.WhatsApp', pid: 7 }; const asks = Object.assign((what) => what === 'send', { given: () => false, reads: (what) => what === 'send' }); const field = { kind: 'text area', role: 'AXTextArea', label: 'Message to Kim', value: '', x: 300, y: 100, w: 400, h: 60 };
  const pc = computer({ controls: [field], front: chat, focus: { kind: field.kind, role: field.role, label: field.label, value: '', frame: { x: 100, y: 70, w: 400, h: 60 } }, deps: { asksFirst: asks } }); await pc.begin('Write to Kim that I am late'); const r = await pc.do('type', { text: 'I am late\n' }); assert.strictEqual(pc.calls.filter((c) => c[0] === 'type').length, 0);
  assert.match(r.reason, /^The user wants to be asked before anything is sent.*so this was not pressed and nothing of the text was typed: it does not stand there\. Type it without that Return/); assert.ok((await pc.do('type', { text: 'I am late' })).ok); const key = await pc.do('key', { combo: 'return' }); await pc.end(); assert.match(key.reason, /so this was not pressed\. Leave it open as it is/);
});

test('unsent: a link or a group with a long name is clicked by its whole words, and by its beginning with "…"', async () => {
  const full = 'Sam: We met at the bakery at seven and carried the bread to the old mill by the river.'; const cut = (n) => `${full.slice(0, n - 1)}…`;
  for (const [kind, role] of [['link', 'AXLink'], ['group', 'AXGroup']]) for (const name of [full, cut(60), cut(40), `${full.slice(0, 30)}...`]) { const pc = computer({ controls: [button('Home', 60, 40), { kind, role, label: cut(60), x: 300, y: 200, w: 400, h: 30 }] }); await pc.begin('open it'); const r = await pc.do('click', { name }); await pc.end(); assert.ok(r.ok && pc.clicks() === 1, `${kind} by ${name}: ${r.reason}`); }
  const two = [{ kind: 'link', role: 'AXLink', label: cut(60), x: 300, y: 200, w: 400, h: 30 }, { kind: 'link', role: 'AXLink', label: cut(60), x: 300, y: 300, w: 400, h: 30 }]; const pc = computer({ controls: two }); await pc.begin('open it'); const r = await pc.do('click', { name: full }); await pc.end(); assert.ok(!r.ok && pc.clicks() === 0, 'two that begin alike: not guessed');
  for (const name of ['Sam…', 'We met at the bakery…', 'Sam: We met at the station…']) { const q = computer({ controls: [{ kind: 'link', role: 'AXLink', label: cut(60), x: 300, y: 200, w: 400, h: 30 }] }); await q.begin('open it'); const x = await q.do('click', { name }); await q.end(); assert.ok(!x.ok && q.clicks() === 0, name); }
});

test('unsent: the same holds for an AI that calls the tools itself', async () => {
  for (const ends of ['tool', 'words']) for (const learns of [true, false]) {
    const w = page(); const asked = []; let n = 0; const call = (name, a) => ({ tool_calls: [{ index: 0, id: `c${n}`, function: { name, arguments: JSON.stringify(a) } }] });
    const fetchFn = async (u, q) => { const all = JSON.parse(q.body).messages; const c = JSON.stringify(all.slice(all.findLastIndex((x) => x.role === 'assistant') + 1)); asked.push(c); n++; const end = ends === 'tool' ? call('swoopdive_finish', { result: TEXT.slice(0, 20), say: 'The post is posted.' }) : { content: 'The post is posted.' };
      const d = n === 1 ? call('swoopdive_start', { task: 'post it', steps: [{ action: 'click', name: 'New post' }, { action: 'type', text: TEXT }], ...(ends === 'words' ? { expect: TEXT } : {}) }) : back(c) && learns ? call('swoopdive_steps', { steps: [{ action: 'click', name: 'Post' }], expect: `You: ${TEXT.slice(0, 20)}`, say: 'The post is posted.' }) : end;
      return new Response(`data: ${JSON.stringify({ choices: [{ delta: d }] })}\n\ndata: [DONE]\n\n`, { headers: { 'content-type': 'text/event-stream' } }); };
    const d = createChatDriver({ baseUrl: 'https://ai.example.org/v1', apiKey: 'svc_0123456789', model: 'm', tools: () => w.tools, fetchFn, retryMs: 1, hands: 'calls' }); const r = await d.run({ task: 'Write a post about the lake' }); d.close();
    assert.strictEqual(asked.filter(back).length >= 1, true, `${ends}: it is told`); if (learns) assert.deepStrictEqual([w.posted.length, r.status, r.message], [1, 'done', 'The post is posted.'], ends); else { assert.deepStrictEqual([w.posted.length, r.status], [0, 'failed'], ends); assert.match(r.message, /^It is not sent/); }
  }
});

test('unsent: the same holds for Claude Code with the tools in a process of its own, and for a live model', async () => {
  const { EventEmitter } = require('node:events');
  for (const learns of [true, false]) {
    const heard = []; const spawnFn = () => { const c = new EventEmitter(); c.stdout = new EventEmitter(); c.stderr = new EventEmitter(); c.stdout.setEncoding = c.stderr.setEncoding = () => {}; const say = (m) => c.stdout.emit('data', `${JSON.stringify(m)}\n`); let id = 0;
      const steps = (list, said) => { say({ type: 'assistant', message: { content: [{ type: 'tool_use', id: `t${++id}`, name: 'mcp__swoopdive__swoopdive_steps', input: { steps: list } }] } }); say({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: `t${id}`, content: [{ type: 'text', text: said }] }] } }); }; const over = () => say({ type: 'result', subtype: 'success', result: 'The post is posted.' });
      c.stdin = { on() {}, end() { setImmediate(() => c.emit('close', 0)); }, write(l) { const q = JSON.stringify(JSON.parse(l).message); heard.push(q); setImmediate(() => { if (heard.length === 1) steps([{ action: 'type', text: TEXT }], 'Job ended (done): it stands there [1 actions, 0.1 s]'); else if (learns) steps([{ action: 'click', name: 'Post' }], 'Job ended (done): it is there [1 actions, 0.1 s]'); over(); }); } }; c.kill = () => c.emit('close', 0); return c; };
    const d = createClaudeDriver({ entry: { command: '/x/swoopdive' }, bin: '/x/bin/claude', spawnFn }); const r = await d.run({ task: 'Write a post about the lake' }); d.close(); assert.strictEqual(heard.length, 2); assert.ok(back(heard[1])); assert.deepStrictEqual([r.status, /^It is not sent/.test(r.message)], learns ? ['done', false] : ['failed', true]);
  }
  for (const learns of [true, false]) {
    const box = { kind: 'text area', role: 'AXTextArea', label: 'Your text', value: TEXT, x: 300, y: 100, w: 400, h: 60 }; const pc = computer({ controls: [box, button('Post', 480, 160)], focus: { kind: 'text area', role: 'AXTextArea', label: 'Your text', value: TEXT, frame: { x: 100, y: 70, w: 400, h: 60 } } }); pc.after = (k) => { if (k === 'click') pc.controls = [button('New post', 60, 40)]; };
    await pc.begin('Write a post about the lake'); assert.ok((await pc.do('type', { text: TEXT })).ok); const one = await pc.do('done', { text: 'The post is posted.' }); assert.match(one.reason, /^Not the end yet: you say that it has gone out/); if (learns) assert.ok((await pc.do('click', { name: 'Post' })).ok); await pc.do('done', { text: 'The post is posted.' }); const r = await pc.end(); assert.deepStrictEqual([r.status, /^It is not sent/.test(r.message)], learns ? ['done', false] : ['failed', true], r.message);
  }
});

test('unsent: "it has gone out" is understood in the languages the orders are; "not yet", a question and a quoted text are no such words', () => {
  const { claims } = require('../src/unsent');
  for (const t of ['The post is posted: “It rained”', 'Posted.', 'It’s live.', 'Your mail is sent.', 'The post is up on the feed.', 'Die Mail ist abgeschickt.', 'Ton message est envoyé.', 'El mensaje está enviado.', 'O post foi publicado no feed.', 'Il messaggio è stato inviato.', 'Het bericht is verstuurd.', 'Wiadomość została wysłana.', 'Сообщение отправлено.', 'Mesaj gönderildi.', 'Inlägget är publicerat.', 'Tin nhắn đã được gửi.', 'تم إرسال الرسالة.', 'मेल भेज दिया है।', 'মেইল পাঠিয়ে দিয়েছি।', '投稿しました。', '메일을 보냈습니다.', '帖子已发布。']) assert.strictEqual(claims(t), 'sent', t);
  for (const t of ['The post is written and not posted yet.', 'The draft is open and unsent.', 'It is ready to be sent.', 'Shall I post it?', 'It reads “the parcel was sent”.', 'Nothing was sent.', 'Once it is posted I tell you.', 'The lake is 40 metres deep.', 'Der Beitrag ist noch nicht veröffentlicht.', 'Le message n’est pas encore envoyé.', 'El correo aún no está enviado.', 'Сообщение ещё не отправлено.', 'पोस्ट अभी नहीं की गई है।', 'পোস্ট করা হয়নি।', 'まだ投稿していません。', '아직 보내지 않았습니다.', '邮件尚未发送。']) assert.strictEqual(claims(t), '', t);
  assert.strictEqual(claims('The file is saved.'), 'saved');
  for (const t of ['Ana sent a photo of the lake.', 'Ben has shared the list with you.', 'Ben hat die Datei geschickt.', 'Léa a envoyé une photo.', 'Ana ha enviado una foto.']) assert.strictEqual(claims(t), '', `somebody else did it: ${t}`); for (const t of ['Message sent.', 'I sent it.', 'I’ve just posted it.', 'It has been posted.', 'Ich habe die Mail geschickt.', 'Le message a été envoyé.', 'El mensaje se ha enviado.']) assert.strictEqual(claims(t), 'sent', t);
});
