(() => { 'use strict'; let need = null; let mine = null; return {
  start: (r, m) => { need = r; mine = m; },
  kind: (v) => (typeof v === 'function' ? 2 : Array.isArray(v) ? 1 : v instanceof Promise ? 3 : v instanceof Error ? 4 : v instanceof Uint8Array ? 5 : v instanceof Date ? 6 : v instanceof RegExp ? 7 : v instanceof Map || v instanceof Set || v instanceof WeakMap || v instanceof WeakSet || ArrayBuffer.isView(v) || v instanceof ArrayBuffer ? 8 : 0),
  has: (v, k) => Object.hasOwn(v, k), drop: (v, k) => { delete v[k]; }, keys: (v) => Object.keys(v), iter: (v) => (v && typeof v[Symbol.iterator] === 'function' ? [...v] : []),
  make: (F, a) => new F(...a), string: (v) => String(v), num: (v) => Number(v), same: (a, b) => a === b, freeze: (v) => Object.freeze(v),
  getter: (o, k, get) => { Object.defineProperty(o, k, { get, enumerable: true, configurable: true }); },
  error: (kind, message) => { const F = globalThis[kind]; const e = typeof F === 'function' && F.prototype instanceof Error ? new F(message) : new Error(message); if (e.name !== kind) e.name = kind; return e; },
  regex: (s, f) => new RegExp(s, f), now: () => Date.now(), random: () => Math.random(), offset: (t) => new Date(t).getTimezoneOffset(),
  micro: (f) => { queueMicrotask(f); }, timer: (f, ms, again) => (again ? setInterval(f, ms) : setTimeout(f, ms)), clear: (t) => { clearTimeout(t); clearInterval(t); },
  global: (n) => globalThis[n], builtin: (n) => need(n), module: (n) => mine(n),
}; })()
