'use strict';
/** What standby and the emergency mode need from the system: a computer that stays awake, the volume, the microphone for an answer. The other side of a call is heard through hear.js. */
const { execFile } = require('child_process');

/** @param {object} o { electron, ear: the line for calls out of hear.js, mouth(), voice(), service() } */
function createAbsentHost({ electron, ear, mouth, voice, service }) {
  const { powerSaveBlocker, shell } = electron; let block = null; let rests = null; let was = null; let asks = null; let says = 0;
  const run = (file, args) => new Promise((r) => execFile(file, args, { timeout: 4000 }, (e, out) => r(e ? null : String(out).trim())));
  /** The user has ticked that the sound may be turned up for the last warning and the calls: up, and afterwards back to what it was. */
  async function loud(on) {
    if (process.platform !== 'darwin') return; if (on && !was) { const v = await run('/usr/bin/osascript', ['-e', 'set v to (get volume settings)', '-e', '(output volume of v as text) & " " & (output muted of v as text)']); const m = /^(\d+) (true|false)$/.exec(v || ''); if (!m) return; was = { volume: Number(m[1]), muted: m[2] === 'true' }; if (was.volume < 80 || was.muted) await run('/usr/bin/osascript', ['-e', `set volume output volume ${Math.max(80, was.volume)}`, '-e', 'set volume without output muted']); } else if (!on && was) { const b = was; was = null; await run('/usr/bin/osascript', ['-e', `set volume output volume ${b.volume}`, '-e', `set volume ${b.muted ? 'with' : 'without'} output muted`]); }
  }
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
    begin() { const { powerMonitor } = electron; if (process.platform === 'darwin' && service().settings && service().settings().callUsb === true) { const t = setTimeout(() => { service().absent.line.dress(); }, 5000); if (t.unref) t.unref(); } const lock = (on) => { service().absent.lock(on); if (service().schedule) service().schedule.lock(on); }; powerMonitor.on('lock-screen', () => lock(true)); powerMonitor.on('unlock-screen', () => lock(false)); service().absent.wake(); const plans = service().schedule; if (!plans) return; if (powerMonitor.getSystemIdleState(3600) === 'locked') plans.lock(true); powerMonitor.on('resume', () => plans.soon()); plans.wake(); },
    close() { clearInterval(asks); if (block !== null) { powerSaveBlocker.stop(block); block = null; } if (rests !== null) { powerSaveBlocker.stop(rests); rests = null; } return loud(false); },
  };
}
module.exports = { createAbsentHost };
