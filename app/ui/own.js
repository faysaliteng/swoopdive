'use strict';
/**
 * The page "Your jobs": every saved job in one list, those that need an AI and those that do not. The latter are steps in plain words, one in each line: written by hand, recorded, made of a job an AI
 * has done, or taken from a file.
 * What a line means is read by the app (`own.read`), never here: this page shows what it said, and sends back what the user wrote.
 */
const own = (() => {
  const call = window.swoopdive.own; const auto = (n) => { n.dir = 'auto'; return n; }; const show = (id, on) => { $(id).hidden = !on; };
  let jobs = []; let examples = []; let edit = null; let told = null; let turn = 0; let timer = 0; let marks = new Map(); let shut = false; let all = []; let now = null; // all: every kind of step; now: the job that is running, and where it is
  const LEVELS = [['easy', 'Easy'], ['more', 'A little more'], ['big', 'Bigger ones']];

  // ---- the steps in the editor -----------------------------------------------------------------------------------------------------------------------
  const rows = () => [...$('own-steps').children]; const linesOf = () => rows().map((r) => r.querySelector('textarea').value); const icon = (sign, name, f) => { const b = button(sign, f, 'tool'); b.title = name; b.setAttribute('aria-label', name); return b; };
  function step(text = '') {
    const t = auto(el('textarea', { rows: 1, value: text, spellcheck: false })); const li = el('li', { className: 'step' }); const at = () => rows().indexOf(li);
    const put = (n, x, sel) => { const r = step(x); const next = rows()[n]; if (next) next.before(r); else $('own-steps').append(r); const f = r.querySelector('textarea'); f.focus(); if (sel) f.setSelectionRange(...sel); else f.setSelectionRange(0, 0); return r; };
    t.addEventListener('input', () => { if (/\n/.test(t.value)) { const [first, ...rest] = t.value.split(/\r?\n/); t.value = first; let n = at(); for (const x of rest) put(++n, x); const f = rows()[n].querySelector('textarea'); f.setSelectionRange(f.value.length, f.value.length); } marks.clear(); said(li, null); later(); });
    t.addEventListener('focus', () => means(at())); t.addEventListener('keydown', (e) => {
      if (e.isComposing) return; const n = at();
      if (e.key === 'Enter') { e.preventDefault(); const c = t.selectionStart; const rest = t.value.slice(t.selectionEnd); t.value = t.value.slice(0, c); put(n + 1, rest); later(); }
      else if (e.key === 'Backspace' && !t.selectionStart && !t.selectionEnd && n > 0) { e.preventDefault(); const f = rows()[n - 1].querySelector('textarea'); const c = f.value.length; f.value += t.value; li.remove(); f.focus(); f.setSelectionRange(c, c); later(); }
      else if (e.altKey && ['ArrowUp', 'ArrowDown'].includes(e.key)) { e.preventDefault(); move(e.key === 'ArrowUp' ? -1 : 1); }
      else if (e.key === 'ArrowUp' && !t.selectionStart && n > 0) { e.preventDefault(); rows()[n - 1].querySelector('textarea').focus(); } else if (e.key === 'ArrowDown' && t.selectionEnd === t.value.length && rows()[n + 1]) { e.preventDefault(); rows()[n + 1].querySelector('textarea').focus(); }
    });
    const move = (by) => { const to = rows()[at() + by]; if (!to) return; if (by < 0) to.before(li); else to.after(li); t.focus(); later(); };
    li.append(el('span', { className: 'step-n' }), el('div', { className: 'step-text' }, t, el('small', { className: 'step-why', hidden: true }), el('div', { className: 'step-said', hidden: true })), el('span', { className: 'step-does' }, icon('▶', 'Try this step', () => tryOne(at())), icon('↑', 'Move up', () => move(-1)), icon('↓', 'Move down', () => move(1)), icon('✕', 'Remove', () => { const n = at(); li.remove(); if (!rows().length) $('own-steps').append(step()); const f = rows()[Math.min(n, rows().length - 1)]; f.querySelector('textarea').focus(); later(); }))); return li;
  }
  const fillSteps = (lines, notes = []) => { $('own-steps').replaceChildren(...(lines.length ? lines : ['']).map((x) => step(x))); for (const n of notes) if (rows()[n.at]) said(rows()[n.at], n); show('own-each', notes.some((n) => n.kind === 'value' && n.name)); };
  /** What is to be known of a step that was made of an AI's job: where a value came from, and where the AI had decided something itself. It goes when the user writes the line anew. */
  const WAYS = [['always', 'Always the same'], ['ask', 'Ask me'], ['ai', 'Let the AI do this step']];
  function said(li, n) {
    li.told = n; const box = li.querySelector('.step-said'); box.hidden = !n; if (!n) { box.replaceChildren(); return; } const turn1 = (x) => async () => { const r = await call.decided({ lines: linesOf(), notes: notesNow(), at: rows().indexOf(li), ...x }); if (r.ok) { fillSteps(r.lines, r.marks); look1(); } else told1(r); };
    const ways = n.lines ? WAYS.filter(([k]) => n.lines[k]).map(([k, text]) => { const b = button(n.kind === 'hand' && k === 'ask' ? 'I do it myself' : text, turn1({ how: k })); b.setAttribute('aria-pressed', String(n.now === k)); return b; }) : n.kind === 'value' && n.name && n.value ? [button('Always the same', turn1({ name: n.name }))] : []; box.className = `step-said ${n.kind}`; box.replaceChildren(auto(el('small', { textContent: n.said })), ...(ways.length ? [el('span', { className: 'step-ways' }, ...ways)] : []));
  }
  const notesNow = () => rows().flatMap((li, at) => (li.told ? [{ ...li.told, at }] : []));
  const later = () => { clearTimeout(timer); timer = setTimeout(look1, 160); };
  /** What the app understood of every line: a sign at each, and one sentence where something is missing. */
  async function look1() {
    clearTimeout(timer); const me = ++turn; const r = await call.read({ lines: linesOf() }); if (me !== turn || !r || !r.lines) return; told = r;
    rows().forEach((li, i) => {
      const x = r.lines[i] || {}; const empty = !linesOf()[i].trim(); const m = marks.get(i); const n = li.querySelector('.step-n'); const t = li.querySelector('textarea'); const w = li.querySelector('.step-why'); li.className = `step in-${Math.min(4, x.depth || 0)}${empty ? ' empty' : x.ok ? '' : ' unclear'}${x.unsure ? ' unsure' : ''}${m ? ` ${m.how}` : ''}`;
      n.textContent = empty ? '' : m && m.how === 'now' ? '▸' : !x.ok || (m && m.how === 'stuck') ? '!' : '✓'; n.title = empty ? '' : x.ok ? 'Understood' : 'Not clear yet'; t.setAttribute('aria-label', `Step ${i + 1}${empty ? '' : x.ok ? ', understood' : ', not clear yet'}`); const why = (m && m.why) || (!empty && !x.ok ? x.why : '') || x.unsure || ''; w.textContent = why; w.hidden = !why;
    }); const at = rows().findIndex((l) => l.contains(document.activeElement)); means(at); const bad = r.lines.filter((x, i) => !x.ok && linesOf()[i].trim()).length; $('own-try').disabled = !!bad || !linesOf().some((x) => x.trim());
  }
  /** The line the keyboard is in, said back in other words. */
  function means(at) { const x = told && told.lines[at]; const asks = told && told.asks.length ? `Asks you at the start for: ${told.asks.map((a) => a.name).join(', ')}.` : ''; $('own-means').textContent = x && x.ok && x.means ? `${x.means}${/[.!?]$/.test(x.means) ? '' : '.'}` : asks; }
  async function tryOne(at) { await look1(); const x = told.lines[at]; if (!x || !x.ok) { note((x && x.why) || 'Write the step first.', true); return; } const r = await needing((values) => call.tryStep({ id: edit.id, lines: linesOf(), at, values }), rows()[at], 'Try it'); if (!r) return; marks = new Map([[at, { how: r.ok ? 'held' : 'stuck', why: r.ok ? '' : r.error }]]); if (r.ok) note(r.text || 'This step works.'); look1(); }
  /** "+ Step": every kind of step with an example of it; the part to change is marked in the new line. */
  function kinds() {
    const box = $('own-kinds'); if (box.childElementCount) return; for (const g of all) box.append(el('p', { className: 'lab', textContent: g.name }), el('div', { className: 'chips' }, ...g.steps.map(({ name, line }) => { const b = button(name, () => add(line)); b.title = line; return b; })));
  }
  function add(text) { const all = text.split('\n'); let at = rows().findIndex((l) => l.classList.contains('was')); if (at < 0) at = rows().length - 1; const here = rows()[at]; const empty = here && !here.querySelector('textarea').value.trim(); all.forEach((x, i) => { const r = step(x); if (empty && !i) here.replaceWith(r); else rows()[at + i - (empty ? 0 : 0) + (empty ? -1 : 0)].after(r); }); const first = rows()[at + (empty ? 0 : 1)].querySelector('textarea'); first.focus(); const m = /[“"]([^”"]+)[”"]|(~\/\S+)|\d+/.exec(first.value); if (m) { const from = m.index + (m[1] ? 1 : 0); first.setSelectionRange(from, from + (m[1] || m[0]).length); } later(); }
  $('own-steps').addEventListener('focusin', (e) => { for (const r of rows()) r.classList.toggle('was', r.contains(e.target)); });

  // ---- the editor ------------------------------------------------------------------------------------------------------------------------------------
  function open(j, { note: text = '', title = '' } = {}) {
    edit = { id: j.id || '', from: j.from || 'user', of: j.of || '' }; marks.clear(); told = null; $('own-form-title').textContent = title || (j.id ? 'Change this job' : 'A job of your own'); $('own-form-note').textContent = text; show('own-form-note', !!text); $('own-name').value = j.name || ''; $('own-say').value = j.say || ''; $('own-key').value = j.key ? pretty(j.key) : ''; $('own-key').dataset.key = j.key || ''; $('own-boot').checked = !!j.start; $('own-ai').checked = !!j.ai; show('own-kinds', false); show('own-ask-row', false); show('own-new-steps', false); $('own-add').setAttribute('aria-expanded', 'false'); $('own-ask-ai').setAttribute('aria-expanded', 'false');
    fillSteps(j.lines || [], j.marks || []); page('jobs'); only('own-form'); saying(); look1(); document.querySelector('main').scrollTop = 0; if (!j.name) $('own-name').focus({ preventScroll: true });
  }
  const saying = () => { const n = $('own-name').value.trim(); $('own-when-say').textContent = n ? `Press “Run”, or type or say “run ${n}”.` : 'Press “Run”, or type or say “run” and its name.'; };
  /** The list, or what is being changed: one of them stands there. */
  const only = (id) => { for (const x of ['own-home', 'own-form', 'own-ai-form']) show(x, x === id); };
  const close = () => { only('own-home'); edit = null; told = null; marks.clear(); $('own-steps').replaceChildren(); };
  const typed = () => ({ id: edit.id, from: edit.from, of: edit.of, name: $('own-name').value.trim(), lines: linesOf(), say: $('own-say').value.trim(), key: $('own-key').dataset.key || '', start: $('own-boot').checked, ai: $('own-ai').checked });
  async function save() { const r = await call.save(typed()); if (!r.ok) { note(r.error, true); if (r.at !== undefined && rows()[r.at]) rows()[r.at].querySelector('textarea').focus(); return null; } edit.id = r.id; return r; }

  // ---- values that are asked for ---------------------------------------------------------------------------------------------------------------------
  /** Asks for the values under this row. → { name: value }, or null when the user goes back. Nothing to ask: at once. */
  function asked(list, li, go = 'Start', more = []) {
    if (!list || !list.length) return Promise.resolve({}); for (const f of document.querySelectorAll('.own-ask')) f.remove();
    return new Promise((done) => {
      const fields = list.map((a) => { const f = a.kind === 'list' || a.kind === 'table' ? el('textarea', { rows: 4, value: a.value || '' }) : el('input', { value: a.value || '', type: 'text' }); auto(f); f.autocomplete = 'off'; const pick = ['file', 'folder', 'table'].includes(a.kind) ? button('Choose', async () => { const r = await call.choose({ what: a.kind }); if (r.ok && r.path) f.value = r.path; }) : null; return [a, f, el('label', {}, a.ask || `${a.name[0].toUpperCase()}${a.name.slice(1)}`, a.kind === 'list' ? el('span', { className: 'soft', textContent: ' (one in each line)' }) : '', f), pick]; });
      const end = (v) => { form.remove(); done(v); }; const form = el('form', { className: 'own-ask form' }, ...fields.flatMap(([, , l, b]) => (b ? [el('div', { className: 'row' }, Object.assign(l, { className: 'grow' }), b)] : [l])), ...more, el('div', { className: 'row' }, el('button', { className: 'main', textContent: go }), button('Cancel', () => end(null)))); form.addEventListener('submit', (e) => { e.preventDefault(); end(Object.fromEntries(fields.map(([a, f]) => [a.name, f.value]))); }); li.append(form); fields[0][1].focus();
    });
  }

  /** Something that may need values first: it is asked, and begins with them. null: the user went back. */
  async function needing(f, li, go) { let r = await f({}); while (r && r.needs) { if (r.error && r.again) note(r.error, true); const v = await asked(r.needs, li, go); if (!v) return null; r = await f(v); if (r && r.needs) r.again = true; } return r; }

  // ---- the lists -------------------------------------------------------------------------------------------------------------------------------------
  const told1 = (r) => { if (r && r.error) note(r.error, true); if (r && r.needsAccess) page('access'); if (r && r.needsKey) page('ai'); if (r && r.needsYes) page('job'); };
  async function run(j, li) { const r = await needing((values) => call.run({ id: j.id, needsAI: !!j.needsAI, values }), li, 'Start'); if (r && !r.ok) told1(r); }
  const lastOf = (j) => (now && now.id === j.id ? el('small', { className: 'own-now', textContent: now.text || 'It is running…' }) : !j.last ? null : j.last.ok ? el('small', { textContent: `Done ${new Date(j.last.at).toLocaleString()} · ${took(j.last.ms)}` }) : j.last.stopped ? el('small', { textContent: `You stopped it at step ${j.last.line}` }) : el('small', { className: 'bad', textContent: `Stopped at step ${j.last.line}: ${j.last.why}` }));
  const about = (j) => (j.needsAI ? [j.app ? `in ${j.app}` : '', j.task !== j.name ? j.task.replace(/\s+/g, ' ').slice(0, 120) : ''] : [`${j.steps} ${j.steps === 1 ? 'step' : 'steps'}`, j.say ? `“${j.say}”` : '', j.key ? pretty(j.key) : '', j.start ? 'after the start of this computer' : '', ...j.plans.map((p) => p.rule)]).filter(Boolean).join(' · ');
  const sign = (j) => el('span', { className: `sign ${j.needsAI ? 'ai' : ''}`, textContent: j.needsAI ? 'with AI' : 'without an AI' });
  /** Running, or its three buttons: the same ones in the same order for every job. */
  const first = (j, li) => (now && now.id === j.id ? [button('Stop', () => api.call('stop'), 'stop')] : [button('Run', () => run(j, li), 'main')]);
  function row(j) {
    const li = el('li', { className: 'own-job' }); li.dataset.id = j.id; const more = el('div', { className: 'own-more', hidden: true }); const flip = button('More', () => { more.hidden = !more.hidden; flip.setAttribute('aria-expanded', String(!more.hidden)); }); flip.setAttribute('aria-expanded', 'false'); const gone = button('Delete', () => {}); gone.addEventListener('click', twice(gone, 'Delete it for good?', async () => { const r = await call.remove({ id: j.id, needsAI: !!j.needsAI }); if (!r.ok) told1(r); draw(); }));
    more.append(...(j.needsAI ? [button('Keep it, without an AI', () => keep({ id: j.id }))] : []), button('Plan', () => plan(j)), ...(j.needsAI ? [] : [button('Copy', async () => { const r = await call.copy({ id: j.id }); if (r.ok) draw(); else told1(r); }), button('Export', () => give([j], li)), ...(j.back ? [button(j.back === 1 ? 'Put the file back' : `Put ${j.back} files back`, async () => { const r = await call.back({ id: j.id }); if (r.ok) note(r.text); else told1(r); })] : [])]), gone);
    li.append(el('div', {}, el('span', { className: 'own-name' }, auto(el('strong', { textContent: j.name })), sign(j)), auto(el('small', { textContent: about(j) })), lastOf(j) || ''), does(...first(j, li), button('Change', () => change(j)), flip), ...(j.stopped && !(now && now.id === j.id) ? [el('div', { className: 'own-more own-stuck' }, button('Go on', async () => { const r = await call.goOn({ id: j.id }); if (!r.ok) told1(r); }), button('Leave this step out', async () => { const r = await call.goOn({ id: j.id, skip: true }); if (!r.ok) told1(r); }), button('Let an AI repair the steps', () => repair(j)))] : []), more); return li;
  }
  /** The last three, on the page Job. */
  const brief = (j) => { const li = el('li', { className: 'own-job' }); li.dataset.id = j.id; li.append(el('div', {}, el('span', { className: 'own-name' }, auto(el('strong', { textContent: j.name })), sign(j)), now && now.id === j.id ? lastOf(j) : ''), does(...first(j, li))); return li; };
  async function change(j) {
    if (j.needsAI) { edit = { id: j.id, needsAI: true }; $('own-ai-name').value = j.name; $('own-ai-task').value = j.task; $('own-ai-app').value = j.app || ''; page('jobs'); only('own-ai-form'); document.querySelector('main').scrollTop = 0; $('own-ai-task').focus({ preventScroll: true }); return; }
    const r = await call.get({ id: j.id }); if (r.ok) open(r.job); else told1(r);
  }
  const plan = (j) => { page('schedule'); schedule.own(j); };
  const example = (x) => { const li = el('li', {}); li.append(el('div', {}, el('strong', { textContent: x.name }), el('small', { textContent: x.about })), does(button('Try it', async (e) => { const b = e.target; b.disabled = true; const r = await needing((values) => call.example({ id: x.id, how: 'try', values }), li, 'Try it'); b.disabled = false; if (r && !r.ok) told1(r); else if (r) draw(); }), button('Make it mine', async () => { const r = await call.example({ id: x.id, how: 'mine' }); if (r.ok) open(r.job, { note: `${x.about} This is your copy.${r.change ? ` ${r.change}` : ' Change what you like, then save it.'}` }); else told1(r); }))); return li; };
  async function draw() {
    const r = await call.list(); if (!r || !r.ok) return; ({ jobs, examples } = r); all = r.kinds || all; if (!r.busy) now = null; $('own-record').disabled = !!r.recording || r.recorder === false; $('own-short-record').disabled = $('own-record').disabled; if (r.recorder === false) for (const id of ['own-record', 'own-short-record']) $(id).title = r.recorderWhy || ''; show('own-red', !!r.recording);
    fresh($('own'), jobs.map(row)); show('own', !!jobs.length); const l = [...jobs].sort((a, b) => ((b.last && b.last.at) || b.at || 0) - ((a.last && a.last.at) || a.at || 0)).slice(0, 3); fresh($('own-last'), l.map(brief)); show('own-last', !!l.length); show('own-none', !l.length); $('own-short-all').textContent = jobs.length > 3 ? `All ${jobs.length}` : 'All of them';
    if (!$('own-examples').childElementCount) $('own-examples').append(...LEVELS.flatMap(([id, name]) => { const e = examples.filter((x) => x.level === id); return e.length ? [el('h3', { textContent: name }), el('ul', { className: 'list rows' }, ...e.map(example))] : []; })); if (jobs.length && !shut) { shut = true; $('own-learn').open = false; } show('own-practice', !!r.practising); if (r.came) came(r.came);
  }

  // ---- Record ----------------------------------------------------------------------------------------------------------------------------------------
  const redSteps = (e) => { const l = $('own-red-list'); l.start = Math.max(1, e.steps - e.last.length + 1); l.replaceChildren(...e.last.map((t) => auto(el('li', { textContent: t })))); };
  async function record() { $('own-red-list').replaceChildren(); $('own-record').disabled = true; const r = await call.record(); if (!r.ok) { $('own-record').disabled = false; told1(r); return; } if (!r.waits) red(true); }
  /** While it records, the list makes room for what was seen. */
  const red = (on) => { show('own-red', on); $('own-record').disabled = on; $('own-short-record').disabled = on; if (on) { page('jobs'); only('own-home'); } };
  async function stop() { const r = await call.recordStop(); red(false); if (!r.ok) told1(r); } // what was recorded comes with the event, whoever has stopped it
  function recorded(j) { if (!j || !j.lines.length) { note('Nothing was recorded.'); return; } open(j, { title: 'What you showed', note: `${j.lines.length} ${j.lines.length === 1 ? 'step' : 'steps'}. Read them, change what you like, and give it a name. Nothing is saved yet.${j.notes ? ` ${j.notes}` : ''}` }); }

  // ---- a job of an AI, kept without one ----------------------------------------------------------------------------------------------------------------
  async function keep(which) { const r = await call.keep(which); if (!r.ok) { told1(r); return; } const n = r.job.marks.filter((x) => x.kind === 'decided').length; open(r.job, { title: 'Keep it, without an AI', note: `These steps are what was done. ${n ? `At ${n === 1 ? 'one of them' : `${n} of them`} the AI had decided something itself: choose there what happens the next time. ` : ''}Press “Try it once” to see which steps hold, then save it.${r.job.told ? ' What the AI told you at the end is not part of it.' : ''}` }); }

  // ---- help of an AI ----------------------------------------------------------------------------------------------------------------------------------
  /** Old and new beside each other: nothing is changed before the user takes it. */
  function propose(r) {
    const box = $('own-new-steps'); const side = (title, list, cls) => el('div', {}, el('p', { className: 'lab', textContent: title }), el('ol', { className: `side ${cls}` }, ...list.map(([text, how, depth]) => { const li = auto(el('li', { textContent: text, className: `${how} in-${depth || 0}` })); return li; })));
    box.replaceChildren(el('h3', { textContent: 'What the AI proposes' }), r.say ? auto(el('p', { className: 'soft', textContent: r.say })) : '', el('div', { className: 'sides' }, side('Now', r.before, 'old'), side('New', r.after, 'new')), el('div', { className: 'row' }, button('Take the new steps', () => { fillSteps(r.lines); show('own-new-steps', false); look1(); note('Taken. It is saved when you press “Save”.'); }, 'main'), button('Leave it as it was', () => show('own-new-steps', false)))); show('own-new-steps', true); box.scrollIntoView({ block: 'nearest' });
  }
  async function ask() { const say = $('own-ask').value.trim(); if (!say) return; const b = $('own-ask-go'); b.disabled = true; b.textContent = 'Asking…'; const r = await call.repair({ id: edit.id, lines: linesOf(), say }); b.disabled = false; b.textContent = 'Ask'; if (!r.ok) { told1(r); if (r.needsKey) page('ai'); return; } $('own-ask').value = ''; propose(r); }
  async function repair(j) { const g = await call.get({ id: j.id }); if (!g.ok) { told1(g); return; } open(g.job); note('The AI is looking at the steps…'); const r = await call.repair({ id: j.id, lines: g.job.lines, stuck: true }); if (!r.ok) { told1(r); if (r.needsKey) page('ai'); return; } show('note', false); propose(r); }

  // ---- files: out and in -----------------------------------------------------------------------------------------------------------------------------
  /** Before a job goes out as a file, the user sees what stands in it, and can turn a name or an address into a question. */
  async function give(list, li) {
    const ids = list.map((j) => j.id); const r = await call.inside({ ids }); if (!r.ok) { told1(r); return; } for (const f of document.querySelectorAll('.own-ask')) f.remove();
    const name = `own-lock-${ids[0]}`; const way = (value, text, about, on) => el('label', { className: 'tick' }, el('input', { type: 'radio', name, value, checked: on }), el('span', {}, text, el('small', { textContent: about }))); const word = el('input', { type: 'password', autocomplete: 'new-password', placeholder: 'A password for this file' }); word.setAttribute('aria-label', 'A password for this file'); word.hidden = true;
    const ticks1 = r.values.map((v) => { const i = el('input', { type: 'checkbox', value: v.id, checked: v.ask }); return el('label', { className: 'tick' }, i, el('span', {}, auto(el('span', { textContent: v.text })), el('small', { textContent: `Ask for it instead (${v.where})` }))); });
    const form = el('form', { className: 'own-ask form' }, el('p', { textContent: list.length > 1 ? `${list.length} jobs go into one file.` : '' }), ...(ticks1.length ? [el('p', { className: 'lab', textContent: 'This stands in it. Whoever gets the file can read it:' }), ...ticks1] : [el('p', { className: 'soft', textContent: 'No names or addresses stand in it.' })]), el('p', { className: 'lab', textContent: 'Who can open it' }), way('open', 'Opens in SwoopDive and Akron Code', 'Other programs cannot read it, but do not put secrets in it: somebody who knows how can still get at them.', true), way('word', 'Only with a password', 'You choose it, and tell it to the person yourself. Without it nobody can open the file, you included.', false), word, el('div', { className: 'row' }, el('button', { className: 'main', textContent: 'Export' }), button('Cancel', () => form.remove())));
    form.addEventListener('change', () => { word.hidden = form.querySelector(`input[name="${name}"]:checked`).value !== 'word'; }); form.addEventListener('submit', async (e) => { e.preventDefault(); const lock = !word.hidden; if (lock && !word.value) { word.focus(); return; } const s = await call.export({ ids, password: lock ? word.value : '', ask: [...form.querySelectorAll('input[type="checkbox"]:checked')].map((i) => i.value) }); word.value = ''; if (s.no) return; if (!s.ok) { told1(s); return; } form.remove(); note(`Saved as ${s.name}.`); }); if (!form.firstChild.textContent) form.firstChild.remove(); li.append(form); form.scrollIntoView({ block: 'nearest' });
  }
  /** What came in a file: shown whole, with what it opens, types, sends and deletes. It cannot run before the user takes it. */
  function came(c) {
    const box = $('own-came'); show('own-came', !!c); if (!c) return; if (c.locked) { const word = el('input', { type: 'password', autocomplete: 'off' }); const f = el('form', {}, el('h3', { textContent: 'This file has a password' }), el('p', { className: 'soft' }, auto(el('span', { textContent: c.name }))), el('label', {}, 'Password', word), el('div', { className: 'row' }, el('button', { className: 'main', textContent: 'Open' }), button('Cancel', async () => { await call.refuse(); came(null); }))); f.addEventListener('submit', async (e) => { e.preventDefault(); const r = await call.unlock({ password: word.value }); word.value = ''; if (!r.ok) { told1(r); return; } came(r.came); }); box.replaceChildren(f); word.focus({ preventScroll: true }); return; }
    const facts = (j) => el('ul', { className: 'marks' }, ...j.does.map(([what, list]) => el('li', {}, el('strong', { textContent: `${what}: ` }), auto(el('span', { textContent: list.join(', ') })))));
    box.replaceChildren(el('h3', { textContent: c.jobs.length === 1 ? 'A job from a file' : `${c.jobs.length} jobs from a file` }), el('p', { className: 'soft', textContent: `${c.name}${c.by ? `, made by ${c.by}` : ''}. Read it before you take it. Nothing of it runs before that.` }), ...c.jobs.slice(0, 30).map((j) => { const d = el('details', { className: 'about', open: c.jobs.length === 1 }, el('summary', {}, auto(el('span', { textContent: `${j.name}, ${j.lines.length} ${j.lines.length === 1 ? 'step' : 'steps'}` }))), facts(j), el('ol', { className: 'side' }, ...j.lines.map((l) => auto(el('li', { textContent: l.text, className: `in-${Math.min(4, l.depth || 0)}${l.ok ? '' : ' gone'}` }))))); return d; }), c.jobs.length > 30 ? el('p', { className: 'soft', textContent: `And ${c.jobs.length - 30} more.` }) : '', c.plans ? el('p', { className: 'soft', textContent: 'The times that came with it are off until you turn them on under “Schedule and away”.' }) : '', el('div', { className: 'row' }, button(c.jobs.length === 1 ? 'Take it' : 'Take them all', async () => { const r = await call.accept(); if (!r.ok) { told1(r); return; } came(null); note(r.text || 'It stands in your list now.'); draw(); }, 'main'), button('Do not take it', async () => { await call.refuse(); came(null); }))); box.scrollIntoView({ block: 'nearest' });
  }
  async function look(paths) { const r = await call.look({ paths }); if (!r.ok) { told1(r); return; } page('jobs'); if (!edit) only('own-home'); came(r.came); }

  // ---- buttons -----------------------------------------------------------------------------------------------------------------------------------------
  $('own-record').addEventListener('click', record); $('own-red-stop').addEventListener('click', stop); $('own-new').addEventListener('click', () => open({ lines: [] })); $('own-close').addEventListener('click', close); $('own-name').addEventListener('input', saying);
  $('own-each-go').addEventListener('click', async () => { const r = await call.eachRow({ lines: linesOf(), notes: notesNow() }); if (r.none) return; if (!r.ok) { told1(r); return; } fillSteps(r.lines, r.marks); look1(); note(`Once for each of the ${r.rows} rows.`); });
  $('own-keep').addEventListener('click', () => keep({})); // the job that has just ended
  $('own-pick').addEventListener('click', async () => { const r = await call.pick(); if (r.none) return; if (!r.ok) { told1(r); return; } came(r.came); });
  $('own-add').addEventListener('click', () => { kinds(); const on = $('own-kinds').hidden; show('own-kinds', on); $('own-add').setAttribute('aria-expanded', String(on)); }); $('own-ask-ai').addEventListener('click', () => { const on = $('own-ask-row').hidden; show('own-ask-row', on); $('own-ask-ai').setAttribute('aria-expanded', String(on)); if (on) $('own-ask').focus(); }); $('own-ask-go').addEventListener('click', ask); $('own-ask').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); ask(); } });
  $('own-form').addEventListener('submit', async (e) => { e.preventDefault(); const r = await save(); if (!r) return; note(`Saved: ${r.name}.`); close(); draw(); });
  $('own-try').addEventListener('click', async () => { await look1(); marks = new Map(); const r = await needing((values) => call.tryAll({ ...typed(), values }), $('own-form').lastElementChild, 'Try it'); if (r && !r.ok) told1(r); });
  $('own-ai-form').addEventListener('submit', async (e) => { e.preventDefault(); const r = await call.save({ id: edit.id, needsAI: true, name: $('own-ai-name').value.trim(), task: $('own-ai-task').value, app: $('own-ai-app').value.trim() }); if (!r.ok) { told1(r); return; } note(`Saved: ${r.name}.`); close(); draw(); }); $('own-ai-close').addEventListener('click', close);
  $('own-short-record').addEventListener('click', record); $('own-short-all').addEventListener('click', () => { page('jobs'); if (!edit) only('own-home'); }); $('own-practice-open').addEventListener('click', async () => { const r = await call.practice(); if (!r.ok) told1(r); }); $('own-practice-gone').addEventListener('click', twice($('own-practice-gone'), 'Really remove it?', async () => { const r = await call.unpractise(); if (!r.ok) told1(r); else note('It is in the bin.'); draw(); }));
  $('own-key').addEventListener('keydown', (e) => { if (e.key === 'Tab') return; e.preventDefault(); if (['Backspace', 'Delete', 'Escape'].includes(e.key)) { $('own-key').value = ''; $('own-key').dataset.key = ''; return; } const k = comboOf(e); if (!k) return; $('own-key').value = pretty(k); $('own-key').dataset.key = k; });
  document.addEventListener('drop', (e) => { const f = e.dataTransfer && [...e.dataTransfer.files]; if (!f || !f.length || !f.every((x) => /\.akron$/i.test(x.name))) return; e.preventDefault(); e.stopImmediatePropagation(); document.body.classList.remove('drop'); look(f.map(api.pathOf).filter(Boolean)); }, true);

  /** News while a job runs: which line it is at, which ones held, and where it stopped. */
  function event(e) {
    if (e.kind === 'own_record') { if (e.on === false) { red(false); if (e.job) recorded(e.job); else if (e.why) note(e.why, true); } else if (e.on) { $('own-red-list').replaceChildren(); red(true); } else if (e.last) redSteps(e); return; }
    if (e.kind === 'own_came') { page('jobs'); if (!edit) only('own-home'); came(e.came); return; } if (e.kind === 'own_list') { draw(); return; }
    if (e.kind === 'own_ask') { page('jobs'); if (!edit) only('own-home'); draw().then(() => { const li = $('own').querySelector(`[data-id="${CSS.escape(e.id)}"]`); const j = jobs.find((x) => x.id === e.id); if (li && j) run(j, li); }); return; }
    if (e.kind !== 'own_step') return; if (e.id && !e.trying) { now = e.done ? null : { id: e.id, text: e.at === undefined ? '' : `Step ${e.at + 1}${e.n ? `, ${e.n}${e.of ? ` of ${e.of}` : ''}` : ''}` }; if (e.done) { draw(); return; } for (const li of document.querySelectorAll(`.own-job[data-id="${CSS.escape(e.id)}"]`)) { const s = li.querySelector('.own-now'); if (s) s.textContent = now.text; else draw(); } }
    if (!edit || !['editor', 'step'].includes(e.trying)) return; if (e.done) { if (e.ok) for (const [k, m] of marks) if (m.how === 'now') marks.set(k, { how: 'held' }); look1(); return; } if (e.trying === 'step') return;
    for (const [k, m] of marks) if (m.how === 'now') marks.set(k, { how: 'held' }); if (e.at !== undefined) marks.set(e.at, { how: e.how || 'now', why: e.why || '' }); look1();
  }
  return { draw, event, keep, open, came, look, record, jobs: () => jobs, asked };
})();
