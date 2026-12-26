'use strict';
/** The card "Floating bar" in the settings: size, opacity, width, what the box shows, the colours and the design. While a slider moves, the small screen in the card and the real bar follow at once; it is kept when the slider is let go. */
const look = (() => {
  const STANDARD = { floats: 'bar', beside: 'box', boxSide: 'right', voiceAt: '', barSize: 100, barSeen: 100, boxWide: 'normal', boxShows: 'all', asksAt: 'top', theme: 'ocean', design: 'glass', shrinkAfter: 60, smallAt: '' };
  const SLIDERS = ['barSize', 'barSeen']; const LISTS = ['floats', 'beside', 'boxSide', 'boxWide', 'boxShows', 'asksAt', 'design']; let now = STANDARD; let moves = '';
  const themes = () => [...document.querySelectorAll('#themes input')]; const say = (k, v) => { const e = $(k); $(`${k}-is`).textContent = `${v} %`; e.setAttribute('aria-valuetext', `${v} %`); e.style.setProperty('--at', `${((v - e.min) / (e.max - e.min)) * 100}%`); };
  function draw({ settings: s }) {
    now = { ...now, ...s }; wear(moves ? { ...now, [moves]: Number($(moves).value) } : now);
    for (const k of SLIDERS) if (k !== moves) { $(k).value = now[k]; say(k, now[k]); } for (const k of LISTS) $(k).value = now[k]; for (const t of themes()) t.checked = t.value === now.theme; $('shrinkAfter').value = now.shrinkAfter; $('shrinkAfter').disabled = now.floats === 'none'; for (const k of ['boxWide', 'boxShows', 'boxSide']) $(k).disabled = now.beside !== 'box';
  }
  for (const k of SLIDERS) {
    $(k).addEventListener('input', () => { const v = Number($(k).value); moves = k; say(k, v); wear({ ...now, [k]: v }); api.call('tryLook', { [k]: v }); });
    $(k).addEventListener('change', async () => { const v = Number($(k).value); moves = ''; now = { ...now, [k]: v }; await act('set', { [k]: v }); }); $(k).addEventListener('blur', () => { moves = ''; });
  }
  for (const k of LISTS) $(k).addEventListener('change', () => act('set', { [k]: $(k).value })); for (const t of themes()) t.addEventListener('change', () => { if (t.checked) act('set', { theme: t.value }); });
  $('shrinkAfter').addEventListener('change', () => act('set', { shrinkAfter: Number($('shrinkAfter').value) }));
  $('look-back').addEventListener('click', () => { moves = ''; act('set', STANDARD, 'The bar is as on the first day.'); });
  return { draw, STANDARD };
})();
