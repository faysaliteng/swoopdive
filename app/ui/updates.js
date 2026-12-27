'use strict';
/** The page Updates, and the small repair beside the two permissions of a Mac on the page Access. Everything from the release page is put in as text, never as HTML. */
const updates = (() => {
  let U = null; let own = false; const show = (id, on) => { $(id).hidden = !on; }; const put = (id, text) => { if ($(id).textContent !== text) $(id).textContent = text; }; // a line that is read aloud when it changes is not written again without need
  const when = (t) => new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }); const day = (t) => new Date(t).toLocaleDateString(undefined, { dateStyle: 'long' });
  const LOADS = { looks: () => 'Looking…', loads: () => `Downloading: ${Math.round(U.part * 100)} %`, checks: () => 'Downloaded. Checking it…', goes: () => 'SwoopDive closes now. In a moment the new version opens.' };
  function draw() {
    const { store, newest: n, phase, hand, came, system } = U; const works = Object.keys(LOADS).includes(phase); show('up-all', !store); show('up-look', !store); show('up-store', store); dot('updates', !store && !!n);
    put('up-now', store || !n ? (!store && U.at && !U.error ? `You have the newest version, ${U.version}` : `You have version ${U.version}`) : phase === 'ready' ? `Version ${n.version} is here and checked` : `There is a new version: ${n.version}`); if (store) { show('up-install', false); show('up-more', false); return; } show('up-more', true);
    put('up-at', [n ? `You have version ${U.version}.` : '', U.at ? `Last checked: ${when(U.at)}.` : 'Not checked yet.'].filter(Boolean).join(' '));
    $('up-look').disabled = works; show('up-install', !!n && !hand && !U.source); $('up-install').disabled = works; show('up-source', U.source && !!n);
    show('up-load', works && (phase !== 'looks' || own)); if (works) put('up-load-text', LOADS[phase]()); show('up-bar', phase === 'loads'); $('up-bar').value = U.part; show('up-stop', phase === 'loads'); show('up-bad', !!U.error); put('up-bad', U.error || '');
    show('up-hand', !!hand); if (hand) { put('up-hand-text', hand.text); show('up-line-row', !!hand.line); put('up-line', hand.line || ''); }
    show('up-came', !!came); if (came) { $('up-came').className = came.good ? 'good' : 'bad'; put('up-came', came.good && system === 'darwin' ? `${came.text} If macOS asks for its permissions again, look under Permissions.` : came.text); }
    show('up-new', !!n); if (n) { put('up-title', `What is new in ${n.version}`); put('up-day', n.at ? `From ${day(n.at)}` : ''); const lines = n.notes.length ? n.notes : ['There is no description.']; if ([...$('up-notes').children].map((x) => x.textContent).join('\n') !== lines.join('\n')) $('up-notes').replaceChildren(...lines.map((t) => asWritten(t, 'p'))); $('up-page').href = n.page; }
    show('up-mac', system === 'darwin'); show('up-win', system === 'win32'); if (document.activeElement !== $('up-daily')) $('up-daily').checked = U.on;
  }
  const take = (u) => { if (u && u.version) { U = u; draw(); } }; const ask = async (p) => { const r = await api.call('updates', p); if (r && r.version) take(r); return r; }; const refresh = () => ask({});
  $('up-look').addEventListener('click', async () => { own = true; await ask({ action: 'look' }); own = false; draw(); }); $('up-stop').addEventListener('click', () => ask({ action: 'stop' }));
  $('up-install').addEventListener('click', async () => { own = true; const r = await ask({ action: 'install', version: U.newest.version }); own = false; await refresh(); if (r && r.ok === false && r.error && r.error !== U.error) note(r.error, true); });
  $('up-daily').addEventListener('change', () => act('set', { updates: $('up-daily').checked }, $('up-daily').checked ? 'It looks once a day.' : 'It looks only when you press “Check now”.')); $('up-copy').addEventListener('click', () => { const r = document.createRange(); r.selectNodeContents($('up-line')); const x = getSelection(); x.removeAllRanges(); x.addRange(r); document.execCommand('copy'); note('Copied. Paste it in a terminal.'); });
  return { event: (e) => take(e), refresh };
})();

/** "Shows on, but does not work?": first it says what it does, and only the second button does it. */
const mends = (() => {
  let open = ''; const redraw = () => { if (S) draw(); };
  const go = async (a, b) => { b.disabled = true; const r = await api.call('repair', { id: a.id }); open = ''; if (!r.ok) note(r.error, true); await refresh(); };
  return (a) => {
    if (!a.mend || (a.mend === 'done' && a.on)) return ''; if (a.mend === 'done') return el('small', { className: 'mend', textContent: `The old entry is gone. Turn SwoopDive on in the settings that are open now. If it still does not work, quit SwoopDive and open it again.` });
    if (open === a.id) return el('div', { className: 'mend' }, el('small', { textContent: `After an update macOS can show SwoopDive as on and still refuse it, because the entry belongs to the version before. This removes SwoopDive’s own entry under ${a.name} and opens the settings; there you turn it on again.` }), does(button('Remove the old entry', (e) => go(a, e.target), 'main'), button('Cancel', () => { open = ''; redraw(); })));
    const ask = () => { open = a.id; redraw(); }; if (a.mend === 'small') return el('div', { className: 'mend' }, link('Shows on, but does not work?', ask));
    // It was on with the version before: "Turn on" alone cannot help then, so what helps is explained at once and is the one button.
    if (!a.on && a.before) return el('div', { className: 'mend' }, el('small', { className: 'warn', textContent: `This was on with version ${a.before}, and macOS refuses the new version as long as that entry is there. The button removes SwoopDive’s own old entry and opens the settings; there you turn SwoopDive on again.` }), does(button('Remove the old entry', (e) => go(a, e.target), 'main')));
    return el('div', { className: 'mend' }, el('small', { className: 'warn', textContent: a.on ? a.id === 'screen' ? 'macOS says that this is on, but it gave SwoopDive no picture.' : 'macOS says that this is on, but it refused the mouse and the keyboard.' : 'If macOS shows this as on, the entry may be out of date.' }), does(button('Shows on, but does not work?', ask)));
  };
})();
