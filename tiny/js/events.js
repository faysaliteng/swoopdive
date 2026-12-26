'use strict';
/** Node's EventEmitter, as far as it is used. */
class EventEmitter {
  #all = new Map();
  #put(n, f, first) { const l = this.#all.get(n) || []; this.#all.set(n, first ? [f, ...l] : [...l, f]); return this; }
  on(n, f) { return this.#put(n, f); } addListener(n, f) { return this.#put(n, f); } prependListener(n, f) { return this.#put(n, f, true); }
  once(n, f) { const g = (...a) => { this.off(n, g); return f.apply(this, a); }; g.listener = f; return this.#put(n, g); }
  off(n, f) { const l = this.#all.get(n); if (l) { const i = l.findIndex((x) => x === f || x.listener === f); if (i >= 0) { const m = l.filter((_, k) => k !== i); if (m.length) this.#all.set(n, m); else this.#all.delete(n); } } return this; }
  removeListener(n, f) { return this.off(n, f); } removeAllListeners(n) { if (n === undefined) this.#all.clear(); else this.#all.delete(n); return this; }
  emit(n, ...a) { const l = this.#all.get(n); if (!l) { if (n === 'error') throw a[0] instanceof Error ? a[0] : new Error(`Unhandled error. (${a[0]})`); return false; } for (const f of l) f.apply(this, a); return true; }
  listenerCount(n) { return (this.#all.get(n) || []).length; } listeners(n) { return (this.#all.get(n) || []).map((f) => f.listener || f); } eventNames() { return [...this.#all.keys()]; } setMaxListeners() { return this; }
}
EventEmitter.EventEmitter = EventEmitter; EventEmitter.once = (e, n) => new Promise((yes, no) => { const bad = (x) => { e.off(n, good); no(x); }; const good = (...a) => { e.off('error', bad); yes(a); }; e.once(n, good); if (n !== 'error') e.once('error', bad); });
module.exports = EventEmitter;
