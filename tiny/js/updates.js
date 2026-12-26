'use strict';
/**
 * Stands for app/lib/updates.js and app/lib/swap.js: the same functions, as far as app/lib/upkeep.js uses them, and Rust does the work (src/update.rs, crates/update).
 * What Rust cannot know it asks here: whether the app may be closed just now. When the day for the next look has come, the engine's own clock says it.
 */
const { path } = require('./node').modules; const bridge = require('./bridge'); let o = null; let s = null; const HOUR = 3600000;
const on = () => { try { return !!o.on(); } catch (_) { return true; } }; const now = (op, a = {}) => bridge.now(`update.${op}`, a).v; const go = (op, a = {}) => bridge.go(`update.${op}`, a).then((r) => r.v);
bridge.on('update', ({ e, v }) => {
  if (e === 'quit') s.quit(); else if (e === 'show') s.show(v); else if (e === 'state') o.emit(v); else if (e === 'note') o.note(v);
  else if (e === 'holds') Promise.resolve().then(() => o.holds()).catch(() => 'SwoopDive is working. Press Install when it is done.').then((why) => go('holds', { id: v, why: String(why || '') })).catch(bridge.oops);
});
/** `dir` is the folder `update` in the app's data, as before. */
function createSwap(x) { s = x; const first = (packed) => now('settle', { dir: path.dirname(x.dir), version: x.version, downloads: x.downloads(), packed }); let done = false; return { settle() { done = true; return first(true); }, ready() { if (!done) { done = true; first(false); } } }; }
function createUpdates(x) {
  o = x; x.swap.ready(); now('make', { packed: !!x.packed, on: on() }); const timers = []; const op = (action, a = {}) => go('op', { action, on: on(), ...a }); const tick = () => { if (on() && !x.busy() && x.online()) go('tick', { on: true }).catch(bridge.oops); };
  return {
    state: () => now('op', { action: '', on: on() }), look: () => op('look').then((v) => (v.error ? { ok: false, error: v.error } : { ok: true, newer: !!v.newest })), install: ({ version } = {}) => op('install', { version: String(version || '') }), stop: () => now('op', { action: 'stop' }),
    begin(first = 90000) { if (x.shop || !x.packed) return; const t = setTimeout(tick, first); const h = setInterval(tick, HOUR); for (const y of [t, h]) { y.unref(); timers.push(y); } }, close() { for (const t of timers) clearTimeout(t); go('close').catch(() => {}); },
  };
}
module.exports = { createSwap, createUpdates };
