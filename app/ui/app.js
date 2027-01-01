'use strict';
const $ = (id) => document.getElementById(id); const api = window.swoopdive;
for (const [k, v] of new URLSearchParams(location.search)) if (/^(?:mac|win32|linux|clear|solid)$/.test(v) && ['os', 'glass'].includes(k)) document.documentElement.classList.add(v); // which system it is, and whether the system blurs what is behind the window
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter((k) => k != null && k !== '')); return n; };
/** Words of the user, of a page or of an app: a line of their own that runs the way they are written. `apart`: inside of another line. */
const asWritten = (text, tag = 'span', ...kids) => { const n = el(tag, { className: 'as-written' }, text, ...kids); n.dir = 'auto'; return n; }; /** The buttons of a line in a list: they stay together. */ const does = (...b) => el('span', { className: 'does' }, ...b); const apart = (text) => `\u2068${text}\u2069`;
const NAMES = { openai: 'OpenAI', gemini: 'Google Gemini' };
const NOTES = document.documentElement.classList.contains('linux') ? 'Text Editor' : document.documentElement.classList.contains('win32') ? 'Notepad' : 'Notes'; // only a Mac has a program called Notes
const EXAMPLES = ['open Calculator, type 12*34, press return', 'scroll down', 'press page down', `open ${NOTES}, wait 1 s, type "Hello"`]; if (NOTES !== 'Notes') { $('task').placeholder = `Open ${NOTES} and write a shopping list with milk and eggs`; $('app').placeholder = NOTES; }
const TALK = 'Click and talk, or hold while you talk'; const MB = (n) => `${Math.round(n / 1e6)} MB`;
let ownSeen = ''; // the instructions as they were last read: what is being written is not overwritten
const HOWS = { approvals: { task: 'It works without asking. It only stops for 3 seconds before paying, or before deleting what you never named.', ask: 'You say yes or no: once for each app, until SwoopDive is closed, and every time before a risky step. This counts for Claude too when it uses SwoopDive; restart Claude after a change.' }, sends: { ask: 'It prepares everything, shows you what goes out and to whom, and waits for your yes before it sends, posts, orders or pays. It is the same switch as “Ask first” under the field you write in. When Claude or another program uses SwoopDive, what you tell that program decides.', auto: 'What you order goes out at once, without a question and without a stop. It is the same switch as “Auto” under the field you write in.' }, deleteAsk: { never: 'What you name in your order is deleted at once. Before it deletes something you did not name, there is the time below to stop it.', always: 'It shows you what would be deleted, and waits for your yes each time.' }, stopFor: { 3: 'A small card counts down 3 seconds before it pays, and before it deletes, quits or runs something you did not name. Without an answer it goes on.', 0: 'Nothing is shown and nothing stops. Esc twice still pauses it at any time.' }, awake: { job: 'The screen stays on until the job is done. A laptop with its lid closed sleeps all the same.', open: 'The screen stays on the whole time, so anybody who comes by can use this computer, and a battery runs down faster. A laptop with its lid closed sleeps all the same.', off: 'When the computer falls asleep, a job stands still. Standby, the emergency mode and plans still keep it awake while they need it.' } };
const KEYS = ['shortcut', 'pauseKey', 'windowKey']; let S = null; let t0 = 0;

