'use strict';
/**
 * The way from the engine to Rust. A message is a length, JSON and bytes behind it (src/wire.rs). `now` waits for the answer (Node's …Sync functions), `go` does not,
 * and what happens on its own (a program writes, a timer is due, a window was moved) comes through one request that Rust leaves open until there is something to tell.
 * The page is hidden, and the system lets the timers of hidden pages wait: so the clock is Rust's, too.
 */
const enc = new TextEncoder(); const dec = new TextDecoder(); const NONE = new Uint8Array(0); const ask = self.fetch.bind(self); // the page's own; the engine's `fetch` goes over the bridge
const base = self.location && self.location.origin && self.location.origin !== 'null' ? self.location.origin : 'engine://localhost';

/** Values with Float32Array or bytes in them: those go behind the JSON, not into it. */
function lift(v, parts) {
  if (v === null || typeof v !== 'object') return typeof v === 'function' || typeof v === 'symbol' ? undefined : v;
  if (ArrayBuffer.isView(v) || v instanceof ArrayBuffer) { const b = v instanceof ArrayBuffer ? new Uint8Array(v) : new Uint8Array(v.buffer, v.byteOffset, v.byteLength); const at = parts.reduce((n, p) => n + p.length, 0); parts.push(b); return { $bin: [v instanceof Float32Array ? 'f32' : v instanceof Int16Array ? 'i16' : 'u8', at, b.length] }; }
  if (Array.isArray(v)) return v.map((x) => { const y = lift(x, parts); return y === undefined ? null : y; });
  if (typeof v.toJSON === 'function') return v.toJSON(); if (v instanceof Error) return { $error: v.message, name: v.name, code: v.code };
  const o = {}; for (const k of Object.keys(v)) { const y = lift(v[k], parts); if (y !== undefined) o[k] = y; } return o;
}
function drop(v, body) {
  if (v === null || typeof v !== 'object') return v; if (Array.isArray(v)) return v.map((x) => drop(x, body));
  if (Array.isArray(v.$bin)) { const [t, at, n] = v.$bin; const b = body.slice(at, at + n); return t === 'f32' ? new Float32Array(b.buffer, 0, n >> 2) : t === 'i16' ? new Int16Array(b.buffer, 0, n >> 1) : b; }
  if ('$error' in v) return Object.assign(new Error(v.$error), { name: v.name || 'Error', ...(v.code ? { code: v.code } : {}) });
  for (const k of Object.keys(v)) v[k] = drop(v[k], body); return v;
}
const join = (parts) => { if (!parts.length) return NONE; if (parts.length === 1) return parts[0]; const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { all.set(p, at); at += p.length; } return all; };
function pack(head, bytes = NONE) { const h = enc.encode(JSON.stringify(head)); const out = new Uint8Array(4 + h.length + bytes.length); new DataView(out.buffer).setUint32(0, h.length, true); out.set(h, 4); out.set(bytes, 4 + h.length); return out; }
function unpack(b) { const n = new DataView(b.buffer, b.byteOffset, 4).getUint32(0, true); return { v: JSON.parse(dec.decode(b.subarray(4, 4 + n))), body: b.subarray(4 + n) }; }
/** A whole value with its bytes, both ways. */
const wrap = (v) => { const parts = []; const head = lift(v, parts); return { head: head === undefined ? null : head, bytes: join(parts) }; };

const fail = (f, op) => Object.assign(new Error(f.message || op), { code: f.code });
const read = (buf, op) => { const r = unpack(new Uint8Array(buf)); if (r.v && r.v['!']) throw fail(r.v['!'], op); return r; };
function now(op, a = {}, bytes = NONE) {
  const x = new XMLHttpRequest(); x.open('POST', `${base}/call/${op}`, false); x.responseType = 'arraybuffer'; x.send(pack(a, bytes)); if (!x.response || x.response.byteLength < 4) throw Object.assign(new Error(`${op}: no answer`), { code: 'EIO' }); return read(x.response, op);
}
async function go(op, a = {}, bytes = NONE) { const r = await ask(`${base}/call/${op}`, { method: 'POST', body: pack(a, bytes) }); return read(await r.arrayBuffer(), op); }

