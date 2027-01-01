'use strict';
/**
 * The AI in the floating bar: a small button with the name of the one that does the jobs, and the list behind it. The list has everything that is set up, the one in use first and open, with the models
 * under each; what cannot work now stands there grey, with the reason. It has no setting of its own: app/lib/ai-switch.js presses the same as the page AI, and an event says it to both sides.
 * Everything of it is made here, so that the page of the bar only has to load this file.
 */
const aiMenu = (() => {
  const by = (id) => document.getElementById(id); const root = by('box'); const make = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; }; const attr = (n, all) => { for (const [k, v] of Object.entries(all)) n.setAttribute(k, v); return n; };
  const SEARCH = 8; // from so many entries on there is a field to search in
  const chip = attr(make('button', { type: 'button', id: 'ai', hidden: true }, make('span', { id: 'ai-mark' }), make('span', { id: 'ai-name', dir: 'ltr' }, make('span'), make('span'))), { 'aria-haspopup': 'tree', 'aria-expanded': 'false' }); by('sends').after(chip); const mini = make('button', { type: 'button', id: 'mini-ai', hidden: true, dir: 'auto' }); by('mini-write').after(mini);
  const find = attr(make('input', { type: 'text', id: 'ai-find', autocomplete: 'off', spellcheck: false, placeholder: 'Search', hidden: true }), { role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'ai-list', 'aria-autocomplete': 'list', 'aria-label': 'Search the AIs and their models' }); const list = attr(make('div', { id: 'ai-list', tabIndex: -1 }), { role: 'tree', 'aria-label': 'AI for your jobs' }); const says = make('p', { id: 'ai-says', hidden: true }); const menu = make('div', { id: 'ais', hidden: true }, find, says, list); by('f').after(menu);
  let data = null; let rows = []; let at = -1; let turn = 0; let trying = ''; let above = false; let touched = false; let had = null; let voice = false; let away = 0; let opening = false; let nth = 0; const wide = new Set(); const got = new Map(); const isOpen = () => !menu.hidden; const quiet = attr(make('span', { id: 'ai-quiet' }), { role: 'status' }); menu.after(quiet); // for who listens to the screen

  /** A long name loses its middle, not its end: that is where the models of a family differ. The whole of it is in the tip. */
  function cut(name) { const [a, b] = by('ai-name').children; const n = name.length > 14 ? 7 : 0; const from = name.length - n; const at = name[from - 1] === ' ' || name[from] === ' ' ? from - 1 : from; a.textContent = n ? name.slice(0, at) : name; b.textContent = n ? name.slice(at) : ''; }
  /** What the button says: who does the jobs; while a job runs with another one, which one is next. */
  function label() {
    const d = data || {}; const next = d.job && !d.job.same && d.now; const name = d.now ? d.now.short : 'Add an AI'; cut(next ? `Next: ${name}` : name); mini.textContent = name; by('ai-mark').replaceChildren(...(d.now ? [brands.forModel(d.now.model, d.now.name)] : [])); chip.hidden = mini.hidden = !data; chip.classList.toggle('next', !!next); chip.classList.toggle('checks', !!(trying || d.checks)); // it goes on beside everything else: the button says who does the jobs, and can be pressed
    const long = trying ? `Tries ${trying}` : !d.now ? 'No AI is set up yet. Add one' : next ? `This job is done by ${d.job.full}. From the next job on it is ${d.now.full}. Choose another AI` : `${d.now.full} does your jobs${d.checks ? ', and is asked just now whether it answers' : ''}. Choose another AI`; for (const b of [chip, mini]) { b.title = long; b.setAttribute('aria-label', long); }
  }
  async function look() { const d = await api.call('ai', { action: 'list' }); data = d && d.ok && Array.isArray(d.all) ? d : null; label(); if (isOpen()) { if (data) draw(); else close(); } }

  /* The list. */
  const mark = (i, seen = true) => { rows.forEach((r, k) => r.node.setAttribute('aria-selected', String(k === i))); at = i; const r = rows[i]; for (const n of [find, list]) if (r) n.setAttribute('aria-activedescendant', r.node.id); else n.removeAttribute('aria-activedescendant'); if (r && seen) r.node.scrollIntoView({ block: 'nearest' }); };
  function row(x, { level = 1, name, about = '', on = false, off = '', open = null, act, mark: sign = null }) {
    const i = rows.length; const n = attr(make('div', { className: `ai-row${level > 1 ? ' under' : ''}${off ? ' off' : ''}`, id: `ai-row-${i}` }, ...(sign ? [sign] : []), make('div', { className: 'grow' }, make('span', { dir: 'auto', textContent: name }), ...(off || about ? [make('small', { textContent: off || about })] : []))), { role: 'treeitem', 'aria-level': String(level), 'aria-selected': 'false', ...(off ? { 'aria-disabled': 'true' } : {}), ...(on ? { 'aria-current': 'true' } : {}) });
    if (on) n.append(attr(make('span', { className: 'ai-on', textContent: '✓' }), { 'aria-hidden': 'true' })); if (open !== null) { n.setAttribute('aria-expanded', String(open)); const more = attr(make('span', { className: 'ai-more', title: open ? 'Its models: close' : 'Its models' }), { 'aria-hidden': 'true' }); more.addEventListener('click', (e) => { e.stopPropagation(); toggle(x); }); n.append(more); }
    n.addEventListener('mousemove', (e) => { if (at === i || (!e.movementX && !e.movementY)) return; touched = true; mark(i, false); }); n.addEventListener('mousedown', (e) => e.preventDefault()); n.addEventListener('click', () => act()); rows.push({ x, node: n, act, open, level, model: level > 1 }); return n;
  }
  /** How hard it thinks before each step: one row under the list, the recommended level first. It holds for every AI. */
  const LEVELS = [['auto', 'Recommended', 'Little, for a job without pauses; more by itself where something does not work'], ['low', 'Low', 'The quickest'], ['medium', 'Medium', 'Thinks longer before every step'], ['high', 'High', 'For hard jobs: many AIs then wait 10 to 30 seconds before every step']];
  const think = attr(make('div', { id: 'ai-think' }), { role: 'group', 'aria-label': 'Thinking' }); menu.append(think);
  function levels() {
    const is = data.thinks || 'auto'; if (think.dataset.is === is && think.childElementCount) return; think.dataset.is = is; think.replaceChildren(make('span', { textContent: 'Thinking' }), ...LEVELS.map(([id, name, tip]) => { const b = attr(make('button', { type: 'button', textContent: name, title: tip }), { 'aria-pressed': String(id === is) }); b.addEventListener('mousedown', (e) => e.preventDefault()); b.addEventListener('click', async () => { const r = await api.call('ai', { action: 'think', id }); if (r && r.ok && Array.isArray(r.all)) { data = r; levels(); quiet.textContent = `Thinking: ${name}`; } else told((r && r.error) || 'That did not work.', true, 8000); }); return b; }));
  }
  const words = () => find.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const count = () => data.all.length + data.all.reduce((n, x) => n + (wide.has(x.id) && got.has(x.id) ? (got.get(x.id).models || []).length : 0), 0);
  function draw(keep = true) {
    const q = words(); const was = keep && rows[at] ? rows[at].key : ''; rows = []; const out = []; if (!q.length) find.hidden = !(count() >= SEARCH || document.activeElement === find);
    for (const x of data.all) {
      const l = got.get(x.id); const models = (l && l.models) || []; const own = `${x.name} ${x.about}`.toLowerCase(); const mine = q.length ? models.filter((m) => q.every((w) => `${own} ${m.id} ${m.name}`.toLowerCase().includes(w))) : models; const hit = !q.length || q.every((w) => `${own} ${x.model} ${x.short}`.toLowerCase().includes(w)); if (!hit && !mine.length) continue;
      const open = q.length ? mine.length > 0 : wide.has(x.id); const sub = x.short && x.short !== x.name ? `${x.short} · ${x.about}` : x.about; out.push(row(x, { name: x.name, mark: brands.forName(x.name), about: sub, on: x.on, off: x.off, open: x.more && !x.off ? open : null, act: () => (x.off ? add(x.id) : choose(x)) })); rows[rows.length - 1].key = x.id;
      if (!open || x.off) continue; if (!l) { out.push(make('p', { className: 'soft', textContent: 'Asking for its models…' })); continue; } if (l.error) { out.push(make('p', { className: 'bad', textContent: l.error })); continue; } if (!models.length) out.push(make('p', { className: 'soft', textContent: 'It names no models that can work a computer.' }));
      const signs = brands.mixed(x.name, models.map((m) => m.id)); for (const m of mine.slice(0, 200)) { out.push(row(x, { level: 2, name: m.name || m.id, mark: signs ? brands.forModel(m.id) : null, about: [m.name && m.name.toLowerCase() !== m.id.toLowerCase() && x.id !== 'claude' && (!/\]$/.test(m.id) || models.some((y) => y !== m && y.name === m.name)) ? m.id : '', m.about].filter(Boolean).join(' · '), on: m.on, act: () => choose(x, m) })); rows[rows.length - 1].key = `${x.id} ${m.id}`; } if (mine.length > 200) out.push(make('p', { className: 'soft', textContent: `And ${mine.length - 200} more: search for the one you mean.` }));
    }
    if (q.length && !rows.length) out.push(make('p', { className: 'soft', textContent: 'Nothing that is set up here has this name.' })); out.push(row(null, { name: 'Add another AI…', act: () => add() })); rows[rows.length - 1].key = '+'; out[out.length - 1].classList.add('ai-add'); list.replaceChildren(...out); levels();
    const again = rows.findIndex((r) => r.key === was); const used = rows.findIndex((r) => r.node.getAttribute('aria-current') && (r.model || !rows.some((y) => y.model && y.node.getAttribute('aria-current')))); mark(q.length ? 0 : again >= 0 ? again : Math.max(0, used)); size();
  }
  /** The models of one of them come when it is opened; while somebody searches, all of them. */
  async function load(x) { if (!x.more || x.off || got.has(x.id)) return; const mine = turn; const r = await api.call('ai', { action: 'models', id: x.id }); if (mine !== turn) return; got.set(x.id, r && r.ok ? { models: r.models } : { error: (r && r.error) || 'It did not say which models it has.' }); if (isOpen()) draw(touched); }
  function toggle(x, on = !wide.has(x.id)) { if (!x || !x.more || x.off) return; touched = true; if (on) wide.add(x.id); else wide.delete(x.id); draw(); if (on) load(x); }

  /** The list takes the room that there is, above the bar or below it, and never more; the bar itself stays where it is. */
  let room = 640; function size() { if (!isOpen()) return; const zoom = zoomOf(root); const rest = root.offsetHeight - list.offsetHeight; list.style.maxHeight = `${Math.round(Math.max(96, Math.min(330, room / zoom - rest - 24)))}px`; const r = rows[at]; if (r) r.node.scrollIntoView({ block: 'nearest' }); }
  async function open({ keys = true, look: seek = '', from = null } = {}) {
    if (isOpen()) { if (seek && !find.hidden) { find.value = seek; draw(false); } return; } if (opening) return; opening = true; try { await show({ keys, seek, from }); } finally { opening = false; }
  }
  async function show({ keys, seek, from }) {
    await look(); if (!data) return; if (!data.all.length) { add(); return; } had = from || document.activeElement; voice = root.classList.contains('voice') || voice;
    const r = await api.call('near', { list: true }); if (r && r.room) room = r.room; above = !!(r && r.up); document.body.classList.toggle('up', above); (above ? by('f') : null) ? by('f').before(menu) : by('f').after(menu); turn++; got.clear(); wide.clear(); find.value = ''; at = -1; rows = []; touched = false; const x = data.all.find((y) => y.on); if (x && x.more && !x.off) { wide.add(x.id); await Promise.race([load(x), new Promise((f) => { setTimeout(f, 60); })]); } // most know their models at once: then the list opens once and does not grow a moment later
    menu.hidden = false; root.classList.add('choosing'); chip.setAttribute('aria-expanded', 'true'); draw(false); says.hidden = !data.job; says.textContent = data.job ? 'What you choose counts from the next job on.' : ''; size(); if (typeof fit === 'function') fit(); if (seek) { await Promise.all(data.all.map(load)); if (!isOpen()) return; if (count() >= SEARCH || data.all.some((y) => got.has(y.id) && (got.get(y.id).models || []).length >= SEARCH)) { find.hidden = false; find.value = seek; draw(false); } }
    if (keys && !working) await api.call('write', { on: true }); if (isOpen() && (keys || writing)) focus(); clearInterval(away); away = setInterval(gone, 1000); idle = 0;
  }
  const focus = () => (find.hidden ? list : find).focus({ preventScroll: true });
  /** Without the keyboard, while a job runs, nothing says that the user went on to something else: so it closes when the mouse has been away for a while. */
  let idle = 0; const gone = () => { idle = menu.matches(':hover') || menu.contains(document.activeElement) ? 0 : idle + 1; if (idle > 20) close(false); };
  function close(back = true) {
    if (!isOpen()) return; menu.hidden = true; root.classList.remove('choosing'); chip.setAttribute('aria-expanded', 'false'); turn++; clearInterval(away); if (typeof fit === 'function') fit(); const soon = voice; voice = false; (soon ? write(false) : Promise.resolve()).then(() => api.call('near', { list: false, soon })).then(() => { if (!isOpen()) document.body.classList.remove('up'); }); if (soon) return; if (back && writing) (had && had.isConnected && had !== document.body && isShown(had) ? had : by('t')).focus();
  }
  /** What is not there yet is set up in the window, on the page AI; what cannot work now is shown there, with the way to put it right. */
  function add(at = '') { close(false); api.call('window', { page: 'ai', at }); }
  async function choose(x, m = null) {
    const name = m ? m.name || m.id : x.name; if (m ? m.on : x.on) { close(); return; } const mine = ++nth; close(); told(''); if (typeof putAway === 'function') putAway(); const r = await api.call('ai', { action: 'use', id: x.id, ...(m ? { model: m.id } : {}) }); if (mine !== nth) return; if (r && r.ok && Array.isArray(r.all)) { data = r; label(); } else await look();
    if (r && r.ok && r.plain) quiet.textContent = r.why || `${name} is in use.`; else told(r && r.ok ? r.why || `${name} is in use.` : (r && r.error) || 'That did not work.', !(r && r.ok), r && r.ok ? 8000 : 15000); // the button says it already: a line of its own would only move everything twice
  }

  chip.addEventListener('click', (e) => (isOpen() ? close() : open({ from: e.detail ? by('t') : chip }))); // who came with the mouse writes on afterwards, who came with the keyboard is back where they were
  mini.addEventListener('click', () => { voice = true; open({ from: by('t') }); });
  find.addEventListener('input', () => { draw(false); if (words().length) for (const x of data.all) load(x); }); find.addEventListener('focus', () => { if (!writing) api.call('write', { on: true }).then(() => { if (isOpen()) find.focus({ preventScroll: true }); }); });
  menu.addEventListener('pointerdown', (e) => e.stopPropagation()); // here the bar is not taken hold of
  menu.addEventListener('keydown', (e) => {
    if (e.isComposing || (e.key === ',' && (e.metaKey || e.ctrlKey))) return; const r = rows[at]; const n = rows.length; const go = (i) => { e.preventDefault(); mark((i + n) % n); }; const typing = e.target === find && find.value; e.stopPropagation(); touched = true;
    if (e.key === 'Escape') { e.preventDefault(); if (find.value) { find.value = ''; draw(false); } else close(); } else if (e.key === 'ArrowDown') go(at + 1); else if (e.key === 'ArrowUp') go(at < 0 ? n - 1 : at - 1); else if (e.key === 'Home' && !typing) go(0); else if (e.key === 'End' && !typing) go(n - 1); else if (e.key === 'Enter' || (e.key === ' ' && e.target !== find)) { e.preventDefault(); if (r && !e.repeat) r.act(); }
    else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !typing && r && r.x) { e.preventDefault(); const opens = (e.key === 'ArrowRight') !== (getComputedStyle(list).direction === 'rtl'); if (opens) { if (r.open === false) toggle(r.x, true); else if (r.open) mark(at + 1); } else if (r.model) mark(rows.findIndex((y) => y.x === r.x)); else if (r.open) toggle(r.x, false); } else if (hot(e)) { e.preventDefault(); close(); } else if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey && e.target !== find && !find.hidden) find.focus();
  });
  menu.addEventListener('focusout', (e) => { if (e.relatedTarget && !menu.contains(e.relatedTarget) && e.relatedTarget !== chip) close(false); });
  /** ⌘ K, or Ctrl K: only in the bar itself, so it takes a shortcut from nobody. */
  const hot = (e) => e.key.toLowerCase() === 'k' && !e.shiftKey && !e.altKey && (/Mac/.test(navigator.platform) ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey); document.addEventListener('keydown', (e) => { if (!hot(e) || chip.hidden || !isShown(chip)) return; e.preventDefault(); if (isOpen()) close(); else open(); });

  const ENDS = new Set(['confirm', 'confirm_pill', 'your_turn', 'system_asks', 'schedule']); const LOOKS = new Set(['started', 'switched', 'ended', 'idle', 'bar']);
  api.on((e) => {
    if (e.kind === 'ai') { if ('trying' in e) { trying = e.trying; label(); return; } if (e.open) { open({ keys: e.keys !== false, look: e.find || '' }); return; } trying = ''; if (e.tried && typeof past === 'function') past(); if (e.failed) told(e.failed, true, 15000); look(); return; } // what the last job said is over, and no word about the AI that was just tried
    if (isOpen() && ((e.kind === 'watch' && e.on && ['asks', 'loud'].includes(e.phase)) || (e.kind === 'shape' && ['voice', 'ask'].includes(e.shape)) || ENDS.has(e.kind) || (e.kind === 'ended' && (e.waits || e.question)) || (e.kind === 'bar' && e.wrote))) close(false); if (LOOKS.has(e.kind)) look(); // something that has to be answered goes first
  });
  look(); return { open, close, isOpen, look };
})();