const note = createNote($('note'), async () => inPage(await api.call('covers'), { width: innerWidth, height: innerHeight }));
/** Every page, and every part of one, has an address: the id of what is meant. Those of earlier versions, and a single setting, lead there too: the page comes up, its tab, what is folded opens, and it is scrolled to. */
const ALSO = { settings: 'look-bar', passwords: 'logins-title', shortcuts: 'look-keys' }; const TABS = '[role="tabpanel"]';
/** Without internet a download would try for half a minute without a word. */
const offline = () => { if (navigator.onLine !== false) return false; note('This computer has no internet connection. Connect it, then press the button again.', true); return true; };
let forCalls = false; // the way to the natural voices came from Standby or Emergency: they are fetched for calls, and whether it talks back otherwise stays as it is
function page(name) {
  if (name !== 'talk-get') forCalls = false;
  const goal = $(ALSO[name] || name); const s = goal && goal.closest('main > section'); if (!s) return; const here = !s.hidden; for (const x of document.querySelectorAll('main > section')) x.hidden = x !== s; const all = [...s.querySelectorAll(TABS)];
  if (all.length) { const now = goal.closest(TABS) || (here && all.find((p) => !p.hidden)) || (s.id === 'ai' && $(kindOf())) || all[0]; for (const p of all) { p.hidden = p !== now; const t = $(`tab-${p.id}`); t.setAttribute('aria-selected', String(p === now)); t.tabIndex = p === now ? 0 : -1; } if (now.id === 'ai-local') near.look(); }
  for (const b of document.querySelectorAll('nav button[data-page]')) { if (b.dataset.page === s.id) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
  if (s.id === 'permissions' && !here) reach.refresh(); if (s.id === 'ai') whoIsIn(); absent.left(); if (s.id !== 'wallet') wallet.leave(); if (s.id !== 'ai') form(false); const main = document.querySelector('main'); main.scrollTop = 0; for (let d = goal.closest('details'); d; d = d.parentElement.closest('details')) d.open = true; if (goal !== s && !goal.matches(TABS)) { const top = goal.getBoundingClientRect().top; if (top > innerHeight / 2) goal.scrollIntoView({ block: 'center' }); }
  const now = document.querySelector('nav [aria-current]').textContent; $('pages').textContent = now; $('pages').setAttribute('aria-label', `Pages. This one: ${now}`); pages(false);
}
/** Something needs the user: a dot in the menu, and on the tab where it is. */
function dot(id, on) { const d = $(`${id}-dot`); d.hidden = !on; const t = $(`tab-${id}`); if (!t) return; const had = t.querySelector('.dot'); if (on && !had) { const x = d.cloneNode(); x.removeAttribute('id'); t.append(x); } else if (!on && had) had.remove(); }
/**
 * A list that is drawn anew leaves the keyboard where it was: at the same button of the same row, or of the one that has taken its place. While something is typed in it, a list of models is
 * open, or a button waits for its second click, it stays as it is.
 */
function fresh(list, rows) {
  const a = document.activeElement === document.body ? list.querySelector('button:disabled') || document.body : document.activeElement; /* a button that says “Testing…” was pressed there, and is grey for so long */ const inside = list !== a && list.contains(a); if ((inside && a.matches('input:not([type="checkbox"]), textarea')) || list.querySelector('[data-sure], .picker-menu:not([hidden])')) return; const all = (x) => [...x.querySelectorAll('button, input, select, a[href]')]; const row = inside ? [...list.children].findIndex((x) => x.contains(a)) : -1; const at = row < 0 ? -1 : all(list.children[row]).indexOf(a);
  list.replaceChildren(...rows); if (row < 0) return; const to = list.children[Math.min(row, list.children.length - 1)]; const b = to && all(to).filter((x) => !x.disabled); if (b && b.length) b[Math.min(Math.max(at, 0), b.length - 1)].focus({ preventScroll: true });
}
/** Behind a “?” stands what a setting does, for those who want to know. */
function explain() {
  for (const p of document.querySelectorAll('.set > .more')) { const b = el('button', { type: 'button', className: 'q', textContent: '?' }); const of = p.parentElement.querySelector('label'); const name = () => ((of.querySelector('span') || of).textContent || '').trim(); if (!p.id) p.id = `${p.parentElement.querySelector('input, select').id}-means`; b.setAttribute('aria-controls', p.id); b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-label', `What it means: ${name()}`); b.title = 'What it means'; b.addEventListener('click', () => { p.hidden = !p.hidden; b.setAttribute('aria-expanded', String(!p.hidden)); }); p.before(b); }
}
/** In a narrow window the pages are a list that opens; in a wide one it always stands there. */
const pages = (on) => $('pages').setAttribute('aria-expanded', String(on));
const link = (text, f) => { const b = el('button', { type: 'button', className: 'link', textContent: text }); b.addEventListener('click', f); return b; };
const button = (text, f, cls = '') => { const b = el('button', { type: 'button', textContent: text, className: cls }); b.addEventListener('click', f); return b; };
const took = (ms) => (ms < 1000 ? `${ms} ms` : ms < 90000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms / 60000)} min`);
const WORDS = { done: 'Done', stopped: 'Stopped', failed: 'Not done', denied: 'Not allowed', handover: 'Your turn', asked: 'It has a question', max_turns: 'Out of time' };

/** What the button starts takes a while: it says so, and cannot be pressed again before the answer is there. */
async function trial(b, op, payload, name) { b.disabled = true; b.textContent = 'Testing…'; const r = await api.call(op, payload); b.disabled = false; b.textContent = 'Test'; note(r.ok ? `${name} answered in ${took(r.ms)}.` : r.error, !r.ok); }
async function refresh() { S = await api.call('state'); draw(); absent.refresh(); skills.draw(S); words.draw(); schedule.refresh(); wallet.draw(S); updates.refresh(); look.draw(S); own.draw(); own.lockDraw(); }
async function act(op, payload, good) { const r = await api.call(op, payload); if (r && r.ok === false && r.error) note(r.error, true); else if (good) note(since(r, good)); await refresh(); return r; }
/** While a job runs, another AI counts from the next one on: the job goes on with the one it began with. */
const since = (r, t) => (r && r.next ? t.replace(/ is in use\./, ' is in use from the next job on.') : t);

// Every model of a service, to choose from. A list is asked for when it is opened, and kept while the window is open.
const LISTS = new Map(); const entry = (m, on) => ({ ...m, on, about: m.sees === false ? 'sees no pictures' : '' });
async function modelsOf(key, payload) { let l = LISTS.get(key); if (!l || Date.now() - l.at > 600000) { const r = await api.call('serviceModels', payload); if (!r.ok) throw new Error(r.error); l = { at: Date.now(), models: r.models }; LISTS.set(key, l); } return l.models; }
/** Puts a model to work: it is tried first, and the one before stays when it does not answer. */
async function employ(x, model, p) {
  p.busy('Testing…'); const r = await api.call(x.model === model ? 'useService' : 'saveService', { id: x.id, model }); p.busy(''); const name = modelName.shown(model);
  note(r.ok ? since(r, r.ms ? `${name} answered in ${took(r.ms)}. It is in use.${r.sees === false ? ' It sees no pictures: it works from the words on the screen.' : ''}` : `${name} is in use.`) : `${name} is not in use. ${r.error}`, !r.ok); await refresh();
}
/** Before a model stands the mark of its maker, where a service has those of several. */
const signs = (name) => (id, all) => (brands.mixed(name, all.map((m) => m.id)) ? brands.forModel(id) : null);
function modelOf(x, using) { const p = picker({ label: 'Model', mark: signs(x.name), load: async () => ({ groups: [{ items: (await modelsOf(x.id, { id: x.id })).map((m) => entry(m, using && m.id === x.model)) }] }), pick: (m) => employ(x, m.id, p) }); p.set(x.model); return p; }
/** The command-line programs that bring a plan: whose plan it is, where the pictures go, its name, its command, and where it comes from. */
const PLANS = { claude: ['your Claude plan', 'Anthropic', 'Claude Code', 'claude', 'https://claude.com/product/claude-code'], codex: ['your ChatGPT plan', 'OpenAI', 'Codex', 'codex', 'https://developers.openai.com/codex/cli'], grok: ['your Grok plan', 'xAI', 'Grok', 'grok', 'https://docs.x.ai/build/overview'], kimi: ['your Kimi plan', 'Moonshot AI', 'Kimi', 'kimi', 'https://www.kimi.com/code'], copilot: ['your GitHub Copilot plan', 'GitHub', 'GitHub Copilot', 'copilot', 'https://github.com/features/copilot/cli'], cursor: ['your Cursor plan', 'Cursor', 'Cursor', 'cursor-agent', 'https://cursor.com/cli'], opencode: ['the accounts you have set up there', 'the service of the model', 'OpenCode', 'opencode', 'https://opencode.ai/'] };
async function plansModels(id) { const k = `plan:${id}`; let l = LISTS.get(k); if (!l || Date.now() - l.at > 600000) { const r = await api.call('planModels', { id }); if (!r.ok) throw new Error(r.error); l = { at: Date.now(), models: r.models }; LISTS.set(k, l); } return l.models; }
let helped = ''; // the program whose way to it is open
let signing = ''; // the one whose window for signing in is open
/** Its own window for signing in, or for installing it first. The line of the page says so until it is done. */
async function signIn(id, setUp = false) {
  const name = PLANS[id][2]; signing = id; helped = ''; draw(); note(`A window of ${name} opens${setUp ? ', which installs it first' : ''}. Sign in there with your account: SwoopDive does not see what you type.`); const r = await api.call('signIn', { id, setUp }); if (r.over) return; signing = '';
  note(r.ok ? since(r, `You are signed in. ${name} is in use.`) : r.error, !r.ok); await refresh();
}
/** Asked when the page AI opens: who is signed in where. */
let askedIn = 0; async function whoIsIn(now = false) { if (!now && Date.now() - askedIn < 60000) return; askedIn = Date.now(); const r = await api.call('whoIsIn'); if (r && r.news) await refresh(); }
async function hire(id, m, p) { const b = p && p.tagName ? p : null; if (b) { b.disabled = true; b.textContent = 'Testing…'; } else p.busy('Testing…'); const r = await api.call('usePlan', m ? { id, model: m.id, sees: m.sees } : { id }); if (!b) p.busy(''); note(r.ok ? since(r, `${m && m.id ? modelName.shown(m.id) : r.name} answered in ${took(r.ms)}. It is in use.`) : `It is not in use. ${r.error}`, !r.ok); await refresh(); }
/** A choice of models that fits into a row. */
const small = (p, name) => { p.node.classList.add('in-row'); p.node.querySelector('.picker-label').textContent = `Model of ${name}`; return p; };
const state1 = (text, cls) => el('span', { className: `state ${cls}`, textContent: text }); const inUse = () => state1('In use', 'on');
/** One line for each plan: what it is, how it stands, its model, and the button. */
function planRow(id) {
  const [on, to, name, cmd, from] = PLANS[id]; const x = id === 'claude' ? (S.claudeCode ? { model: '', out: S.claudeOut } : null) : S.plans.find((y) => y.id === id); const using = id === 'claude' ? S.who === 'claude' : S.who === 'plan' && S.settings.plan === id;
  const win = navigator.platform.startsWith('Win'); const line = (S.lines || {})[id] || ''; const only = id === 'claude' && !x && S.claudeInApp; const code = (s) => el('code', { textContent: s });
  const how = el('p', { className: 'soft how', hidden: helped !== id }, only ? 'The Claude app is here, and it keeps its Claude Code for itself. SwoopDive needs the one for the command line, on the same plan. ' : '', ...(line ? [`Open ${win ? 'PowerShell' : 'the Terminal'}, paste this line and press Enter: `, code(line), ' Then type '] : ['Install it, then type ']), code(cmd), ' once and sign in. ', id === 'claude' ? 'SwoopDive finds it by itself. ' : 'Then press “Use” here. ', el('a', { href: from, target: '_blank', rel: 'noreferrer', textContent: line ? `About ${name}` : `Get ${name}` })); if (only) how.hidden = false;
  if (signing === id) return el('li', { id: `plan:${id}` }, el('div', {}, brands.forName(name), el('strong', { textContent: name }), el('small', { textContent: 'Sign in in its window. This goes on by itself.' })), state1('Waiting for you', 'wait'), button('Do not wait', async () => { signing = ''; await api.call('signIn', { stop: true }); await refresh(); }));
  if (!x || x.out) { const b = link('How to get it', () => { how.hidden = !how.hidden; helped = how.hidden ? '' : id; b.setAttribute('aria-expanded', String(!how.hidden)); }); b.setAttribute('aria-expanded', String(!how.hidden)); if (x) { b.textContent = 'By hand'; how.replaceChildren('Type ', code(cmd), ' in a terminal and sign in. Then press “Use”. ', button('Use', (e) => (id === 'claude' ? act('set', { backend: 'claude' }, 'Claude Code is in use.') : hire(id, null, e.target)))); } return el('li', { className: x ? '' : 'none', id: `plan:${id}` }, el('div', {}, brands.forName(name), el('strong', { textContent: name }), el('small', { textContent: `With ${on}` })), state1(x ? 'Sign in first' : only ? 'One step missing' : 'Not installed', x || only ? 'wait' : 'off'), b, x ? button('Sign in', () => signIn(id), 'main') : line && !S.shop ? button('Install and sign in', () => signIn(id, true)) : '', how); }
  const p = id === 'claude' ? null : small(picker({ label: 'Model', mark: signs(name), hint: 'Its usual model', load: async () => ({ groups: [{ items: (await plansModels(id)).map((m) => ({ id: m.id, title: m.name === m.id || modelName.shown(m.name) !== m.name ? undefined : m.name, sees: m.sees, on: using && (x.model ? m.id === x.model : m.own), about: m.sees === false ? 'sees no pictures' : m.own ? 'its own choice' : '' })) }] }), pick: (m) => hire(id, { id: m.id, sees: m.sees !== false }, p) }), name); if (p) p.set(x.model);
  const quick = id === 'codex' && using ? el('input', { type: 'checkbox', checked: S.settings.planFast === true }) : null; if (quick) { quick.setAttribute('aria-describedby', 'quick-say'); quick.addEventListener('change', () => act('set', { planFast: quick.checked })); }
  const pace = id === 'claude' && S.paces.find((y) => y.id === S.settings.speed);
  return el('li', { id: `plan:${id}` }, el('div', {}, brands.forName(name), el('strong', { textContent: name }), el('small', { textContent: `With ${on}${pace ? ` · ${pace.name}, ${pace.about}` : ''}` }), pace ? el('span', { className: 'acts' }, link('Another model', () => page('speed'))) : ''), p ? p.node : '', using ? inUse() : button('Use', (e) => (id === 'claude' ? act('set', { backend: 'claude' }, 'Claude Code is in use.') : hire(id, null, e.target)), 'main'),
    quick ? el('div', { className: 'how' }, el('label', { className: 'tick' }, quick, ' Quicker answers'), el('p', { className: 'soft', id: 'quick-say', textContent: 'The same model answers sooner, and your ChatGPT plan is used up faster.' })) : '');
}
/** One line for a saved service, with its key, or on this computer. */
function serviceRow(x, more = '') {
  const using = S.who === 'service' && S.settings.service === x.id; const about = [more, x.key.saved ? `key ends in ${x.key.end}` : x.own ? '' : 'no key', x.own === 'cloud' ? 'runs on Ollama’s servers' : x.own === 'near' ? 'in your network, not encrypted on the way' : '', x.sees ? '' : 'sees no pictures, works from the words'].filter(Boolean).join(' · ');
  return el('li', { id: `service:${x.id}` }, el('div', {}, brands.forName(x.name), el('strong', { textContent: x.name }), about ? el('small', { textContent: about }) : '', el('span', { className: 'acts' }, link('Test', (e) => trial(e.target, 'testService', { id: x.id }, x.name)), link('Change', () => form(true, { at: x.own ? 'local' : 'key', change: x })), sure('Remove', 'Remove for good?', () => act('removeService', { id: x.id }, 'The address and its key are removed from this computer.'), 'link'))), small(modelOf(x, using), x.name).node, using ? inUse() : button('Use', () => act('useService', { id: x.id }, `${modelName.shown(x.model)} is in use.`), 'main'));
}
/** From the bar, where an AI stands grey: here is what it needs, a sign-in or a key, already open. */
async function putRight(at) {
  const [kind, id] = String(at).split(':'); if (kind === 'plan') helped = id; page('ai'); await refresh(); if (!$(at)) return; page(at); const x = kind === 'service' && S.services.find((y) => y.id === id);
  if (x) form(true, { change: x }); else { const b = $(at).querySelector('[aria-expanded="true"]'); if (b) b.focus({ preventScroll: true }); }
}
/** One for a key of OpenAI or Google that sees the screen as live video. */
function liveRow(b) {
  const using = S.who === b; const model = S.settings.models[b];
  return el('li', { id: `live:${b}` }, el('div', {}, brands.forName(NAMES[b]), el('strong', { textContent: NAMES[b] }), el('small', { textContent: `live video · key ends in ${S.keys[b].end}${model ? ` · ${modelName.shown(model)}` : ''}` }), el('span', { className: 'acts' }, link('Test', (e) => trial(e.target, 'testKey', { backend: b }, NAMES[b])), link('Change', () => form(true, { change: { id: b, live: true } })), sure('Remove', 'Remove for good?', () => act('removeKey', { backend: b }, 'The key is removed from this computer.'), 'link'))), using ? inUse() : button('Use', () => act('set', { backend: b }, `${NAMES[b]} is in use.`), 'main'));
}
/** The AI programs that run on this computer: asked for when their tab opens. */
const near = (() => {
  let found = null; let at = 0; let asks = false; const base = (u) => String(u || '').replace(/\/+$/, '').replace('//127.0.0.1', '//localhost'); const models = (f) => `${f.models.length === 1 ? '1 model' : `${f.models.length} models`}: ${f.models.slice(0, 3).map((m) => ((f.cloud || []).includes(m) ? `${m} (on Ollama’s servers)` : m)).join(', ')}${f.models.length > 3 ? '…' : ''}`;
  async function look(again = false) { if (asks || (!again && Date.now() - at < 30000)) return; asks = true; const b = $('find-local'); b.disabled = true; b.textContent = 'Looking…'; const r = await api.call('findLocal'); asks = false; at = Date.now(); b.disabled = false; b.textContent = 'Look again'; found = (r && r.found) || []; draw(); if (again && !found.length) note('No AI answers on this computer. Start Ollama, LM Studio or another one, switch its server on, then look again.', true); }
  function row(x, f) {
    if (!f) return el('li', { className: 'none' }, el('div', {}, brands.forName(x.name), el('strong', { textContent: x.name })), state1(found ? 'Not running' : 'Looking…', 'off'), x.get ? el('a', { href: x.get, target: '_blank', rel: 'noreferrer', textContent: `Get ${x.name}` }) : '');
    return el('li', {}, el('div', {}, brands.forName(f.name), el('strong', { textContent: f.name }), el('small', { textContent: f.models.length ? models(f) : 'It runs, but it has no model that writes text.' })), f.models.length ? button('Use', () => form(true, { at: 'local', id: f.id, url: f.url, model: f.models[0] }), 'main') : state1('No model', 'off'));
  }
  function draw() {
    if (!S) return; const mine = S.services.filter((x) => x.own); const runs = found || []; const known = S.catalog.filter((x) => x.local); const saved = (u) => mine.some((x) => base(x.url) === base(u)); const about = (x) => { const f = runs.find((y) => base(y.url) === base(x.url)); return f ? 'runs now' : found && known.some((y) => base(y.url) === base(x.url)) ? 'not running' : ''; };
    fresh($('locals'), [...mine.map((x) => serviceRow(x, about(x))), ...known.filter((x) => !saved(x.url)).map((x) => row(x, runs.find((f) => f.id === x.id || base(f.url) === base(x.url)))), ...runs.filter((f) => !saved(f.url) && !known.some((x) => x.id === f.id || base(x.url) === base(f.url))).map((f) => row(f, f))]);
  }
  return { look, draw };
})();
/** Under which tab the AI in use stands. */
const kindOf = () => (!S || !S.who || ['claude', 'plan'].includes(S.who) ? 'ai-plans' : S.who === 'service' && S.service && S.service.own ? 'ai-local' : 'ai-keys');
let toldLost = false;
/** The first page: a name, and it starts. All the voices come by themselves meanwhile. */
function greet(s) {
  const on = !!S.greets; const was = !$('hello').hidden; $('hello').hidden = !on; for (const n of document.querySelectorAll('body > nav, body > main:not(#hello)')) n.hidden = on; if (!on || was) return;
  const v = S.voice || {}; const w = v.whole || { bytes: 0 }; $('hello-name').value = s.callName === 'SwoopDive' ? '' : s.callName; hey(); $('hello-voices').textContent = w.bytes ? `I listen and talk with natural voices, in many languages. They come by themselves once, now (${MB(w.bytes)}), while you go on. I hear on this computer only, and wait for my name; you can turn that off under Look and voice.` : 'I listen and talk with natural voices, in many languages. I hear on this computer only, and wait for my name; you can turn that off under Look and voice.';
  if (v.natural) $('hello-licence').href = v.natural.licence; $('hello-name').focus();
}
const hey = () => { const n = $('hello-name').value.trim().replace(/^hey\s+/i, '') || 'SwoopDive'; $('hello-how').textContent = `Then you say “Hey ${n}”, and tell me what to do.`; };
const comingText = (v) => { const g = v.getting; const p = g && v.whole.left.includes(g.id) ? ` ${Math.round(g.part * 100)} % of this part.` : ''; return `Listening and talking: ${v.whole.left.length === 1 ? 'the last part is' : `${v.whole.left.length} parts are`} being fetched (${MB(v.whole.bytes)}).${p} You can work with me meanwhile.`; };
async function hello(voices) {
  const best = voices && S && S.voice ? suits(S.voice.models, (S.tongues || []).slice(0, 1)) : null; // a computer that is set to Telugu: the part that most people have does not know it, so the other one comes too
  const r = await api.call('hello', { name: $('hello-name').value, voices, language: best && best.id === 'world' ? best.language : '' }); if (!r.ok) return note(r.error, true); await refresh(); if (!S) return undefined;
  if (voices && navigator.mediaDevices && navigator.mediaDevices.getUserMedia) navigator.mediaDevices.getUserMedia({ audio: true }).then((m) => m.getTracks().forEach((t) => t.stop())).catch(() => {}); // the computer asks for the microphone now, not in the middle of something else
  const lacks = S.access.some((a) => a.needed && !a.on); return page(!S.who && S.agreed ? 'ai' : lacks ? 'access' : 'job');
}
function draw() {
  if (S.lost && !toldLost && document.hasFocus()) { toldLost = true; note('The file with your settings could not be read, so the settings are as on the first day. Only before sending and paying it asks you, in case you had chosen that. Keys, jobs, history and memory are still there.', true); }
  const s = S.settings; const has = !!S.who; const missing = S.access.filter((a) => a.needed && !a.on);
  greet(s);
  $('version').textContent = S.version ? `Version ${S.version}` : '';
  dot('access', missing.length > 0);
  // The way in: what is still to do before the first job.
  for (const id of ['claude', 'login-row', 'captcha-row']) $(id).hidden = S.shop; $('yes').hidden = S.agreed; $('yes-row').hidden = !S.shop || !S.agreed;
  const ready = has || S.claude.connected; const w = (S.voice || {}).whole || { left: [] }; const coming = w.on && w.left.length > 0; $('first').hidden = !S.agreed || (ready && !missing.length && !coming);
  const li = (done, text, go, where) => { const n = el('li', { className: done ? 'done' : '' }, done ? `${text}: done` : ''); if (!done) n.append(link(text, () => page(go)), where || ''); return n; };
  $('first').replaceChildren(el('h3', { textContent: ready && !missing.length ? 'The voices are on their way' : 'Before the first job' }), el('ol', {}, li(ready, S.shop ? 'Add an AI' : 'Add an AI, or use Claude', 'ai', '. Simple commands work without.'), li(!missing.length, 'Turn on access', 'access', missing.length ? `: ${missing.map((a) => a.name).join(' and ')}.` : ''), ...(coming ? [el('li', { id: 'first-voices', textContent: comingText(S.voice) })] : [])));
  const planned = S.who === 'plan' ? S.plans.find((x) => x.id === s.plan) : null;
  $('who').textContent = planned ? `${planned.name} does the job, on ${PLANS[planned.id][0]}${planned.model ? ` (${modelName.shown(planned.model)})` : ''}. It sees your whole screen while it runs.` : S.who === 'claude' ? 'Claude Code does the job, on your Claude plan. It sees your whole screen while it runs.' : S.who === 'service' && S.service.own === 'here' ? `${modelName.shown(S.service.model)} in ${S.service.name} does the job. It runs on this computer, so nothing of your screen leaves it.` : has ? `${S.who === 'service' ? `${modelName.shown(S.service.model)} at ${S.service.name}` : NAMES[S.who]} does the job and sees your whole screen while it runs.` : !S.agreed ? 'Until you say yes, only simple commands run, without an AI.' : 'No AI yet, and no Claude Code on this computer: only simple commands will run.';
  $('job-ai').hidden = !S.who; // which AI does the job is said here and chosen under AI
  gifts.show(S.files || {}); $('run').disabled = !!S.busy; $('live').hidden = !S.busy && !$('log').children.length;
  $('stop').hidden = !S.busy; $('steer-form').hidden = !S.busy;

  $('key-safe').textContent = S.sealed ? 'A key is kept encrypted on this computer and sent only to its own service.' : S.unsafe || 'This copy of SwoopDive cannot keep a key encrypted, so it forgets it when it quits.';
  const local = S.who === 'service' && S.service && S.service.own === 'here'; $('ai-who').textContent = !has ? 'No AI is in use yet.' : `${planned ? planned.name : S.who === 'claude' ? 'Claude Code' : S.who === 'service' ? `${S.service.name}, ${modelName.shown(S.service.model)},` : NAMES[S.who]} does your jobs`;
  $('ai-how').textContent = !has ? 'Take a plan you already have, add an API key, or use a model on this computer. Simple commands work without one.' : `${planned ? `with ${PLANS[planned.id][0]}` : S.who === 'claude' ? 'with your Claude plan' : local ? 'on this computer' : 'with your key'}. For another one, press “Use” beside it.`;
  fresh($('plans'), Object.keys(PLANS).map((id) => [id, id === 'claude' ? S.claudeCode : S.plans.some((x) => x.id === id)]).sort((a, b) => Number(b[1]) - Number(a[1])).map(([id]) => planRow(id)));
  fresh($('services'), [...Object.keys(NAMES).filter((b) => S.keys[b].saved).map(liveRow), ...S.services.filter((x) => !x.own).map((x) => serviceRow(x))]); $('services').hidden = !$('services').children.length; $('key-new').textContent = $('services').children.length ? 'Add another API key' : 'Add an API key'; near.draw(); if (!$('ai-chips').childElementCount) chips();

  const c = S.claude;
  $('claude-state').textContent = c.broken ? 'Claude’s settings file cannot be read, so SwoopDive leaves it alone.' : !c.installed ? 'Claude Desktop is not on this computer.' : c.connected && c.current ? 'Connected. Ask Claude: “Use SwoopDive to open Calculator and add 2 and 3.”' : c.connected ? 'Claude has a different SwoopDive. Connect again to use this one.' : 'Adds SwoopDive to Claude’s tools. Then quit Claude and open it again.';
  $('connect').disabled = !c.installed || !!c.broken || !!c.current; $('disconnect').hidden = !c.connected; $('claude-line').textContent = c.line; $('claude-mac').hidden = S.platform !== 'darwin';

  fresh($('access-list'), S.access.map((a) => el('li', {}, el('div', {}, a.name, el('small', { textContent: a.why }), mends(a)), a.on ? el('span', { className: 'good', textContent: a.needed ? 'On' : 'Ready' }) : a.how === 'none' ? '' : a.how === 'line' ? does(el('code', { textContent: a.line }), button('Copy', () => act('access', { id: a.id }, 'Copied. Paste it in a terminal.'))) : a.before && a.mend === 'big' ? '' : button('Turn on', () => act('access', { id: a.id }), 'main'))));

  $('history-note').textContent = !s.history ? 'No history is kept.' : S.sealed ? 'Your jobs, kept encrypted on this computer.' : 'Your jobs until SwoopDive quits.';
  const span = (g) => { const a = new Date(g.at); const b = new Date(g.to); const t = (d) => d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); return `${a.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })}, ${t(a)}${g.to - g.at > 60000 ? ` to ${a.toDateString() === b.toDateString() ? '' : `${b.toLocaleDateString([], { weekday: 'long' })}, `}${t(b)}` : ''}`; };
  const heads = new Map((S.jobs.sessions || []).map((g) => [g.ats[0], g])); const head = (g) => (g ? [el('li', { className: 'session' }, el('div', {}, el('strong', { textContent: g.open ? 'This session' : 'Session' }), el('small', { textContent: `${span(g)} · ${g.ats.length === 1 ? '1 job' : `${g.ats.length} jobs`}` })), button('Delete session', () => act('session', { action: 'drop', s: g.s }, 'The session is gone from the history.')))] : []);
  $('new-session').disabled = !(S.jobs.sessions || []).some((g) => g.open);
  fresh($('past'), S.jobs.past.flatMap((j) => [...head(heads.get(j.at)), el('li', {}, el('div', {}, asWritten(j.task), el('small', {}, el('span', { className: j.status === 'done' ? 'good' : 'bad', textContent: WORDS[j.status] || j.status }), ` · ${new Date(j.at).toLocaleString()} · ${took(j.ms)}${j.files ? ` · with ${j.files.map((f) => apart(f.name)).join(', ')}` : ''}`), j.message ? asWritten(j.message, 'small') : ''), does(...(j.away ? [] : [button('Again', () => start(j.task, j.app, j.files ? j.at : 0))]), ...(j.facts && j.facts.length ? [button('Save the list', () => act('saveFacts', { at: j.at }, 'Saved.'))] : []), ...(j.away ? [] : [button('Save', () => act('save', j, 'Saved under Your jobs.'))]), ...(j.keep ? [button('Keep it, without an AI', () => own.keep({ at: j.at }))] : []), button('Delete', () => act('unpast', { at: j.at }))))]));
  $('forget').hidden = !S.jobs.past.length; if (document.activeElement !== $('historyDays')) $('historyDays').value = s.history ? String(s.historyDays) : 'off';
  const { facts, ways, plays = [], own = '' } = S.memory; if (own !== ownSeen) { ownSeen = own; $('rules').value = own; } $('memory-on').checked = s.memory; $('known-on').checked = s.knownStart !== false; $('seek-on').checked = s.findSkills !== false; $('known-row').hidden = !s.memory; $('remember-form').hidden = !s.memory; $('memory-note').textContent = `${S.sealed ? 'It is kept encrypted on this computer' : 'This copy cannot keep it encrypted, so it is gone when SwoopDive quits'}. What fits a job goes to the AI that does it. Passwords are never kept here.${s.memory ? '' : ' It is off now: nothing is added and nothing is used.'}`;
  const known = (title, list) => (list.length ? [el('h2', { textContent: title }), el('ul', { className: 'list' }, ...list.map(([text, small, id]) => el('li', {}, el('div', {}, asWritten(text), small ? el('small', { textContent: small }) : ''), button('Forget', () => act('memory', { action: 'drop', id })))))] : []);
  const on = (at) => new Date(at).toLocaleDateString(); $('memory-list').replaceChildren(...known('About you', facts.filter((f) => !f.app).map((f) => [f.text, `${f.by === 'user' ? 'You said so' : 'From a job'} · ${on(f.at)}`, f.id])), ...known('About your apps', facts.filter((f) => f.app).map((f) => [f.text, `${apart(f.app)} · ${on(f.at)}`, f.id])), ...known('Jobs it knows the way for', ways.map((w) => [w.task, `${w.steps} ${w.steps === 1 ? 'step' : 'steps'}${w.ms ? ` · ${took(w.ms)}` : ''} · ${w.times === 1 ? 'went well once' : `went well ${w.times} times`} · ${on(w.at)}`, w.id])), ...known('Small programs it kept', plays.map((p) => [p.task, `${p.lines} ${p.lines === 1 ? 'line' : 'lines'}${p.note ? ` · ${p.note}` : ''} · ${on(p.at)}`, p.id])));
  if (!facts.length && !ways.length && !plays.length) $('memory-list').replaceChildren(el('p', { className: 'soft', textContent: 'Nothing yet.' })); $('clear-memory').hidden = !facts.length && !ways.length && !plays.length;

  for (const k of ['approvals', 'mode', 'yields', 'speed', 'thinks', 'pointer', 'sends', 'awake', 'micCare']) $(k).value = s[k]; for (const k of ['deleteAsk', 'stopFor']) { $(`${k}-row`).hidden = s.approvals === 'ask' || s[k] === undefined; if (s[k] !== undefined) $(k).value = String(s[k]); } for (const k of ['sends-row', 'payAsk-row']) $(k).hidden = s.approvals === 'ask'; $('ask-all').hidden = s.approvals !== 'ask'; for (const k of ['approvals', 'sends', 'awake', 'deleteAsk', 'stopFor']) $(`${k}-how`).textContent = HOWS[k][s[k]] || ''; may(); glow();
  for (const k of KEYS) $(k).value = pretty(s[k]); $('key-settings').textContent = pretty('CommandOrControl+,'); $('openAtLogin').checked = s.openAtLogin; $('captcha').checked = s.captcha; $('hide-managers').checked = s.hideManagers !== false; $('system-questions').checked = s.systemQuestions !== false; $('camera').checked = s.camera !== false; $('callTape').checked = s.callTape !== false; $('callAloud').checked = s.callAloud !== false; $('callTapeSay').checked = s.callTapeSay !== false; $('callTapeSay').disabled = s.callTape === false; $('callUsb').checked = s.callUsb === true;
  $('logins-note').textContent = `When you have it open an account, SwoopDive makes a strong password and types it only on that site. ${S.platform === 'darwin' ? 'They are kept in your Mac’s Keychain' : S.platform === 'linux' ? 'They are kept in the keyring of your desktop' : 'They are kept sealed for your Windows user'}; the AI never sees them.`;
  $('logins-title').parentElement.classList.toggle('no-logins', !S.logins.length); fresh($('logins'), S.logins.map((l) => el('li', {}, el('div', {}, asWritten(l.site.replace(/^app /, '')), el('small', { textContent: `${l.old ? `${l.user.replace(/\.before-.*$/, '')} · the password before the newest` : l.user} · ${new Date(l.at).toLocaleDateString()}` })), does(button('Copy password', () => act('copyLogin', { site: l.site, user: l.user }, 'Copied. The clipboard is cleared after a minute.')), sure('Remove', 'Remove for good?', () => act('dropLogin', { site: l.site, user: l.user }, 'The password is removed from this computer.'))))));
  drawVoice(s, S.voice);
}
/** The two ways most people want, in one press. Robot checks and password managers are never part of it: those two stay a choice of their own. */
const MAY = { all: { approvals: 'task', sends: 'auto', payAsk: 'never', deleteAsk: 'never', systemQuestions: true }, ask: { sends: 'ask', payAsk: 'above' } };
function may() {
  if (!S) return; const s = { deleteAsk: 'never', ...S.settings, systemQuestions: S.settings.systemQuestions !== false }; const stops = String(s.stopFor) !== '0'; const is = (w) => Object.entries(w).every(([k, v]) => s[k] === v); const now = is(MAY.all) && !reach.on() ? 'all' : is(MAY.ask) && s.approvals === 'task' ? 'ask' : 'own';
  $('may-state').textContent = { all: 'Everything is allowed.', ask: 'It asks you first.', own: 'Your own mix.' }[now]; $('may-how').textContent = { all: 'What you order is done without a question.', ask: `It works by itself, and waits for your yes before it sends, posts or orders something${s.deleteAsk === 'always' ? ', and before it deletes' : ''}.`, own: 'You have chosen for yourself below.' }[now] + (now === 'all' ? (stops ? ' It only stops for 3 seconds before paying, or before deleting what you never named.' : ' Nothing stops it but you.') : ''); for (const k of ['all', 'ask']) $(`may-${k}`).setAttribute('aria-pressed', String(k === now));
}
/** The ring around the sign, as on the bar. */
let aloud = false; let ear = {};
function glow() { const on = { talks: aloud, hears: !aloud && !!ear.listening && !!ear.hearing, listens: !aloud && !!ear.listening && !ear.hearing, busy: !aloud && !ear.listening && !!(S && S.busy), ears: !!(S && S.voice && S.voice.handsFree) }; for (const k of Object.keys(on)) $('brand').classList.toggle(k, on[k]); }
/** So many languages are found by their letter; “by itself” stays on top. */
const sorted = (all, name) => [...all].sort((x, y) => (!x ? -1 : !y ? 1 : name.of(x).localeCompare(name.of(y), 'en')));
/** The speech model for the languages this computer is set to: the first of them that is not among the languages of "Quick" decides. */
function suits(models, tongues) {
  const quick = models.find((m) => m.id === 'quick'); const precise = models.find((m) => m.id === 'precise'); if (!quick || !precise) return null;
  for (const t of tongues || []) { const [base] = String(t).split('-'); const l = { no: 'nb', nn: 'nb', tl: 'fil', iw: 'he', in: 'id' }[base] || base; if (!l || quick.languages.includes(l)) continue; return { language: l, id: precise.languages.includes(l) ? 'precise' : 'world' }; }
  return null;
}
/** What cannot be undone takes a second click. */
const twice = (b, again, f) => { let text = ''; let timer = 0; const back = () => { clearTimeout(timer); if (!b.dataset.sure) return; delete b.dataset.sure; b.textContent = text; }; return (e) => { if (b.dataset.sure) { if (e && e.detail > 1) return; back(); f(e); } else { text = b.textContent; b.dataset.sure = '1'; b.textContent = again; timer = setTimeout(back, 4000); } }; }; // a double click is one wish, not two
function sure(text, again, f, cls = '') { const b = button(text, () => {}, cls); b.addEventListener('click', twice(b, again, f)); return b; }
function drawVoice(s, v) {
  if (!v) return;
  $('talk').hidden = !v.usable; $('mic-on').hidden = !v.handsFree; const any = v.models.some((m) => m.has);
  $('voice-options').hidden = !any; $('voice').checked = s.voice; $('voiceAuto').value = s.voiceAuto ? 'yes' : 'no'; $('voiceStay').checked = s.voiceStay; $('voicePause').value = String(s.voicePause || 2); $('voiceWake').checked = s.voiceWake; $('voiceWake').disabled = !v.usable; drawMics();
  $('mic-on-text').textContent = `Microphone on. Say “Hey ${s.callName}”.`; $('voice-wake-text').textContent = `Always on standby: answer when I say “Hey ${s.callName}”`; if (document.activeElement !== $('callName')) $('callName').value = s.callName; $('voiceOnly').checked = s.voiceOnly && v.knowsMe; $('teach').textContent = v.knowsMe ? 'Teach it again' : 'Teach it my voice'; $('teach').disabled = !v.usable || !!v.teaching; $('forget-voice').hidden = !v.knowsMe; if (!v.teaching) $('teach-box').hidden = true;
  const how = s.callName === 'SwoopDive' ? '' : !v.hearsName ? (v.getting && v.getting.id === 'spot' ? `The small part that hears “${s.callName}” is being downloaded.` : `The small part that hears “${s.callName}” well (33 MB) is not here yet. It is fetched the next time SwoopDive starts with an internet connection.`) : !s.voiceWake ? 'Tick “Always on standby” above, then call it.' : `Now say “Hey ${s.callName}”: the bar comes up and listens.`; if ($('name-how').textContent !== how) $('name-how').textContent = how;
  $('voice-how').textContent = s.shortcut ? `Hold ${pretty(s.shortcut)} and talk, or press it once and stop talking when you are done. Say “stop” to stop a job.` : 'Hold the microphone button and talk, or click it once and stop talking when you are done. Say “stop” to stop a job.';
  if (!$('voiceLanguage').options.length) { const name = new Intl.DisplayNames(['en'], { type: 'language' }); $('voiceLanguage').append(...sorted(v.languages, name).map((l) => el('option', { value: l, textContent: l ? name.of(l) : 'Find out by itself' }))); }
  if (!$('answerLanguage').options.length) { const name = new Intl.DisplayNames(['en'], { type: 'language' }); $('answerLanguage').append(...sorted(v.languages, name).map((l) => el('option', { value: l, textContent: l ? name.of(l) : 'The one you speak' }))); }
  $('voiceLanguage').value = s.voiceLanguage; $('answerLanguage').value = s.answerLanguage;
  const best = suits(v.models, S.tongues); const named = best ? new Intl.DisplayNames(['en'], { type: 'language' }).of(best.language) : ''; const title = (id) => (v.models.find((m) => m.id === id) || {}).name || '';
  $('voice-which').textContent = `${best ? `This computer also uses ${named}: take ${title(best.id)} for it. ` : ''}For Hindi and Bengali take Precise, and then choose yours under “Language you speak”. For a language that neither Quick nor Precise knows, take Worldwide.`;
  const waits = v.waits || []; const load = async (m) => { if (offline()) return; const p = api.call('getModel', { id: m.id }); refresh(); const r = await p; if (r.ok) note('Voice is on.'); else if (r.error) note(r.error, true); refresh(); };
  fresh($('voice-models'), v.models.map((m) => el('li', {}, el('div', {}, m.name, best && best.id === m.id ? el('span', { className: 'tag', textContent: `For ${named}` }) : '', el('small', { textContent: `${m.about} ${m.has ? `Uses ${(m.disk / 1e9).toFixed(1)} GB of disk.` : waits.includes(m.id) ? NEXT : `Download: ${MB(m.bytes)}.`}` })),
    m.has && s.voiceModel === m.id ? el('span', { className: 'good', textContent: 'In use' }) : '', m.has && s.voiceModel !== m.id ? button('Use this one', () => act('set', { voiceModel: m.id, voice: true })) : '',
    m.has ? button('Remove', () => act('dropModel', { id: m.id }, 'Removed.')) : waits.includes(m.id) ? button('Cancel', () => act('stopGet', { id: m.id })) : Object.assign(button(any ? `Download (${MB(m.bytes)})` : `Turn on voice (${MB(m.bytes)})`, () => load(m), !any && m.id === 'quick' ? 'main' : ''), { disabled: !!v.getting && v.getting.id === m.id }))));
  $('voice-credit').textContent = `Speech models: ${v.models.map((m) => m.credit).join('. ')}. Speech engine: sherpa-onnx, Apache 2.0. Voice detection: Silero VAD, MIT. Telling voices apart: CAM++ by 3D-Speaker, Apache 2.0. Hearing your own name for it: keyword spotter by the k2-fsa project, Apache 2.0.`;
  drawTalk(s, v);
  getting(v.getting);
}
/** One download at a time: what stands beside one that waits. */
const NEXT = 'Next in line: it starts by itself as soon as the other download is done.';
/** The voice it talks back with. */
function drawTalk(s, v) {
  const n = v.natural; const here = !!(n && n.has); $('talks').value = s.talks; $('talks-more').hidden = s.talks === 'off' && !here; $('talk-get').hidden = !n || here; $('talk-drop').hidden = !here;
  const list = [...(here ? ['Female', 'Male'].map((sex) => Object.assign(el('optgroup', {}, ...n.voices.filter((x) => x.sex === sex).map((x) => el('option', { value: x.id, textContent: `${x.name}, ${x.sex.toLowerCase()}: ${x.about}` }))), { label: sex })) : []), el('option', { value: 'system', textContent: 'The computer’s own voice' })];
  $('talkVoice').replaceChildren(...list); $('talkVoice').value = here ? s.talkVoice : 'system'; $('talkTone').value = s.talkTone; $('talkSpeed').value = String(s.talkSpeed); $('talkLoud').value = String(s.talkLoud);
  const m = n && n.india; const inLine = (v.waits || []).includes('india'); $('india').hidden = !m || !here; if (m) { $('india-load').textContent = m.has ? 'Remove them' : inLine ? 'Cancel' : `Download (${MB(m.bytes)})`; $('india-load').disabled = !!v.getting && v.getting.id === 'india'; $('india-wait').hidden = !inLine; $('india-wait').textContent = inLine ? NEXT : ''; }
  $('talk-credit').textContent = n ? `${n.credit}.${m ? ` ${m.credit}.` : ''}` : ''; if (n) { $('talk-licence').href = n.licence; const waits = (v.waits || []).includes('talk'); $('talk-load').textContent = waits ? 'Cancel' : `Agree and download (${MB(n.bytes)})`; $('talk-load').classList.toggle('main', !waits); $('talk-load').disabled = !!v.getting && v.getting.id === 'talk'; $('talk-wait').hidden = !waits; $('talk-wait').textContent = waits ? NEXT : ''; }
}
/** It learns the user's voice: one sentence after the other to read aloud. */
function lesson(e) {
  $('teach-box').hidden = !!e.ended; if (e.ended) { if (e.ok) note(`It knows your voice now, and answers to “Hey ${S.settings.callName}”.`); else if (e.error) note(e.error, true); refresh(); return; }
  $('teach-at').textContent = `Sentence ${e.at} of ${e.of}. Read it aloud, the way you always talk:`; $('teach-text').textContent = `“${e.text}”`; $('teach-why').hidden = !e.why; $('teach-why').textContent = e.why || ''; $('teach').disabled = true; $('teach-box').scrollIntoView({ block: 'nearest' });
}
async function teach() { $('teach').disabled = true; const r = await api.call('teach'); if (!r.ok) { if (r.error) note(r.error, true); refresh(); } }
function getting(g) {
  if (g && $('first-voices') && S && S.voice && S.voice.whole) $('first-voices').textContent = comingText({ ...S.voice, getting: g });
  const home = $(g && g.id === 'talk' ? 'talk-get' : g && g.id === 'india' ? 'india' : 'voice-get-home'); if ($('voice-get').parentNode !== home) home.append($('voice-get')); $('voice-get').hidden = !g; if (!g) return; if (g.id === 'talk') $('talk-load').disabled = true; // next to the button that started it
  $('voice-get-bar').value = g.part; const t = g.part < 0.8 ? `Downloading${g.id === 'spot' ? ' what hears “stop” and the name at once' : g.id === 'talk' ? ' the natural voices' : g.id === 'india' ? ' the Indian voices' : g.id === 'who' ? ' what tells voices apart' : ' the speech model'}: ${Math.round((g.part / 0.8) * 100)} %` : `Unpacking: ${Math.min(100, Math.max(0, Math.round((g.part - 0.8) * 500)))} %`; if ($('voice-get-text').textContent !== t) $('voice-get-text').textContent = t;
}
const pretty = (x) => (!x ? 'Off' : S.platform === 'darwin' ? x.replace('CommandOrControl', '⌘').replace('Control', '⌃').replace('Alt', '⌥').replace('Shift', '⇧').replace(/\+/g, ' ') : x.replace('CommandOrControl', 'Ctrl').replace(/\+/g, ' + '));

function fill(j) { page('job'); $('task').value = j.task; $('app').value = j.app || ''; $('task').focus(); }
/** Files dropped on the window, pasted or chosen: the next job takes them along, or the one that is running with the next word to it. */
const gifts = takesFiles({ list: $('files'), note: $('files-note'), plus: $('plus'), call: api.call, pathOf: api.pathOf, said: (r) => { if (r.why || r.error) note(r.why || r.error, true); if (r.ok !== false) { page('job'); (S && S.busy ? $('steer') : $('task')).focus(); } } });
let began = 0; // a double click starts one job, and is no wish for a second one
async function start(task, app = '', from = 0) {
  if (Date.now() - began < 500) return; began = Date.now();
  const r = await api.call('run', { task, app, from });
  if (!r.ok) began = 0; else $('note').hidden = true; if (r.said) { note(r.said); if (r.page) page(r.page); refresh(); return; }
  if (!r.ok) { note(r.error, true); if (r.needsKey) page('ai'); if (r.needsAccess) page('access'); if (r.needsYes) page('job'); } else page('job');
}
function line(text, cls = '') { const n = el('li', { className: cls }, el('time', { textContent: t0 ? `${((Date.now() - t0) / 1000).toFixed(1)} s` : '' }), asWritten(text)); $('log').append(n); $('log').scrollTop = 1e6; }
function event(e) {
  if (['standby', 'watch', 'watch_practice'].includes(e.kind)) { absent.event(e); return undefined; } if (/^own_/.test(e.kind)) { own.event(e); return undefined; }
  if (e.kind === 'schedule') { schedule.event(e); return undefined; }
  if (e.kind === 'updates') return updates.event(e);
  if (e.kind === 'note') return note(e.text, true);
  if (e.kind === 'goto') { if (e.at) return putRight(e.at); if (e.set) return find.go({ e: $(e.set) }); page(e.page); if (e.record) own.record(); return refresh(); } if (e.kind === 'ai') return 'trying' in e || e.open || e.same ? undefined : refresh();
  if (e.kind === 'mic') return mic(e.on, e.bare, e.wish); if (e.kind === 'mic_look') return theMic.look({ name: e.name, stay: e.stay }).then((r) => api.call('micLooked', r), () => api.call('micLooked', { name: e.name, sound: true })); if (e.kind === 'mic_forget') { theMic.forget(); return undefined; } if (e.kind === 'mic_names') { elsewhere(e.name, e.names); return undefined; } if (e.kind === 'mic_trouble') return deaf(e); if (e.kind === 'mic_other') { note(e.text); return undefined; }
  if (['speak', 'sound'].includes(e.kind)) { aloud = true; glow(); } if (e.kind === 'speak') return speak(e); if (e.kind === 'sound') return play(e); if (e.kind === 'duck') return softer(e.on); if (e.kind === 'hush') { speechSynthesis.cancel(); return silence(); }
  if (e.kind === 'files') return gifts.show(e); if (e.kind === 'sends' || e.kind === 'settings') return refresh();
  if (e.kind === 'voice') return heard(e);
  if (e.kind === 'voice_teach') return lesson(e);
  if (e.kind === 'voice_get') { if (e.ended) { if (e.id === 'spot' && e.error) note(`What hears “stop” and the name at once could not be downloaded. Both work without it, a moment later. ${e.error}`, true); refresh(); } else getting(e); return undefined; }
  if (e.kind === 'voice_text' && e.from === 'win') { const box = S && S.busy ? $('steer') : $('task'); box.value = e.text; box.focus(); return undefined; }
  if (e.kind === 'voiceless') { note(e.text); return undefined; }
  if (e.kind === 'noted') { line(`Noted for later: ${e.text}`, 'say'); return undefined; }
  if (e.kind === 'skills' && e.use) line(e.from === 'online' ? `With notes from the internet: ${e.use}` : `By your skill: ${e.use}`, 'say'); if (e.kind === 'skills' && 'seek' in e) line(`Looked on the internet for: ${e.seek}${e.found ? '' : ' (nothing that fits)'}`, 'say'); if (e.kind === 'memory' || e.kind === 'skills') return refresh();
  if (e.kind === 'switched') { if (e.text) line(e.text, 'say'); return undefined; }
  if (e.kind === 'words') { words.draw(); return undefined; }
  if (e.kind === 'voice_did' && e.from === 'win' && (e.error || e.why)) { $('talk-note').hidden = false; $('talk-note').className = e.error ? 'bad' : 'soft'; $('talk-note').textContent = `${e.text ? `I heard: “${e.text}”. ` : ''}${e.error || e.why}`; }
  if (e.kind === 'voice_did') { if (e.did === 'steer' && e.ok) line(`You: ${e.text}`); if (e.error) { note(e.error, true); if (e.needsKey) page('ai'); if (e.needsAccess) page('access'); if (e.needsYes) page('job'); } return undefined; }
  if (e.kind === 'started') { $('live-keep').hidden = true; t0 = Date.now(); $('log').replaceChildren(); $('live-title').textContent = e.files ? `${e.task} (${e.files.join(', ')})` : e.task; line('Started'); } else if (e.kind === 'action') { const t = e.text || e.command; line(e.ok === false ? `${t}: ${e.held ? e.why : `not done${e.why ? `, ${e.why}` : ''}`}` : t); } else if (e.kind === 'say') { line(e.text, 'say'); } else if (e.kind === 'system_asks') line(e.reason, 'say'); else if (e.kind === 'confirm') line(`Asks you: ${e.reason || e.command}`, 'say'); else if (e.kind === 'confirm_pill') line(`In 3 seconds: ${e.reason}. Esc twice stops it.`, 'say'); else if (e.kind === 'paused') { if (!e.still) line(e.dark ? `Paused: ${e.reason}. It goes on when ${e.until}.` : `Paused: ${e.reason}. Let go, and it goes on.`); } else if (e.kind === 'resumed') { line('Goes on'); } else if (e.kind === 'rests') { line(e.on ? 'You paused it' : 'Goes on'); } else if (e.kind === 'live' && e.ok === false) line(e.error, 'bad'); else if (e.kind === 'ended') { line(`${WORDS[e.status] || e.status}: ${e.message || ''}`, e.status === 'done' ? 'good' : 'bad'); $('live-keep').hidden = !e.keep; }
  if (['started', 'ended', 'idle'].includes(e.kind)) refresh();
  return undefined;
}

// The microphone lives in this window, also for the floating bar. It is open only when the app asks for it. Which one, and what happens when it does not work: mic.js and app/lib/mic-care.js.
let sound = null; let stream = null; let micNow = ''; let wanted = 0; const context = async () => { if (sound) return sound; const ctx = new AudioContext({ sampleRate: 16000 }); await ctx.audioWorklet.addModule('mic-worklet.js'); const node = new AudioWorkletNode(ctx, 'samples', { numberOfOutputs: 0 }); node.port.onmessage = (e) => api.sound(e.data); sound = { ctx, node }; return sound; };
/** Does any sound at all come out of it? Even a silent room is never exactly still. */
async function gives(s, ms) { const { ctx } = await context(); await ctx.resume(); const from = ctx.createMediaStreamSource(s); const ear = ctx.createAnalyser(); ear.fftSize = 2048; from.connect(ear); const x = new Float32Array(2048); try { for (const t0 = Date.now(); Date.now() - t0 < ms;) { await new Promise((r) => setTimeout(r, 60)); ear.getFloatTimeDomainData(x); if (x.some((v) => v !== 0)) return true; } return false; } finally { from.disconnect(); } }
const theMic = createMic({ media: navigator.mediaDevices, listen: gives });
async function mic(on, bare = false, wish = '') {
  const mine = ++wanted; if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; } if (sound && sound.from) { sound.from.disconnect(); sound.from = null; }
  if (!on) { if (sound) sound.ctx.suspend(); api.call('micClosed'); return; }
  try {
    const got = await theMic.open({ audio: { echoCancellation: !bare, noiseSuppression: !bare, autoGainControl: !bare, channelCount: 1 }, wish });
    if (mine !== wanted) { got.stream.getTracks().forEach((t) => t.stop()); return; }
    stream = got.stream; micNow = got.name; await context(); if (mine !== wanted) return;
    await sound.ctx.resume(); if (mine !== wanted) return; api.call('micOpen', { name: got.name, other: got.other }); /* before its first sound, which would otherwise count for the one before */ sound.from = sound.ctx.createMediaStreamSource(stream); sound.from.connect(sound.node);
    stream.getAudioTracks()[0].addEventListener('ended', () => { if (mine === wanted) api.call('micFailed', { error: 'The microphone was unplugged.', why: 'none' }); }); const names = await theMic.names(); api.call('micNames', { names }); micList(names);
  } catch (e) {
    if (mine !== wanted) return; const why = e.why || 'busy';
    if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; } api.call('micFailed', { error: why === 'off' ? 'SwoopDive may not use the microphone. Turn it on under Permissions.' : why === 'none' ? 'This computer has no microphone.' : 'The microphone cannot be opened.', why, names: e.names || [], phone: e.phone || '' });
  }
}
/** The list on the page of the voice: the computer's own first, then each that is there. Before one was ever opened the computer is asked for the names, once, when somebody looks. */
let mics = null; let micsDrawn = ''; let byApp = ''; function micList(names) { mics = names; drawMics(); } const elsewhere = (name, names) => { byApp = name; micList(names); }; // on Linux the app itself has it open
function drawMics() {
  if (!mics && !$('look').hidden) { mics = []; api.call('micAll').then((r) => { if (r && Array.isArray(r.names) && r.names.length && !mics.length) micList(r.names); }).catch(() => {}); }
  const pick = $('micName'); const chosen = (S && S.settings && S.settings.micName) || ''; const now = stream ? micNow : byApp; const names = mics || []; const all = [...new Set([...names, ...(chosen ? [chosen] : [])])];
  const rows = [['', now && !chosen ? `The one of this computer (${now})` : 'The one of this computer'], ...all.map((n) => [n, names.length && !names.includes(n) ? `${n} (not here now)` : n])]; const text = JSON.stringify(rows); if (text !== micsDrawn) { micsDrawn = text; pick.replaceChildren(...rows.map(([value, textContent]) => el('option', { value, textContent }))); } if (pick.value !== chosen) pick.value = chosen;
}
$('micName').addEventListener('change', async () => { const r = await api.call('micUse', { name: $('micName').value }); if (r) note(r.why || r.error, r.ok === false); });
/** It is deaf: that stands at the top of the window until it is over, with the one thing that helps. */
function deaf(e) { $('deaf').hidden = !e.on; if (!e.on) return; $('deaf-text').textContent = e.text; $('deaf-fix').textContent = e.busy ? 'One moment…' : e.button || 'Try again'; $('deaf-fix').disabled = !!e.busy; }
if (document.documentElement.classList.contains('linux')) $('mic-how').textContent = 'When the one that you have chosen is not connected, SwoopDive takes another one and tells you.'; // there one that is silent is not tried against the others
$('deaf-fix').addEventListener('click', async () => { const r = await api.call('micFix'); if (r) note(r.why || r.error, r.ok === false); }); $('deaf-hide').addEventListener('click', () => api.call('micHide')); api.call('micState').then((e) => { if (e && e.on !== undefined) deaf(e); }).catch(() => {});
/** The system's own voices only: nothing that is read aloud leaves the computer. */
function speak({ text, lang, loud: l = 1 }) {
  const all = speechSynthesis.getVoices(); const kin = lang === 'no' ? ['no', 'nb', 'nn'] : [lang]; const own = all.filter((v) => v.localService && kin.includes(v.lang.toLowerCase().split(/[-_]/)[0]));
  if (all.length && !own.length) { quietAgain(); api.call('speaking', { text: '', none: lang }); return; } // another language's voice would stay silent or spell it out
  const u = new SpeechSynthesisUtterance(text); u.lang = lang; u.volume = l; u.voice = own.find((v) => v.default) || own[0] || null;
  u.onend = u.onerror = () => { if (!speechSynthesis.pending) { quietAgain(); api.call('speaking', { text: '' }); } }; speechSynthesis.speak(u);
}
/** The natural voices come as sound, sentence by sentence, and are played one right after the other. */
let out = null; let until = 0; let playing = []; let loud = null;
/** While somebody speaks over it our own voice is hardly heard, and comes back when it was nothing. */
let level = 1; function softer(on) { if (loud) loud.gain.setTargetAtTime((on ? 0.1 : 1) * level, out.currentTime, 0.03); if (on) speechSynthesis.pause(); else speechSynthesis.resume(); }
function play({ samples, rate, last, loud: l = 1 }) {
  if (!samples || !samples.length) return; if (!out) { out = new AudioContext(); loud = out.createGain(); loud.gain.value = l; level = l; loud.connect(out.destination); } if (l !== level) { level = l; softer(false); } out.resume(); const b = out.createBuffer(1, samples.length, rate); b.copyToChannel(samples instanceof Float32Array ? samples : new Float32Array(samples), 0);
  const s = out.createBufferSource(); s.buffer = b; s.connect(loud); const at = Math.max(out.currentTime + 0.03, until); s.start(at); until = at + b.duration + 0.12; playing.push(s);
  s.onended = () => { playing = playing.filter((x) => x !== s); if (last && !playing.length) { quietAgain(); api.call('speaking', { text: '' }); setTimeout(() => { if (!playing.length && out) out.suspend(); }, 500); } };
}
const quietAgain = () => { aloud = false; softer(false); glow(); };
function silence() { quietAgain(); for (const s of playing) { s.onended = null; try { s.stop(); } catch (_) {} } playing = []; until = 0; }
let talking = false;
function heard(e) {
  ear = e; glow();
  const mine = e.listening && e.from === 'win'; $('talk').setAttribute('aria-pressed', String(mine)); $('talk').setAttribute('aria-label', mine ? 'Done talking' : 'Talk'); $('talk').classList.toggle('hears', mine && e.hearing); $('mic-on').hidden = !e.handsFree;
  if (mine && !talking) { page('job'); $('talk').focus(); }
  if ((mine || talking) && e.text) (S && S.busy ? $('steer') : $('task')).value = e.text;
  const t = mine ? (e.ending ? 'One moment…' : e.hearing ? 'Listening. Stop talking to send it.' : 'Opening the microphone…') : e.error || (talking && e.nothing ? `I did not hear any words. ${e.handsFree ? `Say “Hey ${S.settings.callName}” when you want something.` : 'Try again.'}` : talking && e.final ? `I heard: “${e.text}”.` : ''); $('talk-note').hidden = !t; $('talk-note').textContent = t; $('talk-note').className = e.error ? 'bad' : 'soft';
  talking = mine; if (e.error) note(e.error, true);
}
/** Click: talk until you stop. Held, with the mouse or the space bar: talk until you let go. */
function talkButton(b) {
  const down = () => api.call('listen', { from: 'win' }); const up = () => api.call('release');
  b.addEventListener('pointerdown', (e) => { if (e.button === 0) { b.setPointerCapture(e.pointerId); down(); } }); b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
  b.addEventListener('keydown', (e) => { if (e.key !== ' ' && e.key !== 'Enter') return; e.preventDefault(); if (e.repeat) api.call('held'); else down(); }); b.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); up(); } });
}
talkButton($('talk')); speechSynthesis.getVoices();
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && talking) api.call('unlisten'); });
let plugged = 0; navigator.mediaDevices.addEventListener('devicechange', () => { clearTimeout(plugged); plugged = setTimeout(async () => { const wish = (S && S.settings && S.settings.micName) || ''; const better = !!stream && await theMic.better(wish); const names = await theMic.names(); if (names.length) { micList(names); api.call('micNames', { names }); } else { mics = null; drawMics(); } api.call('micChanged', { better }); }, 400); }); // one plug says it several times
$('mic-off').addEventListener('click', () => act('set', { voiceWake: false }, 'The microphone is off.'));
$('voice-get-stop').addEventListener('click', () => api.call('stopGet'));
$('callName').addEventListener('change', async () => { const typed = $('callName').value.trim(); const r = await act('set', { callName: typed }); const now = S.settings.callName; $('callName').value = now; if (r && r.ok === false) return; if (typed && now === 'SwoopDive' && !/swoop\s?dive/i.test(typed)) note(`“${typed.slice(0, 40)}” cannot be a name: it needs at least two letters. It is called SwoopDive.`, true); else note(`Saved. It is called ${now}.`); }); $('teach').addEventListener('click', teach); $('teach-stop').addEventListener('click', () => api.call('stopTeach')); $('forget-voice').addEventListener('click', () => act('forgetVoice', {}, 'Your voice is forgotten. It answers to everybody again.'));
$('answerLanguage').addEventListener('change', () => act('set', { answerLanguage: $('answerLanguage').value }, 'Saved.'));
$('voiceOnly').addEventListener('change', () => { if ($('voiceOnly').checked && !S.voice.knowsMe) { $('voiceOnly').checked = false; teach(); } else act('set', { voiceOnly: $('voiceOnly').checked }, 'Saved.'); });
$('voice').addEventListener('change', () => act('set', { voice: $('voice').checked })); $('voiceWake').addEventListener('change', () => act('set', { voiceWake: $('voiceWake').checked })); $('voiceStay').addEventListener('change', () => act('set', { voiceStay: $('voiceStay').checked })); $('voicePause').addEventListener('change', () => act('set', { voicePause: Number($('voicePause').value) }, 'Saved.')); $('voiceAuto').addEventListener('change', () => act('set', { voiceAuto: $('voiceAuto').value === 'yes' }, 'Saved.')); $('voiceLanguage').addEventListener('change', async () => { const lang = $('voiceLanguage').value; await act('set', { voiceLanguage: lang }, 'Saved.'); if (lang) await fits([lang]); });
/** Languages that the model in use does not know: the one that knows them takes its place, and is fetched when it is not here yet. */
async function fits(langs) {
  const v = S.voice; if (!v) return; const knows = (m) => !m.languages || langs.every((l) => m.languages.includes(l)); const now = v.models.find((m) => m.id === S.settings.voiceModel); if (now && now.has && knows(now)) return;
  const to = v.models.find((m) => m.has && knows(m)) || v.models.find((m) => m.id === 'precise' && knows(m)) || v.models.find(knows); const of = new Intl.DisplayNames(['en'], { type: 'language' }); const name = langs.map((l) => of.of(l)).join(' and '); if (!to) return;
  if (to.has) { await act('set', { voiceModel: to.id, voice: true }, `${now ? now.name : 'This model'} does not know ${name}. SwoopDive listens with ${to.name} now.`); return; }
  if (offline()) return; note(`${now ? now.name : 'This model'} does not know ${name}. ${to.name}, which does, is being downloaded (${MB(to.bytes)}).`); const p = api.call('getModel', { id: to.id }); refresh(); const r = await p; if (r.ok) note(`Ready: SwoopDive understands ${name} now.`); else if (r.error) note(r.error, true); refresh();
}

for (const b of document.querySelectorAll('button[data-page]')) b.addEventListener('click', () => { page(b.dataset.page); refresh(); }); explain();
for (const l of document.querySelectorAll('[role="tablist"]')) l.addEventListener('keydown', (e) => { const all = [...l.children]; const at = all.indexOf(document.activeElement); const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: all.length - 1 }[e.key]; if (at < 0 || to === undefined) return; e.preventDefault(); const b = all[(to + all.length) % all.length]; page(b.dataset.page); b.focus(); });
$('pages').addEventListener('click', () => pages($('pages').getAttribute('aria-expanded') !== 'true')); document.querySelector('nav').addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('pages').getAttribute('aria-expanded') === 'true') { pages(false); $('pages').focus(); } }); document.addEventListener('pointerdown', (e) => { if (!e.target.closest('nav')) pages(false); });
for (const a of document.querySelectorAll('[data-go]')) a.addEventListener('click', (e) => { e.preventDefault(); page(a.dataset.go); const to = $(a.dataset.go); if (to && to.matches('input, select')) to.focus({ preventScroll: true }); });
$('job-form').addEventListener('submit', (e) => { e.preventDefault(); start($('task').value, $('app').value); });
$('task').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); start($('task').value, $('app').value); } });
$('keep').addEventListener('click', () => act('save', { task: $('task').value, app: $('app').value }, 'Saved.'));
$('stop').addEventListener('click', () => api.call('stop'));
$('steer-form').addEventListener('submit', async (e) => { e.preventDefault(); const text = $('steer').value.trim(); if (!text && $('files').hidden) return; $('steer').value = ''; const r = await api.call('steer', { text }); if (r && r.ok) line(text ? `You: ${text}` : 'It has your file.'); });
$('examples').append(...EXAMPLES.map((x) => button(x, () => fill({ task: x }))));

// One form for every AI: paste a key, choose a service, or take one that runs on this computer. It stands under the tab where it was opened.
let picked = false; let changed = null; const newModel = picker({ label: 'Model', load: async () => { const r = await api.call('serviceModels', typed()); if (!r.ok) throw new Error(r.error); return { groups: [{ items: r.models.map((m) => entry(m, false)) }] }; }, pick: (m) => newModel.set(m.id) });
$('ai-model').append(newModel.node); const inCatalog = (id) => S.catalog.find((x) => x.id === id) || null; const inCatalogUrl = (u) => S.catalog.find((x) => x.url && x.url === u) || null; const WHOSE = 'SwoopDive sees whose key it is.';
/** Opens the form: `at` under which tab, `id` a service from the catalogue, `change` one that is saved. Shut, it keeps nothing of what was typed. */
function form(on, { at = 'key', id = '', url = '', model = null, change = null } = {}) {
  $('ai-form').hidden = !on; $('key-start').hidden = on && at === 'key'; $('service-all').hidden = on && at === 'key'; $('local-all').hidden = on && at === 'local'; for (const i of ['ai-key', 'ai-url', 'ai-live']) $(i).value = ''; $('ai-whose').textContent = WHOSE; picked = !!id; changed = on ? change : null; if (!on) return; $(`${at}-home`).append($('ai-form'));
  const group = (label, list) => Object.assign(el('optgroup', {}, ...list.map((x) => el('option', { value: x.id, textContent: x.live ? `${x.name} (live video)` : x.name }))), { label }); const cloud = S.catalog.filter((x) => !x.local); const other = { id: 'other', name: 'Another address (OpenAI or Anthropic format)' };
  $('ai-service').replaceChildren(...(at === 'local' ? [...S.catalog.filter((x) => x.local), other].map((x) => el('option', { value: x.id, textContent: x.name })) : [el('option', { value: '', textContent: 'Choose…' }), group('Sees your screen as live video', cloud.filter((x) => x.live)), group('Any model of', cloud.filter((x) => !x.live)), group('Everything else', [other])]));
  const was = change && !change.live ? inCatalogUrl(change.url) : null; choose(change ? (change.live ? change.id : was ? was.id : 'other') : id, change && !change.live ? { url: change.url, model: change.model } : { url, model }); $('ai-service').parentElement.hidden = !!change; $('ai-url').readOnly = !!change; $('ai-live').value = change && change.live ? S.settings.models[change.id] : '';
  $('ai-title').textContent = change ? `Change ${change.live ? NAMES[change.id] : change.name}` : at === 'local' ? 'An AI on this computer' : 'Add an API key'; const end = change && (change.live ? S.keys[change.id].end : change.key.end); if (end) $('ai-key').placeholder = `Ends in ${end}: leave it empty to keep it`;
  $('ai-form').scrollIntoView({ block: 'nearest' }); const first = [...(at === 'local' && !change ? [$('ai-url')] : []), $('ai-key'), $('ai-url'), $('ai-model').querySelector('button')].find((x) => x.getClientRects().length); if (first) first.focus({ preventScroll: true });
}
/** The fields that belong to the chosen service. */
function choose(id, { url = '', model = null } = {}) {
  $('ai-service').value = id; const x = inCatalog(id); const live = !!(x && x.live); const local = !!(x && x.local); $('ai-more').hidden = !id || live; $('ai-live-row').hidden = !live; if (live) $('ai-live').placeholder = S.defaults[id] || ''; $('ai-url-row').hidden = id !== 'other' && !local; $('ai-key-row').hidden = local; $('ai-whose').hidden = !!id || !!changed;
  $('ai-url').value = url || (x && x.url) || (id === 'other' && !inCatalogUrl($('ai-url').value) ? $('ai-url').value : ''); newModel.forget(); newModel.set(model == null ? (x && x.model) || '' : model);
  $('ai-key').placeholder = id === 'other' ? 'Only if the address needs one' : 'Paste a key of any AI service'; $('ai-get').hidden = !(x && x.get) || !!changed; if (x && x.get) { $('ai-get').href = x.get; $('ai-get').textContent = local ? `Get ${x.name}` : `Get a key at ${x.name.replace(/ \(.*$/, '')}`; }
  $('ai-note').textContent = !id ? '' : live ? 'The test opens a connection and closes it again. Nothing of your screen is sent.' : local ? 'Take a model that sees pictures. In Ollama and LM Studio, give it a context length of 32,000 or more. The test sends a red square.' : 'Best is a model that sees pictures. The test sends a red square, nothing of your screen.'; $('key-safe').hidden = local;
}
$('ai-service').addEventListener('change', () => { picked = true; choose($('ai-service').value); }); $('ai-cancel').addEventListener('click', () => { const at = $('ai-form').parentElement.id; form(false); $(at === 'key-home' ? 'key-new' : 'local-other').focus(); }); $('key-new').addEventListener('click', () => form(true)); $('local-other').addEventListener('click', () => form(true, { at: 'local', id: 'other' })); $('find-local').addEventListener('click', () => near.look(true)); $('plans-look').addEventListener('click', async () => { const had = new Set(S.plans.map((x) => x.id)); await api.call('findPlans'); await whoIsIn(true); await refresh(); const more = S.plans.filter((x) => !had.has(x.id)).map((x) => x.name); note(more.length ? `New: ${more.join(', ')}.` : 'Nothing new. A program counts once it is installed for your user on this computer.'); });
/** The services by name, to press: those most people have come first. */
const FIRST = ['openai', 'gemini', 'anthropic', 'openrouter', 'deepseek', 'perplexity', 'xai', 'vercel', 'trustedrouter', 'moonshot', 'qwen', 'zai', 'mistral'];
function chips() {
  const all = S.catalog.filter((x) => !x.local && !/-chat$/.test(x.id)); const place = (x) => (FIRST.includes(x.id) ? FIRST.indexOf(x.id) : FIRST.length); const q = $('service-find').value.trim().toLowerCase(); const hit = [...all].sort((a, b) => place(a) - place(b)).filter((x) => !q || `${x.name} ${x.id}`.toLowerCase().includes(q));
  $('ai-chips').replaceChildren(...hit.map((x) => { const b = button(x.name, () => form(true, { id: x.id })); b.prepend(brands.forName(x.name)); return b; }), button('Another address', () => form(true, { id: 'other' }), 'other')); $('service-none').hidden = !!hit.length; $('service-none').textContent = `“${q}” is not among them. Press “Another address”: any service in the OpenAI or Anthropic format works.`;
}
$('service-find').addEventListener('input', chips);
$('ai-key').addEventListener('input', async () => {
  if (changed) return; const v = $('ai-key').value.trim(); const w = v ? await api.call('whose', { key: v }) : {}; if (v !== $('ai-key').value.trim()) return;
  const id = $('ai-service').value; $('ai-whose').hidden = !!id && (!w.id || id.replace(/-chat$/, '') === w.id); $('ai-whose').textContent = !v ? WHOSE : !w.id ? 'SwoopDive does not know this kind of key. Choose its service, or “Another address”.' : w.sure ? `This is a key of ${w.name}.` : `This looks like a key of ${w.name}, but other services make the same kind. Choose the right one.`;
  if (w.id && (w.sure || !picked) && $('ai-service').value !== w.id && $('ai-form').parentElement.id === 'key-home' && !(w.live && $('ai-service').value === `${w.id}-chat`)) choose(w.id);
});
const typed = () => ({ url: $('ai-url').value.trim(), key: $('ai-key').value.trim(), model: newModel.value() });
$('ai-form').addEventListener('submit', async (e) => {
  e.preventDefault(); const id = $('ai-service').value; const x = inCatalog(id); const live = !!(x && x.live); if (!id) { note($('ai-key').value ? 'Choose the service this key is for.' : 'Paste a key, or choose a service.', true); $('ai-service').focus(); return; }
  if (!live && !$('ai-url').value.trim()) { note('Type the address first, for example https://example.com/v1.', true); $('ai-url').focus(); return; } if (!changed && x && !x.local && !$('ai-key').value.trim()) { note('Paste the key first.', true); $('ai-key').focus(); return; }
  if (!live && !newModel.value()) { newModel.open(); return; }
  const b = $('ai-save'); b.disabled = true; b.textContent = 'Testing…'; if (live && $('ai-live').value.trim() !== S.settings.models[id]) await api.call('set', { models: { [id]: $('ai-live').value.trim() } });
  const r = !live ? await api.call('saveService', typed()) : changed && !$('ai-key').value.trim() ? await api.call('testKey', { backend: id }) : await api.call('saveKey', { key: $('ai-key').value, backend: id }); b.disabled = false; b.textContent = 'Test and save';
  if (r.ok) { form(false); note(`${r.name || NAMES[r.backend || id]} answered${r.ms ? ` in ${took(r.ms)}` : ''}. ${live && changed ? 'It is saved.' : 'It is saved and in use.'}${r.sees === false ? ' This model does not see pictures: it works from the words on the screen.' : ''}`); } else note(r.error, true);
  await refresh(); if (r.ok) { page(kindOf()); const b = $(`tab-${kindOf()}`); if (document.activeElement === document.body) b.focus(); }
});

$('connect').addEventListener('click', () => act('connect', {}, 'Connected. Quit Claude and open it again.')); $('disconnect').addEventListener('click', () => act('disconnect', {}, 'SwoopDive is removed from Claude.'));
$('copy').addEventListener('click', () => { const r = document.createRange(); r.selectNodeContents($('claude-line')); const x = getSelection(); x.removeAllRanges(); x.addRange(r); document.execCommand('copy'); note('Copied.'); });
$('check').addEventListener('click', async () => { $('check').disabled = true; $('check').textContent = 'Checking…'; const list = await api.call('check'); $('check').disabled = false; $('check').textContent = 'Check my computer'; $('check-list').replaceChildren(...(Array.isArray(list) ? list : [{ name: 'Check', ok: false, note: list.error }]).map((c) => el('li', {}, el('div', {}, c.name, el('small', { textContent: [c.note, c.ms != null ? took(c.ms) : ''].filter(Boolean).join(' · ') })), el('span', { className: c.ok ? 'good' : c.soft ? 'soft' : 'bad', textContent: c.ok ? 'Works' : c.soft ? 'Not set' : 'Does not work' })))); refresh(); });
$('new-session').addEventListener('click', () => act('session', { action: 'new' }, 'A new session. SwoopDive begins without what was said before.')); $('forget').addEventListener('click', () => act('forget', {}, 'History cleared.'));
$('historyDays').addEventListener('change', async () => { const v = $('historyDays').value; await act('set', v === 'off' ? { history: false } : { history: true, historyDays: Number(v) }, v === 'off' ? 'New jobs are not kept. What is there stays until you clear it.' : 'Saved.'); });
$('known-on').addEventListener('change', () => act('set', { knownStart: $('known-on').checked }));
$('seek-on').addEventListener('change', () => act('set', { findSkills: $('seek-on').checked }));
$('hide-managers').addEventListener('change', () => act('set', { hideManagers: $('hide-managers').checked }));
for (const k of ['callTape', 'callTapeSay', 'callUsb', 'callAloud']) $(k).addEventListener('change', () => act('set', { [k]: $(k).checked })); $('calls-open').addEventListener('click', () => act('callsFolder', {}));
/** The microphone for calls (the Mac): is it there, and the button that puts it there. */
const callMic = (s) => { $('call-mic').hidden = !s || !(s.can || s.cable); $('call-mic-own').hidden = !(s && s.cable && s.deaf); if (s && s.cable) { $('call-usb-set').hidden = $('call-mic-add').hidden = true; $('call-mic-text').textContent = s.deaf ? 'Windows has made the sound cable VB-CABLE your loudspeaker, so you may hear nothing.' : s.there ? 'VB-CABLE is on this PC: in a call the other side hears SwoopDive directly. Your own microphone is back after the call.' : 'In a call SwoopDive speaks through your loudspeaker, so take your headphones off. That works for calls in a browser. Some other programs take out what comes from the loudspeaker. When the sound cable VB-CABLE by VB-Audio is on this PC, SwoopDive uses it by itself, and its voice goes straight into every call.'; return; } $('call-mic').hidden = !s || !s.can; $('call-usb-set').hidden = !s || !(s.can || s.there); if (!s || !s.can) return; $('call-mic-add').hidden = !!s.there; $('call-mic-text').textContent = s.there ? 'SwoopDive Voice is installed: in a call the other side hears SwoopDive directly.' : s.old ? 'SwoopDive Voice is here in an older version. Install the new one, so that people hear SwoopDive in calls.' : 'Programs for calls take out what comes from the loudspeaker, so nobody would hear SwoopDive. SwoopDive Voice is a microphone of its own that brings its voice straight into the call. The Mac asks for your password once, and its sound stops for a second.'; };
$('call-mic-add').addEventListener('click', async () => { $('call-mic-add').disabled = true; const r = await api.call('callMic', { action: 'install' }).catch((e) => ({ ok: false, error: e.message })); $('call-mic-add').disabled = false; if (r && r.ok) { callMic(r); note(r.text); } else note((r && r.error) || 'It could not be installed.', true); });
$('call-mic-own').addEventListener('click', async () => { const r = await api.call('callMic', { action: 'own' }).catch(() => null); if (r && r.ok && !r.deaf) { callMic(r); note('Your own loudspeaker and microphone are back.'); } else note((r && r.error) || 'Windows did not change it. Choose your loudspeaker in the sound settings of Windows.', true); });
const lookMic = () => api.call('callMic', {}).then(callMic, () => {}); lookMic();
$('camera').addEventListener('change', () => act('set', { camera: $('camera').checked })); $('system-questions').addEventListener('change', () => act('set', { systemQuestions: $('system-questions').checked }));
$('memory-on').addEventListener('change', () => act('set', { memory: $('memory-on').checked }));
$('remember-form').addEventListener('submit', async (e) => { e.preventDefault(); const text = $('remember').value.trim(); if (!text) return; const r = await api.call('memory', { action: 'add', text }); if (r.ok) $('remember').value = ''; note(r.ok ? 'I will remember that.' : r.error, !r.ok); refresh(); });
$('rules-form').addEventListener('submit', async (e) => { e.preventDefault(); const text = $('rules').value.trim(); const r = await api.call('memory', { action: 'own', text }); note(r.ok ? (text ? 'Saved. It counts from the next job on.' : 'Your instructions are empty now.') : r.error, !r.ok); refresh(); });
$('clear-memory').addEventListener('click', twice($('clear-memory'), 'Clear all of it for good?', () => act('memory', { action: 'clear' }, 'The memory is empty.')));
$('reset-row').append(sure('Reset all settings', 'Really reset?', () => act('reset', {}, 'All settings are back to the first day.')), sure('Erase everything', 'Erase all of it for good?', async () => { const r = await act('reset', { all: true }, 'Everything is erased.'); if (r && r.note) note(r.note, true); page('job'); }));
for (const k of ['approvals', 'mode', 'yields', 'speed', 'thinks', 'pointer', 'sends', 'awake', 'deleteAsk', 'micCare']) $(k).addEventListener('change', () => act('set', { [k]: $(k).value }, 'Saved.')); $('stopFor').addEventListener('change', () => act('set', { stopFor: Number($('stopFor').value) }, 'Saved.')); $('show-card').addEventListener('click', () => act('showCard', {}));
$('say-yes').addEventListener('click', () => act('set', { agreed: true }, 'Thank you. You can take it back under Permissions.')); $('may-all').addEventListener('click', async () => { if (reach.on()) await reach.off(); act('set', MAY.all, 'Everything is allowed now.'); }); $('may-ask').addEventListener('click', () => act('set', { ...MAY.ask, approvals: 'task' }, 'It asks you first now.')); $('unyes').addEventListener('click', () => act('set', { agreed: false }, 'Taken back. No AI sees your screen until you say yes again.'));
$('openAtLogin').addEventListener('change', () => act('set', { openAtLogin: $('openAtLogin').checked })); $('captcha').addEventListener('change', () => act('set', { captcha: $('captcha').checked }));
/** The keys that were pressed, as a shortcut; '' as long as it is none. */
function comboOf(e) {
  const k = e.code === 'Space' ? 'Space' : /^Key[A-Z]$/.test(e.code) ? e.code.slice(3) : /^Digit\d$/.test(e.code) ? e.code.slice(5) : /^F\d{1,2}$/.test(e.code) ? e.code : '';
  const mac = S.platform === 'darwin'; const mods = [(mac ? e.metaKey : e.ctrlKey) && 'CommandOrControl', mac && e.ctrlKey && 'Control', e.altKey && 'Alt', e.shiftKey && 'Shift'].filter(Boolean);
  if (!k || (!mods.some((m) => m !== 'Shift') && !/^F/.test(k))) { if (!['Escape', 'Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Fn'].includes(e.key)) note(`A shortcut is a letter, a digit or Space together with ${mac ? 'Command, Control or Option' : 'Ctrl'}. F1 to F12 work alone.`, true); return ''; }
  return [...mods, k].join('+');
}
for (const field of KEYS) $(field).addEventListener('keydown', (e) => {
  if (e.key === 'Tab') return; e.preventDefault();
  if (e.key === 'Backspace') { act('set', { [field]: '' }, 'The shortcut is off.'); return; }
  const k = comboOf(e); if (k) act('set', { [field]: k }, 'Saved.');
});
// A new voice, speed or way of talking is heard at once.
for (const k of ['talks', 'talkVoice', 'talkTone', 'talkSpeed', 'talkLoud']) $(k).addEventListener('change', async () => { await act('set', { [k]: k === 'talkSpeed' || k === 'talkLoud' ? Number($(k).value) : $(k).value }); if (k !== 'talks' && k !== 'talkTone') api.call('sampleVoice'); });
$('sample').addEventListener('click', () => api.call('sampleVoice')); $('talk-drop').addEventListener('click', () => act('dropModel', { id: 'talk' }, 'The natural voices are removed.'));
$('hello-form').addEventListener('submit', (e) => { e.preventDefault(); hello(true); }); $('hello-quiet').addEventListener('click', () => hello(false)); $('hello-name').addEventListener('input', hey);
$('india-load').addEventListener('click', async () => { const v = (S && S.voice) || {}; const m = (v.natural || {}).india || {}; if (m.has) return act('dropModel', { id: 'india' }, 'They are removed.'); if ((v.waits || []).includes('india')) return act('stopGet', { id: 'india' }); if (offline()) return undefined; const p = api.call('getModel', { id: 'india' }); refresh(); const r = await p; if (r.ok) note('The Indian voices are here.'); else if (r.error) note(r.error, true); return refresh(); });
$('talk-load').addEventListener('click', async () => { if (S && S.voice && (S.voice.waits || []).includes('talk')) return act('stopGet', { id: 'talk' }); if (offline()) return undefined; const calls = forCalls; const p = api.call('getModel', { id: 'talk', calls }); refresh(); const r = await p; if (r.ok) { note('The natural voices are here.'); if (!calls) api.call('sampleVoice'); } else if (r.error) note(r.error, true); refresh(); });
window.addEventListener('focus', () => { if (document.readyState !== 'loading') refresh(); }); // before that the other scripts are not there yet
window.addEventListener('DOMContentLoaded', () => { api.on(event); page('job'); refresh(); }); // the pages of absent.js are there then; an answer that comes at once would not find them
