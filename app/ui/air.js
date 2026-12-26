'use strict';
/**
 * The voice button: a round button with a wave as loud as what the microphone hears, small buttons above it while the mouse rests there, and beside it, without a box, one thing at a time: what the
 * user says while they speak, what it does now, what came of it. Three lines at most, and it goes by itself. The mouse goes through the words to what lies beneath; app/main.js sees to that.
 */
const air = (() => {
  const LINES = 3; const el = (id) => document.getElementById(id); const root = el('box'); const out = el('air-text'); const still = matchMedia('(prefers-reduced-motion: reduce)');
  let last = null; let goes = 0; let told = false; let cut = false; const here = () => root.classList.contains('voice');
  /** The words are there or not: only then SwoopDive makes room for a click beneath them. */
  const seen = (on) => { out.classList.toggle('on', on); if (on !== told) { told = on; api.call('near', { text: on }); } };
  const fits = () => out.offsetHeight <= LINES * parseFloat(getComputedStyle(out).lineHeight) + 2; const words = (t) => [...new Intl.Segmenter(undefined, { granularity: 'word' }).segment(t)].map((x) => x.segment);
  /** What is too long ends with three dots; while somebody speaks the newest words count, so there it loses its beginning. */
  function lay({ text, tail }) {
    put(out, text); if (fits()) return false; const w = words(tail ? text.slice(-500) : text.slice(0, 500)); const first = (n) => { out.textContent = tail ? `…${w.slice(w.length - n).join('').trimStart()}` : `${w.slice(0, n).join('').replace(/[\s,;:.،।–-]+$/u, '')}…`; };
    let low = 0; let high = w.length; while (low < high) { const n = Math.ceil((low + high) / 2); first(n); if (fits()) low = n; else high = n - 1; } first(low); return true;
  }
  const reading = (t) => Math.max(4000, Math.min(14000, 2500 + 60 * t.length));
  function draw() { if (!here()) return; const l = last && (!last.until || last.until > Date.now()) ? last : null; if (!l) { seen(false); return; } cut = lay(l) && !l.tail && !working; el('mini-write').textContent = cut ? 'Read all' : 'Write'; seen(true); }
  /** `ms`: how long it stays, 0: until something else comes. */
  function say(text, { ms = reading(String(text || '')), tail = false } = {}) { clearTimeout(goes); last = text ? { text: String(text), tail, until: ms ? Date.now() + ms : 0 } : null; draw(); if (ms && text) goes = setTimeout(() => { last = null; seen(false); }, ms); }

  const { level, rest } = makeWave(el('wave'), (x) => root.style.setProperty('--loud', x.toFixed(2)));

  /** One click starts and ends listening. While it works the small buttons are there at once, Stop first. Without voice it leads to where that is turned on. */
  function press() {
    if (working || checking) api.call('near', { open: true }); if (voiceOn) { api.call('listen', { from: 'bar' }); return; }
    say('Voice is not set up yet. You can turn it on in the window that opens now.', { ms: 9000 }); api.call('window', { page: 'look-voice' });
  }
  el('orb').addEventListener('click', (e) => { if (!e.detail) press(); }); // from a screen reader; the mouse is looked after where the whole thing is dragged (box.js)
  el('mini-stop').addEventListener('click', () => { if (working) api.call('stop'); else if (talking) api.call('unlisten'); else api.call('facts', { on: false }); });
  el('mini-write').addEventListener('click', () => (cut ? api.call('near', { read: true }) : write(true))); // the whole answer, or the field to write in
  el('mini-set').addEventListener('click', () => api.call('settings')); el('mini-go').addEventListener('click', () => api.call('rest', { on: false })); // it was paused with the shortcut or by a word
  let asked = 0; document.addEventListener('mousemove', () => { const t = Date.now(); if (!here() || t - asked < 30) return; asked = t; api.call('near'); });
  /** Where the button stands in its window: the text and the small buttons are on the sides that have room. */
  function shape(e) { root.classList.toggle('voice', e.shape === 'voice'); if (e.shape !== 'voice') { root.classList.remove('opened'); return; } told = null; root.dataset.text = e.left ? 'left' : 'right'; root.dataset.small = e.up ? 'above' : 'below'; buttons(); draw(); }
  const buttons = () => { el('mini-stop').hidden = !(working || talking || checking); el('mini-go').hidden = !(working && rests); el('mini-set').hidden = working && rests; el('orb').setAttribute('aria-pressed', String(talking)); el('orb').setAttribute('aria-label', talking ? 'Done talking' : 'Talk to SwoopDive'); };
  return { say, level, rest, press, shape, buttons, over: (on) => { buttons(); root.classList.toggle('opened', on); }, clear: () => say(''), text: () => (last ? last.text : '') };
})();
