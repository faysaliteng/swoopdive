'use strict';
/**
 * The recording of a call: a sound file with the other side on the left and SwoopDive on the right, and a text with what was said. Both stay on this computer, in the
 * folder "SwoopDive Calls". What the other side says is the sound of the computer as it was heard for the call, so a sound of another program can be in it.
 */
const fs = require('fs'); const path = require('path'); const RATE = 16000; const two = (n) => String(n).padStart(2, '0');
const clean = (s) => String(s || '').replace(/[\\/:*?"<>|\u0000-\u001f\u200e\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').replace(/^[\s.]+|[\s.]+$/g, '').replace(/\s+/g, ' ').slice(0, 60) || 'Call';
/** To 16 kHz, the mean of what falls into one sample. */
function thin({ samples, rate }) { if (rate === RATE) return samples; const step = rate / RATE; const out = new Float32Array(Math.floor(samples.length / step)); for (let i = 0; i < out.length; i++) { const a = Math.floor(i * step); const b = Math.max(a + 1, Math.min(samples.length, Math.floor((i + 1) * step))); let s = 0; for (let k = a; k < b; k++) s += samples[k]; out[i] = s / (b - a); } return out; }
function createTape({ dir, now = Date.now, most = 60 * 60 }) {
  const t0 = now(); const parts = []; const till = [0, 0]; const lines = [];
  const put = (side, s, at) => { const x = thin(s); if (!x.length) return; let from = Math.max(0, Math.round(((at - t0) / 1000) * RATE)); if (Math.abs(from - till[side]) < RATE * 0.4 || from < till[side]) from = till[side]; if (from + x.length > most * RATE) return; till[side] = from + x.length; parts.push([side, from, Int16Array.from(x, (v) => Math.max(-1, Math.min(1, v)) * 32767)]); };
  return {
    /** Heard from the other side just now; the end of the piece is now. */
    theirs: (samples, rate = RATE) => put(0, { samples, rate }, now() - (samples.length / rate) * 1000), ours: (s) => put(1, s, now()), line: (me, text) => lines.push({ at: now(), me, text }),
    /** Writes both files; { sound, text } with their places, or { error }. Nothing was said: nothing is kept. */
    end({ who, why = '' }) {
      if (!lines.length) return {}; const d = new Date(t0); const day = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; const base = `${day} ${two(d.getHours())}.${two(d.getMinutes())} ${clean(who)}`; const n = Math.max(till[0], till[1]);
      try {
        fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); let name = base; for (let i = 2; fs.existsSync(path.join(dir, `${name}.txt`)); i++) name = `${base} (${i})`; const at = (l) => { const s = Math.max(0, Math.round((l.at - t0) / 1000)); return `${two(Math.floor(s / 60))}:${two(s % 60)}`; };
        const text = path.join(dir, `${name}.txt`); fs.writeFileSync(text, `Call with ${who}, ${day} ${two(d.getHours())}:${two(d.getMinutes())}${why && why !== 'over' ? `\nEnd: ${why}` : ''}\nWritten down by a machine; a word can be misheard.\n\n${lines.map((l) => `[${at(l)}] ${l.me ? 'SwoopDive' : who}: ${l.text}`).join('\n')}\n`, { mode: 0o600 }); if (!n) return { text };
        const b = Buffer.alloc(44 + n * 4); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40);
        for (const [side, from, x] of parts) for (let i = 0; i < x.length; i++) b.writeInt16LE(x[i], 44 + (from + i) * 4 + side * 2); const sound = path.join(dir, `${name}.wav`); fs.writeFileSync(sound, b, { mode: 0o600 }); return { sound, text };
      } catch (e) { return { error: `the recording could not be written (${String((e && e.code) || e)})` }; }
    },
  };
}
module.exports = { createTape, clean, RATE };