const ears = new Map(); const on = (kind, f) => { ears.set(kind, f); };
const oops = (e) => { const f = ears.get('!'); if (f) f(e); else go('app.log', { text: `engine: ${(e && e.stack) || e}` }).catch(() => {}); };
/** What happened comes in packets with a number: most through the request that is open, and what a program answered at once with the call that asked it (proc.write). They are taken in the order in which Rust gave them out. */
const came = new Map(); let turn = 0; let taking = false;
async function take() {
  if (taking) return; taking = true;
  for (let n = 1; came.has(turn); n++) {
    const b = came.get(turn); came.delete(turn); turn = (turn + 1) >>> 0;
    for (let at = 4; at + 4 <= b.length;) { const l = new DataView(b.buffer, b.byteOffset + at, 4).getUint32(0, true); const { v, body } = unpack(b.subarray(at + 4, at + 4 + l)); at += 4 + l; const f = ears.get(v.k); try { if (f) f(v, body); } catch (e) { oops(e); } await null; }
    if (n % 24 === 0) await new Promise((r) => { queue(r); }); // timers, answers and what a user does get their turn between many quick questions
  }
  taking = false;
}
const arrived = (b) => { if (b.length < 4) return; came.set(new DataView(b.buffer, b.byteOffset, 4).getUint32(0, true), b); queueMicrotask(take); };
async function listen() {
  for (let miss = 0; ;) {
    let b = null; try { const r = await ask(`${base}/events`); b = new Uint8Array(await r.arrayBuffer()); miss = 0; } catch (_) { miss += 1; if (miss > 100) return; await new Promise((r) => { queue(r); }); continue; }
    arrived(b);
  }
}

// What is to run soon, in order and without the system's clock.
const soon = []; const port = new MessageChannel(); port.port1.onmessage = () => { const all = soon.splice(0); for (const f of all) { try { f(); } catch (e) { oops(e); } } }; const queue = (f) => { soon.push(f); if (soon.length === 1) port.port2.postMessage(0); };
const timers = new Map(); let last = 0; let armed = Infinity;
class Timeout {
  constructor(f, ms, args, every) { this.id = ++last; this.f = f; this.args = args; this.ms = ms; this.every = every; this.at = performance.now() + ms; timers.set(this.id, this); arm(this); }
  ref() { return this; } unref() { return this; } hasRef() { return timers.has(this.id); } refresh() { this.at = performance.now() + this.ms; if (timers.has(this.id)) arm(this); return this; } close() { timers.delete(this.id); return this; } [Symbol.toPrimitive]() { return this.id; }
}
function arm(t) { if (t.ms <= 1) { queue(due); return; } if (t.at >= armed - 0.5) return; armed = t.at; go('app.timer', { ms: Math.max(0, t.at - performance.now()) }).catch(oops); }
function due() {
  const t0 = performance.now() + 0.5; const ready = []; for (const t of timers.values()) if (t.at <= t0) ready.push(t); ready.sort((a, b) => a.at - b.at || a.id - b.id);
  for (const t of ready) { if (!timers.has(t.id)) continue; if (t.every) t.at = Math.max(t.at + t.ms, performance.now()); else timers.delete(t.id); try { t.f(...t.args); } catch (e) { oops(e); } }
  let next = null; for (const t of timers.values()) if (!next || t.at < next.at) next = t; armed = Infinity; if (next) arm(next.ms <= 1 && next.every ? Object.assign(next, { ms: 1.01 }) : next);
}
on('timer', due); const wait = (ms) => { const n = Number(ms); return n >= 1 && n < 2 ** 31 ? n : 1; };
const clock = {
  setTimeout: (f, ms, ...a) => new Timeout(f, wait(ms), a, false), setInterval: (f, ms, ...a) => new Timeout(f, wait(ms), a, true),
  clearTimeout: (t) => { if (t != null) timers.delete(typeof t === 'object' ? t.id : Number(t)); }, setImmediate: (f, ...a) => { const t = { gone: false, unref() { return t; }, ref() { return t; } }; queue(() => { if (!t.gone) f(...a); }); return t; }, clearImmediate: (t) => { if (t) t.gone = true; },
};
clock.clearInterval = clock.clearTimeout;
module.exports = { now, go, on, listen, arrived, wrap, drop, pack, unpack, clock, queue, base, oops, enc, dec, NONE };
