'use strict';
/**
 * Stands round app/lib/linux.js: the same, and the microphone comes from Rust (src/sound.rs, crates/sound), straight from PulseAudio or PipeWire. The page could open it too, and does so on the other systems, but here
 * the window that hears is mostly closed, and the web view of Ubuntu 22.04 heard nothing any more the second time it was opened. Without a sound server that answers the page opens it after all (mic-linux.js).
 * `require('./linux')(require('…/app/lib/linux.js'))` has the same exports, and `microphone({ hear(samples), failed(error), page(on), opened({ name, id, other, names }) })`, which gives back the switch: (on, want) → a promise when it goes off; `want`: the name of the one that the user
 * has chosen. `mics()` → { ok, mics: [{ id, name, usual }] }, without opening one.
 */
const bridge = require('./bridge'); const { oops } = bridge;
module.exports = (L) => ({
  ...L,
  mics: async () => { try { return (await bridge.go('sound.mics', {})).v; } catch (e) { return { ok: false, error: String((e && e.message) || e) }; } },
  microphone({ hear, failed, page, opened = () => {} }) {
    let n = 0; let on = false; let paged = false;
    bridge.on('mic', (e, body) => { if (!on || paged) return; if (e.kind === 'over') { on = false; failed('The microphone was unplugged.'); } else if (e.kind === 'open') opened({ name: e.name, id: e.id, other: e.other, names: e.names }); else if (body && body.length) { const b = new Uint8Array(body); hear(new Float32Array(b.buffer, 0, b.length >> 2)); } }); // copied: numbers of four bytes have to begin at a multiple of four
    const open = async (mine, want) => {
      let v; try { v = (await bridge.go('sound.mic', { n: mine, want })).v; } catch (e) { v = { ok: false, error: String((e && e.message) || e) }; } if (v.ok || mine !== n) return;
      if (v.none) { on = false; failed('This computer has no microphone.'); return; } bridge.go('app.log', { text: `the page opens the microphone: ${v.error}` }).catch(() => {}); paged = true; page(true);
    };
    return (yes, want = '') => {
      const mine = ++n; if (yes) { on = true; paged = false; open(mine, want).catch(oops); return null; }
      on = false; const off = bridge.go('sound.mic-stop', { n: mine }).catch(oops); if (!paged) return off; paged = false; return page(false);
    };
  },
});
