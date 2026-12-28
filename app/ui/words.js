'use strict';
/** The page Commands: the user's own words and what stands behind them, and everything that can be said without an AI. */
const words = (() => {
  let was = ''; let seen = ''; const call = (action, more = {}) => api.call('words', { action, ...more }); const auto = (n) => { n.dir = 'auto'; return n; };
  function form(x = null) { was = x ? x.say : ''; $('words-say').value = x ? x.say : ''; $('words-does').value = x ? x.does : ''; $('words-save').textContent = x ? 'Save' : 'Add'; $('words-stop').hidden = !x; if (x) { $('words-form').scrollIntoView({ block: 'nearest' }); $('words-does').focus(); } }
  function row(x) {
    const gone = button('Delete', () => {}); gone.addEventListener('click', twice(gone, 'Delete it for good?', async () => { const r = await call('drop', { say: x.say }); if (!r.ok) note(r.error, true); if (was === x.say) form(); await draw(); }));
    return el('li', {}, el('div', {}, auto(el('strong', { textContent: `“${x.say}”` })), auto(el('small', { textContent: x.does }))), el('div', { className: 'row' }, button('Try it', async () => { const r = await api.call('tell', { text: x.say }); if (r && r.ok === false && r.error) note(r.error, true); }), button('Change', () => form(x)), gone));
  }
  async function draw() {
    const r = await call('list'); if (!r || !r.list) return; const sign = JSON.stringify(r.list); if (sign !== seen) { seen = sign; $('words-list').replaceChildren(...r.list.map(row)); $('words-none').hidden = !!r.list.length; }
    if (!$('words-can').firstChild) $('words-can').replaceChildren(...r.can.map(([name, l]) => el('section', { className: 'can' }, el('h3', { textContent: name }), el('dl', {}, ...l.map(([say, does]) => el('div', {}, el('dt', { textContent: say.includes('“') ? say : `“${say}”` }), el('dd', { textContent: does })))))));
  }
  $('words-form').addEventListener('submit', async (e) => { e.preventDefault(); const r = await call('put', { say: $('words-say').value, does: $('words-does').value, was }); if (!r.ok) { note(r.error, true); if (r.field) $(`words-${r.field}`).focus(); return; } note(`Saved. Say “${r.say}”.`); form(); await draw(); });
  $('words-stop').addEventListener('click', () => form());
  return { draw };
})();
