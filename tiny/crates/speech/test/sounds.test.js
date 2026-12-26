'use strict';
/**
 * What of the listening is arithmetic on the sound itself, held side by side in Node and in the worker of Rust, on the same samples and without any speech model: the sounds that are no words (app/lib/sounds.js, whose spectrum and tones are
 * Rust here, src/sounds.rs), and who of the voices in the room is the one near the microphone (app/lib/near.js). Every number is the same, and both are quick enough for a microphone that is open all day.
 *   SPEECH_WORDS: the built example `words`; SPEECH_SOUNDS: recordings to hear as well, with `:` between them.
 */
const { test } = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const os = require('os'); const path = require('path'); const { spawnSync } = require('child_process'); const { wav, room } = require('./sounds');
const BIN = process.env.SPEECH_WORDS; const N = 16000; const skip = !BIN && 'SPEECH_WORDS: the built example `words`';
/** Plucked tones over a held chord, with a stroke of noise on every second one. */
function tune() { const x = room(12 * N); const tones = [57, 60, 64, 69, 72, 71, 67, 62, 76, 81, 45, 52]; let r = 7; const noise = () => { r = (r * 1103515245 + 12345) & 0x7fffffff; return r / 0x3fffffff - 1; }; for (let i = 0; i < x.length; i++) x[i] += 0.02 * Math.sin((2 * Math.PI * 220 * i) / N) + 0.02 * Math.sin((2 * Math.PI * 277.18 * i) / N); tones.forEach((t, k) => { const f = 440 * 2 ** ((t - 69) / 12); for (let i = 0; i < 0.6 * N; i++) { const at = Math.round((0.7 + k * 0.9) * N) + i; if (at < x.length) x[at] += 0.3 * Math.exp((-6 * i) / N) * Math.sin((2 * Math.PI * f * i) / N) + (k % 2 && i < 0.03 * N ? 0.2 * noise() : 0); } }); return x; }
/** Two who speak in words of 240 ms, one of them near and only for a while: noise that gets louder and softer. */
function two() { const x = room(20 * N); const say = (from, words, size, dull, seed) => { let r = seed; let low = 0; for (let i = 0; i < words * 0.32 * N; i++) { r = (Math.imul(r, 1103515245) + 12345) >>> 0; const v = r / 2147483648 - 1; low += dull * (v - low); const w = Math.floor(i / (0.32 * N)); const p = i - w * 0.32 * N; const at = Math.round(from * N) + i; if (p < 0.24 * N && at < x.length) x[at] += low * size * (1 + 0.3 * Math.sin(w * 2.4)) * Math.sin((Math.PI * p) / (0.24 * N)); } }; say(0.2, 60, 0.03, 0.2, 11); say(3.8, 8, 0.25, 0.7, 7); say(11, 9, 0.2, 0.7, 5); return x; }
const LINES = {
  '/app/lib/sounds.js': (m, x) => { const out = []; const s = m.createSounds({ emit: (e) => out.push(e) }); for (let i = 0; i + 512 <= x.length; i += 512) s.hear(x.slice(i, i + 512)); return out; },
  // the detector is a threshold here; a turn begins every seven seconds, as when somebody taps
  '/app/lib/near.js': (m, x) => { const out = []; const n = m.createNear(); let quiet = 9; for (let i = 0, k = 0; i + 512 <= x.length; i += 512, k++) { const f = x.slice(i, i + 512); let e = 0; for (const v of f) e += v * v; quiet = e > 0.002 ? 0 : quiet + 1; if (k % 220 === 100) n.begin(); n.hear(f, quiet < 3); out.push([n.only(), n.clear(), n.young(), n.silent(), n.beside()]); } const { near, ...rest } = n.state; return [out, rest, near.length]; },
};
for (const [file, line] of Object.entries(LINES)) test(`${path.basename(file)}: the same as in Node`, { skip }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'swoopdive-sounds-')); const m = require(`../../../..${file}`); const all = [['a tune', tune()], ['a room', room(5 * N)], ['two voices', two()], ...(process.env.SPEECH_SOUNDS || '').split(':').filter(Boolean).map((f) => [path.basename(f), wav(f)])];
  try {
    for (const [name, x] of all) {
      const t0 = process.cpuUsage(); const want = JSON.parse(JSON.stringify(line(m, x))); const t = process.cpuUsage(t0); const f = path.join(dir, 'x.f32'); fs.writeFileSync(f, Buffer.from(x.buffer, x.byteOffset, x.byteLength));
      const r = spawnSync(BIN, [file, String(line), f], { encoding: 'utf8', maxBuffer: 1 << 28 }); assert.strictEqual(r.status, 0, r.stderr); console.log(`${path.basename(file)}, ${name}: ${(x.length / N).toFixed(0)} s; Node ${Math.round((t.user + t.system) / 1000)} ms, here ${r.stderr.trim()}`); assert.deepStrictEqual(JSON.parse(r.stdout), want, name);
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
