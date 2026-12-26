'use strict';
/** The wave of the voice button and of the card: how loud it was just now stands in the middle and runs outwards. Without a sound it is a line that lies still; nothing moves by itself. `svg` has two paths; loud(x) hears how loud it is drawn, 0 to 1. */
function makeWave(svg, loud = () => {}) {
  const POINTS = 7; const HALF = 17; const HIGH = 11; const still = matchMedia('(prefers-reduced-motion: reduce)'); const want = new Array(POINTS).fill(0); const is = new Array(POINTS).fill(0); let phase = 0; let frame = 0; let heardAt = 0; let calmly = 0;
  const high = (x) => { const p = (Math.abs(x) / HALF) * (POINTS - 1); const i = Math.floor(p); const k = (1 - Math.cos((p - i) * Math.PI)) / 2; return is[i] + ((is[i + 1] || 0) - is[i]) * k; };
  const line = (turn, part) => { let d = ''; for (let x = -HALF; x <= HALF; x += 0.5) d += `${d ? 'L' : 'M'}${x} ${(Math.sin(x * turn + phase) * high(x) * HIGH * part * (1 - (x / HALF) ** 2)).toFixed(2)}`; return d; };
  const paint = () => { const [a, b] = svg.children; a.setAttribute('d', line(0.46, 1)); b.setAttribute('d', line(-0.62, 0.7)); loud(is[0]); };
  function step() { frame = 0; if (Date.now() - heardAt > 200) want.fill(0); let moves = false; for (let i = 0; i < POINTS; i++) { const by = (want[i] - is[i]) * 0.35; is[i] = Math.abs(by) < 0.002 ? want[i] : is[i] + by; if (is[i] || want[i]) moves = true; } phase += is[0] * 0.45; paint(); if (moves) frame = requestAnimationFrame(step); }
  function level(l) {
    const t = Date.now(); if (still.matches) { want[0] = want[0] * 0.8 + l * 0.2; if (t - calmly > 400) { calmly = t; is.fill(want[0] < 0.02 ? 0 : want[0]); paint(); } heardAt = t; return; } // calm: it only gets higher and lower, now and then
    heardAt = t; want.pop(); want.unshift(l); if (!frame && (l || is.some(Boolean))) frame = requestAnimationFrame(step);
  }
  /** Nobody is listened to any more. */
  function rest() { want.fill(0); if (still.matches) { is.fill(0); paint(); } else if (!frame && is.some(Boolean)) frame = requestAnimationFrame(step); }
  paint(); return { level, rest };
}
