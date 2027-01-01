'use strict';
/**
 * A button that opens a list with a search field: one AI service can have hundreds of models.
 * picker({ label, hint, load, pick }) → { node, set(value, text), value(), open() }
 *   load()   → { groups: [{ name, items: [{ id, name, about, on, act? }], error }] }, asked each time the list opens
 *   mark(id, all)  the small mark before an entry, or null
 *   pick(x)  what happens with the chosen entry; a name that is not in the list can be used too when `free` is on
 */
let pickers = 0;
function picker({ label, hint = 'Choose a model', free = true, load, pick, mark: sign = null }) {
  const make = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; }; const id = `picker-${++pickers}`;
  const text = make('span', { className: 'grow' }); const name = make('span', { className: 'picker-label', id: `${id}-label`, textContent: label }); const btn = make('button', { type: 'button', className: 'picker-button', id: `${id}-button` }, text);
  const find = make('input', { type: 'text', autocomplete: 'off', spellcheck: false, placeholder: free ? 'Search, or type a model’s name' : 'Search' }); const list = make('div', { className: 'picker-list', id: `${id}-list` }); const menu = make('div', { className: 'picker-menu', hidden: true }, find, list); const node = make('div', { className: 'picker' }, name, btn, menu);
  for (const [n, a] of [[btn, { 'aria-haspopup': 'listbox', 'aria-expanded': 'false', 'aria-labelledby': `${id}-label ${id}-button` }], [find, { role: 'combobox', 'aria-expanded': 'true', 'aria-controls': `${id}-list`, 'aria-autocomplete': 'list', 'aria-label': `${label}: search` }], [list, { role: 'listbox', 'aria-label': label }]]) for (const [k, v] of Object.entries(a)) n.setAttribute(k, v);
  let value = ''; let groups = null; let rows = []; let at = -1; let turn = 0; let had = false; // had: the keyboard stood on it when it went grey
  const set = (v, t = modelName.shown(v)) => { value = v || ''; text.textContent = t || hint; text.classList.toggle('soft', !v); };
  const mark = (i) => { rows.forEach((r, k) => r.node.setAttribute('aria-selected', String(k === i))); at = i; const r = rows[i]; if (r) { r.node.scrollIntoView({ block: 'nearest' }); find.setAttribute('aria-activedescendant', r.node.id); } else find.removeAttribute('aria-activedescendant'); };
  /** The id, with its options in words; where two would be called the same then, as it is. */
  const nameOf = (x, all) => { const n = modelName.shown(x.id); return n !== x.id && all.some((y) => y !== x && modelName.shown(y.id) === n) ? x.id : n; };
  const close = (back = true) => { if (menu.hidden) return; menu.hidden = true; turn++; btn.setAttribute('aria-expanded', 'false'); if (back) btn.focus(); };
  const take = (x) => { close(); pick(x); };
  function draw(wait = '') {
    const q = find.value.trim(); const words = q.toLowerCase().split(/\s+/).filter(Boolean); rows = []; const out = [];
    if (wait) out.push(make('p', { className: 'soft', textContent: wait }));
    for (const g of groups || []) {
      const hits = g.items.filter((x) => { const t = `${x.id} ${x.name || ''} ${g.name || ''}`.toLowerCase(); return words.every((w) => t.includes(w)); }); if (!hits.length && !(g.error && !q)) continue;
      if (g.name) out.push(make('p', { className: 'picker-group', textContent: g.name })); if (g.error) out.push(make('p', { className: 'bad', textContent: g.error }));
      for (const x of hits) { const other = x.name && x.name.toLowerCase() !== x.id.toLowerCase() && !/\[.*\]$/.test(x.name) ? x.name : ''; const n = make('div', { className: 'picker-row', id: `${id}-${rows.length}` }, ...[sign && sign(x.id, g.items)].filter(Boolean), make('div', { className: 'grow' }, x.title || nameOf(x, g.items), ...(other || x.about ? [make('small', { textContent: [other, x.about].filter(Boolean).join(' · ') })] : []))); if (x.on) n.append(make('span', { className: 'good', textContent: 'In use' })); n.setAttribute('role', 'option'); const i = rows.length; n.addEventListener('mousemove', () => { if (at !== i) mark(i); }); n.addEventListener('mousedown', (e) => e.preventDefault()); n.addEventListener('click', () => take(x)); rows.push({ x, node: n }); out.push(n); }
    }
    if (free && q && groups && groups.length === 1 && !groups[0].items.some((x) => x.id === q)) { const n = make('div', { className: 'picker-row', id: `${id}-${rows.length}` }, make('div', { className: 'grow' }, `Use “${q}”`)); n.setAttribute('role', 'option'); n.addEventListener('click', () => take({ id: q })); rows.push({ x: { id: q }, node: n }); out.push(n); }
    if (!wait && !rows.length && !out.length) out.push(make('p', { className: 'soft', textContent: q ? 'No model has this name.' : 'It has no models that can work a computer.' }));
    list.replaceChildren(...out); mark(q ? (rows.length ? 0 : -1) : rows.findIndex((r) => r.x.on || (value && r.x.id === value)));
  }
  async function open() {
    if (!menu.hidden) { close(); return; }
    menu.hidden = false; btn.setAttribute('aria-expanded', 'true'); find.value = ''; const mine = ++turn; draw(groups ? '' : 'Asking for the models…'); find.focus(); menu.scrollIntoView({ block: 'nearest' });
    let got; try { got = await load(); } catch (e) { got = { groups: [{ items: [], error: String((e && e.message) || e) }] }; }
    if (turn !== mine) return; groups = got.groups; draw(); menu.scrollIntoView({ block: 'nearest' });
  }
  btn.addEventListener('click', open); find.addEventListener('input', () => draw(groups ? '' : 'Asking for the models…'));
  find.addEventListener('keydown', (e) => {
    if (e.isComposing) return; const n = rows.length;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (n) mark(at < 0 ? (e.key === 'ArrowDown' ? 0 : n - 1) : (at + (e.key === 'ArrowDown' ? 1 : -1) + n) % n); } else if (e.key === 'Enter') { e.preventDefault(); if (rows[at]) take(rows[at].x); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
  });
  node.addEventListener('focusout', (e) => { if (!node.contains(e.relatedTarget)) close(false); });
  btn.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown') { e.preventDefault(); if (menu.hidden) open(); } });
  set('');
  return { node, set, value: () => value, open: () => { if (menu.hidden) open(); }, forget: () => { groups = null; }, busy: (t) => { if (t) had = document.activeElement === btn; btn.disabled = !!t; if (t) text.textContent = t; else { set(value); if (had && document.activeElement === document.body) btn.focus({ preventScroll: true }); } }, isOpen: () => !menu.hidden };
}
