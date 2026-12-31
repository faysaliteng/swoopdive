'use strict';
// The user hears SwoopDive's own voice in a call (the Mac): in the headphones when they are connected, otherwise from the loudspeaker, as macOS has it set.
const fs = require('fs'); const os = require('os'); const path = require('path');
/** One voice, 16 bit. */
function wav({ samples, rate }) { const b = Buffer.alloc(44 + samples.length * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + samples.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(samples.length * 2, 40); for (let i = 0; i < samples.length; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), 44 + i * 2); return b; }
/** `play(path)` plays a file in this process. It comes `late` ms after the call has it: the echo filter of a call takes out what the computer has played before, never what it plays afterwards. */
function createCallAloud({ play, stop, late = 260, dir = os.tmpdir() }) {
  let turn = 0; let n = 0; let end = 0;
  return {
    play(s) {
      const mine = turn; const f = path.join(dir, `swoopdive-voice-${process.pid}-${++n}.wav`); const ms = (s.samples.length / s.rate) * 1000; const at = Math.max(Date.now() + late, end); end = at + ms;
      const t = setTimeout(async () => { if (turn !== mine) return; try { fs.writeFileSync(f, wav(s), { mode: 0o600 }); await play(f); } catch (_) { /* the call goes on without it */ } finally { try { fs.unlinkSync(f); } catch (_) { /* was not written */ } } }, at - Date.now()); if (t.unref) t.unref();
    },
    stop() { turn++; end = 0; try { stop(); } catch (_) { /* nothing plays */ } },
  };
}
/** The same on Windows, where the window of the app plays it: from Windows 10 2004 on what SwoopDive plays itself is left out when it listens to the other side (tiny/crates/sound). */
function createWindowAloud({ emit, late = 260 }) {
  let turn = 0; let end = 0;
  return { play(s) { const mine = turn; const at = Math.max(Date.now() + late, end); end = at + (s.samples.length / s.rate) * 1000; const t = setTimeout(() => { if (turn === mine) emit({ kind: 'sound', samples: s.samples, rate: s.rate, last: true, call: true }); }, at - Date.now()); if (t.unref) t.unref(); }, stop() { turn++; end = 0; } }; // what is heard already ends with the event `hush`
}
module.exports = { createCallAloud, createWindowAloud };
