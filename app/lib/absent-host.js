'use strict';
/** What standby and the emergency mode need from the system: a computer that stays awake, the volume, the microphone for an answer. The other side of a call is heard through hear.js. */
const { execFile } = require('child_process');

/** @param {object} o { electron, ear: the line for calls out of hear.js, mouth(), voice(), service(), native(what): the helper of Windows } */
function createAbsentHost({ electron, ear, mouth, voice, service, platform = process.platform, exec = null, native = async () => null }) {
  const { powerSaveBlocker, shell } = electron; let block = null; let rests = null; let was = null; let asks = null; let says = 0;
  const run = exec || ((file, args) => new Promise((r) => execFile(file, args, { timeout: 4000, env: { ...process.env, LC_ALL: 'C' } }, (e, out) => r(e ? null : String(out).trim())))); // pactl says “yes” in the language of the user otherwise
  const osa = (...lines) => run('/usr/bin/osascript', lines.flatMap((l) => ['-e', l]));
  /** The loudspeaker that this computer uses: `now()` → { out, all: [0-100 for each channel], muted } or null, and `put` the same back. */
  const LOUD = {
    darwin: {
      now: async () => { const m = /^(\d+) (true|false)$/.exec((await osa('set v to (get volume settings)', '(output volume of v as text) & " " & (output muted of v as text)')) || ''); return m && { all: [Number(m[1])], muted: m[2] === 'true' }; },
      put: (x) => osa(`set volume output volume ${x.all[0]}`, `set volume ${x.muted ? 'with' : 'without'} output muted`),
    },
    win32: {
      now: async () => { const r = await native({ do: 'loud' }); return r && r.ok && Number.isFinite(r.loud) ? { out: String(r.out || ''), all: [r.loud], muted: r.muted === true } : null; },
      put: (x) => native({ do: 'loud', out: x.out, to: x.all[0], mute: x.muted ? 1 : 0 }),
    },
    linux: {
      now: async () => { const out = (await run('pactl', ['get-default-sink'])) || '@DEFAULT_SINK@'; const all = [...String((await run('pactl', ['get-sink-volume', out])) || '').matchAll(/(\d+)%/g)].map((m) => Number(m[1])); return all.length ? { out, all, muted: /yes/i.test((await run('pactl', ['get-sink-mute', out])) || '') } : null; },
      put: async (x) => { await run('pactl', ['set-sink-volume', x.out, ...x.all.map((v) => `${v}%`)]); await run('pactl', ['set-sink-mute', x.out, x.muted ? '1' : '0']); },
    },
  };
  /** The user has ticked that the sound may be turned up for the last warning and the calls: up, and afterwards back to what it was. */
  async function turn(on) {
    const s = LOUD[platform]; if (!s) return;
    if (on && !was) { const v = await s.now(); if (!v || was) return; was = v; if (v.muted || Math.min(...v.all) < 80) await s.put({ ...v, all: v.all.map((n) => Math.max(80, n)), muted: false }); } else if (!on && was) { const v = was; was = null; await s.put(v); }
  }
  /** One after the other: who says that they are fine while it is still being turned up gets their sound back all the same. */
  let turns = Promise.resolve(); const loud = (on) => { turns = turns.then(() => turn(on)).catch(() => {}); return turns; };
  /** While it asks "Are you OK?", the microphone is open for the answer, when the user has voice turned on; never while SwoopDive itself speaks, or it would answer itself. */
  function hears(on) {
    clearInterval(asks); asks = null; const v = voice(); if (!v) return; if (!on) { if (v.status().from === 'watch') v.cancel(); return; }
    asks = setInterval(() => { const s = service(); if (!s || !s.absent.watch.asks()) { hears(false); return; } if (!v.on() || v.status().listening || Date.now() < says) return; v.begin({ mode: 'tap', from: 'watch' }); }, 400); if (asks.unref) asks.unref();
  }
  return {
    /** The plans need a computer that does not fall asleep while one is about to begin or going on. The screen may go dark. */
    plans: { locale: () => electron.app.getSystemLocale() || electron.app.getLocale(), awake: (on) => { if (on && rests === null) rests = powerSaveBlocker.start('prevent-app-suspension'); else if (!on && rests !== null) { powerSaveBlocker.stop(rests); rests = null; } } },
    options: {
      mouth, ear, loud, hears, openUrl: (u) => (/^tel:[\d+*#]+$/.test(u) ? shell.openExternal(u) : Promise.reject(new Error('no phone number'))),
      awake: (on) => { if (on && block === null) block = powerSaveBlocker.start('prevent-display-sleep'); else if (!on && block !== null) { powerSaveBlocker.stop(block); block = null; } },
    },
    /** Our own voice is in the room now. Gives back for about how many ms; 0: it is not. */
    speaks(e) { if (e.kind === 'hush') { says = 0; return 0; } const ms = e.kind === 'sound' ? (e.samples.length / e.rate) * 1000 : e.kind === 'speak' ? 1200 + String(e.text).length * 90 : 0; if (!ms) return 0; says = Math.max(says, Date.now()) + ms + 400; const v = voice(); if (v && v.status().from === 'watch') v.cancel(); return says - Date.now(); },
    begin() { const { powerMonitor } = electron; const lock = (on) => { service().absent.lock(on); if (service().schedule) service().schedule.lock(on); }; powerMonitor.on('lock-screen', () => lock(true)); powerMonitor.on('unlock-screen', () => lock(false)); service().absent.wake(); const plans = service().schedule; if (!plans) return; if (powerMonitor.getSystemIdleState(3600) === 'locked') plans.lock(true); powerMonitor.on('resume', () => plans.soon()); plans.wake(); },
    close() { clearInterval(asks); if (block !== null) { powerSaveBlocker.stop(block); block = null; } if (rests !== null) { powerSaveBlocker.stop(rests); rests = null; } return loud(false); },
  };
}
module.exports = { createAbsentHost };
