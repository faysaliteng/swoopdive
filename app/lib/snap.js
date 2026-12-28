'use strict';
/**
 * A snap of the fingers or a clap of the hands, heard through the microphone without an AI: one short, sharp sound out of the quiet, bright, and gone at once. Speech goes on, a door and a table are dull,
 * keys and the mouse are soft and come in rows; what falls together with a key or a click of this computer is left out by whoever asks (`voice.js`). It runs only while a job waits for it, and nothing of the sound is kept.
 */
const RATE = 16000; const HOP = 64; // 4 ms
const FFT = 512;
const LEAST = 0.02; const OVER = 9; // so loud at least, and so many times louder than the room
const QUIET = 0.35; const GONE = 0.11; const AFTER = 0.17; // seconds of quiet before it; how soon it has to be gone; when that is sure
const { createSpectrum } = require('./sounds');

/** @param {object} o { emit({ kind: 'snap', at: seconds, loud }) , why(text) for a check } */
function createSnaps({ emit, why = () => {} }) {
  const spectrum = createSpectrum(FFT); const ring = new Float32Array(FFT + HOP); let rest = new Float32Array(0); let n = 0; let last = 0; let floor = 0.002; let open = null; const past = []; let before = -9; // when something loud was heard last
  function hop(x) {
    ring.copyWithin(0, HOP); ring.set(x, ring.length - HOP); n += HOP; const now = n / RATE; let sum = 0; let top = 0; for (const v of x) { const d = v - last; last = v; sum += d * d; top = Math.max(top, Math.abs(v)); } const e = Math.sqrt(sum / HOP); // the slope and not the sound itself: what is dull counts for little
    past.push(e); if (past.length > 60) past.shift();
    if (open) {
      const o = open; const t = now - o.at; if (e > o.most && t < 0.02) { o.most = e; o.peak = now; } o.top = Math.max(o.top, top); if (!o.tone && t >= 0.016) o.tone = bright(); const s = now - o.peak; if (s > 0.03) { o.tail += e; o.k++; if (s < 0.075) { o.soon += e; o.i++; } } if (s > GONE) { o.late = Math.max(o.late, e); o.end += e; o.j++; }
      if (now - o.peak < AFTER) return; open = null; before = now; const m = o.tail / Math.max(1, o.k); const soon = o.soon / Math.max(1, o.i); const end = o.end / Math.max(1, o.j); const dies = o.most > 0.11 && o.most > o.floor * 25 && soon < o.most * 0.45 && end < soon * 0.5 && o.late < o.most * 0.2 && o.tone.mid > 1500 && o.tone.low < 0.2; /* a clap in a room that rings */
      const no = o.most < Math.max(LEAST, o.floor * OVER) ? 'too soft' : dies ? '' : m > o.most * 0.14 ? 'goes on' : o.late > Math.max(o.most * 0.09, o.floor * 4) ? 'something follows' : o.tone.low > 0.5 ? 'dull' : o.tone.mid < 900 ? 'low' : ''; why(no || 'snap', { at: o.at, most: o.most, m: m / o.most, soon: soon / o.most, end: end / o.most, late: o.late / o.most, ...o.tone, floor: o.floor });
      if (!no) emit({ kind: 'snap', at: Math.round(o.at * 1000) / 1000, loud: Math.round(o.top * 100) / 100 }); return;
    }
    const was = past.length > 4 ? Math.max(...past.slice(-4, -1)) : e; if (e > Math.max(LEAST * 0.5, floor * OVER * 0.6) && e > was * 2.2) { const calm = now - before > QUIET; before = now; if (calm) { open = { at: now, peak: now, most: e, top, floor, tail: 0, k: 0, soon: 0, i: 0, end: 0, j: 0, late: 0, tone: null }; return; } }
    if (e > Math.max(LEAST * 0.35, floor * 5)) before = now; floor += (e - floor) * (e > floor ? 0.004 : 0.03); floor = Math.max(0.0002, floor);
  }
  /** Where its strength lies: how much of it is under 700 Hz, and its middle. */
  function bright() { const s = spectrum(ring.subarray(ring.length - FFT)); let all = 0; let low = 0; let mid = 0; for (let i = 2; i < s.length; i++) { const p = s[i] * s[i]; const f = (i * RATE) / FFT; all += p; mid += p * f; if (f < 700) low += p; } return { low: all ? low / all : 1, mid: all ? mid / all : 0 }; }
  return { hear(samples) { let x = samples; if (rest.length) { x = new Float32Array(rest.length + samples.length); x.set(rest); x.set(samples, rest.length); } let i = 0; for (; i + HOP <= x.length; i += HOP) hop(x.subarray(i, i + HOP)); rest = x.slice(i); } };
}
module.exports = { createSnaps };
