'use strict';
/** The card at the top of the screen: one thing that is about to happen, Don't and Allow. What it says and what an answer does is decided in app/lib/card.js and app/main.js; here it is only shown. */
const api = window.swoopdive; const $ = (id) => document.getElementById(id); let card = null; let tick = 0; let ear = false; const wave = makeWave($('top-wave'));
/** How long is left stands in the words as well as in the ring, for whoever cannot see the ring. */
const words = () => { const s = Math.max(1, Math.ceil((card.still ? card.left : card.until - Date.now()) / 1000)); const t = card.ms ? card.title.replace('{s}', s) : card.title; if ($('top-title').textContent !== t) $('top-title').textContent = t; };
function show(c) {
  clearInterval(tick); card = c ? { ...c, until: Date.now() + (c.ms || 0) } : null; $('top').hidden = !c; if (!c) { $('top-title').textContent = $('top-told').textContent = ''; return; }
  words(); $('top').dataset.kind = c.kind || ''; $('top').classList.toggle('runs', !!c.ms); $('top').style.setProperty('--ms', `${c.ms || 0}ms`); if (c.ms) tick = setInterval(words, 100);
  $('top-more').textContent = c.more || ''; $('top-more').hidden = !c.more; for (const k of ['no', 'all', 'yes']) { $(`top-${k}`).textContent = c[k] || ''; $(`top-${k}`).hidden = !c[k]; } $('top-row').hidden = !(c.no || c.yes); hears({ on: false }); $('top').classList.remove('still');
  $('top-told').textContent = [$('top-title').textContent, c.more, ...['no', 'all', 'yes'].map((k) => c[k])].filter(Boolean).map((t) => (/[.?!…]$/.test(t) ? t : `${t}.`)).join(' '); // for a screen reader, once: the seconds that run down would be read again and again
  const r = $('top-runs').firstElementChild; r.style.animation = 'none'; r.getBoundingClientRect(); r.style.animation = ''; fit();
}
/** Somebody speaks, or their hand is on its way here: the time stands still, and the ring with it. */
function stands({ still, left }) { if (!card || !card.ms) return; card.still = !!still; card.left = left; card.until = Date.now() + left; $('top').classList.toggle('still', !!still); words(); }
/** The microphone listens for the answer. What it understood stands there for a moment, so that it is seen when it was no answer. */
function hears({ on, text = '' }) { ear = !!on; $('top-ear').hidden = !ear; if (!ear) wave.rest(); const all = card && card.all ? `, “${card.all}”` : ''; $('top-say').textContent = text ? `“${text}”` : `or say “Allow”${all} or “Don’t”`; }
const fit = () => { if (card) api.call('cardFit', { id: card.id, height: Math.ceil(($('top').offsetHeight + 20) * ($('top').currentCSSZoom || 1)) }); };
for (const k of ['no', 'all', 'yes']) $(`top-${k}`).addEventListener('click', () => { if (card) api.call('card', { id: card.id, answer: k }); });
new ResizeObserver(fit).observe($('top')); api.on((e) => { if (e.kind === 'card') show(e.card); else if (e.kind === 'look') { wear(e.look); fit(); } else if (e.kind === 'still') stands(e); else if (e.kind === 'ear') hears(e); else if (e.kind === 'level' && ear) wave.level(e.level); }); api.call('cardReady');
