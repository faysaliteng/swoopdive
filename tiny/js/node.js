'use strict';
/** What the engine expects of Node, in a page of the system's web view: every module it asks for, over the bridge. */
const bridge = require('./bridge'); const EventEmitter = require('./events'); const { Buffer: Base } = require('./vendor/buffer');

// Buffer: the known package, with the page's own fast text functions and base64url, which it does not have.
const Buffer = Base; const slow = Buffer.prototype.toString; const from = Buffer.from; const utf8 = /^utf-?8$/i;
Buffer.prototype.toString = function (e, a = 0, b = this.length) {
  if (!e || utf8.test(e)) { const p = a <= 0 && b >= this.length ? this : this.subarray(Math.max(0, a), Math.max(0, b)); return new TextDecoder('utf-8', { ignoreBOM: true }).decode(p); }
  if (/^base64url$/i.test(e)) return slow.call(this, 'base64', a, b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); return slow.call(this, e, a, b);
};
Buffer.from = function (v, e, n) { if (typeof v === 'string') { if (!e || utf8.test(e)) { const b = bridge.enc.encode(v); return from(b.buffer, b.byteOffset, b.byteLength); } if (/^base64url$/i.test(e)) return from(v.replace(/-/g, '+').replace(/_/g, '/'), 'base64'); } return from(v, e, n); };
const isEnc = Buffer.isEncoding; Buffer.isEncoding = (e) => isEnc(e) || /^base64url$/i.test(e); const buf = (b) => from(b.buffer, b.byteOffset, b.byteLength); const { setTimeout, clearTimeout, setImmediate } = bridge.clock;
const oneOf = (d, e) => (typeof d === 'string' ? Buffer.from(d, e) : ArrayBuffer.isView(d) ? new Uint8Array(d.buffer, d.byteOffset, d.byteLength) : d instanceof ArrayBuffer ? new Uint8Array(d) : Buffer.from(String(d)));

/** A stream that is read: what came before anybody listened waits for them. */
class Readable extends EventEmitter {
  constructor() { super(); this.destroyed = false; this.readableEnded = false; this.wait = []; this.over = false; this.flows = null; this.text = null; this.readable = true; this.thirst = []; }
  setEncoding(e) { this.text = utf8.test(e || 'utf8') ? new TextDecoder('utf-8', { ignoreBOM: true }) : { decode: (b) => (b ? buf(b).toString(e) : '') }; return this; }
  push(b) { if (this.destroyed || this.over) return Promise.resolve(); if (b === null) { this.over = true; if (this.text) { const t = this.text.decode(); if (t) this.wait.push(t); } } else { const x = this.text ? this.text.decode(b, { stream: true }) : b; if (x.length) this.wait.push(x); } if (this.flows) this.run(); return this.flows ? Promise.resolve() : new Promise((r) => { this.thirst.push(r); }); }
  run() { while (this.wait.length && this.flows) this.emit('data', this.wait.shift()); for (const r of this.thirst.splice(0)) r(); if (this.over && !this.wait.length && !this.readableEnded && this.flows) { this.readableEnded = true; this.emit('end'); queueMicrotask(() => this.emit('close')); } }
  on(n, f) { super.on(n, f); if (n === 'data' && this.flows !== false) this.resume(); if (n === 'end' && this.readableEnded) queueMicrotask(() => f.call(this)); return this; } addListener(n, f) { return this.on(n, f); }
  resume() { this.flows = true; queueMicrotask(() => this.run()); return this; } pause() { this.flows = false; return this; } isPaused() { return this.flows === false; } ref() { return this; } unref() { return this; }
  destroy(e) { if (this.destroyed) return this; this.destroyed = true; for (const r of this.thirst.splice(0)) r(); if (this.stops) this.stops(); if (e) this.emit('error', e); queueMicrotask(() => this.emit('close')); return this; }
  pipe(to) { this.on('data', (d) => to.write(d)); this.on('end', () => to.end && to !== process.stdout && to !== process.stderr && to.end()); return to; }
  async *[Symbol.asyncIterator]() { const got = []; let wake = () => {}; let bad = null; let done = false; this.on('data', (d) => { got.push(d); wake(); }); this.on('end', () => { done = true; wake(); }); this.on('error', (e) => { bad = e; wake(); }); try { for (;;) { if (got.length) { yield got.shift(); continue; } if (bad) throw bad; if (done) return; await new Promise((r) => { wake = r; }); } } finally { if (!done) this.destroy(); } }
}
Readable.from = (it) => { const s = new Readable(); (async () => { for await (const x of it) s.push(oneOf(x)); s.push(null); })().catch((e) => s.destroy(e)); return s; };
Readable.toWeb = (s) => new ReadableStream({ start(c) { s.on('data', (d) => c.enqueue(new Uint8Array(oneOf(d)))); s.on('end', () => c.close()); s.on('error', (e) => c.error(e)); }, cancel() { s.destroy(); } });
class Writable extends EventEmitter {
  constructor(put, over = () => {}) { super(); this.put = put; this.shut = over; this.writable = true; this.destroyed = false; this.writableEnded = false; }
  write(d, e, f) { const done = typeof e === 'function' ? e : f; if (this.writableEnded || this.destroyed) { const x = Object.assign(new Error('write after end'), { code: 'ERR_STREAM_WRITE_AFTER_END' }); queueMicrotask(() => { if (done) done(x); this.emit('error', x); }); return false; } try { this.put(oneOf(d, typeof e === 'string' ? e : undefined)); if (done) queueMicrotask(() => done()); } catch (x) { queueMicrotask(() => { if (done) done(x); this.emit('error', x); }); return false; } return true; }
  end(d, e, f) { if (typeof d === 'function') { f = d; d = null; } if (d != null) this.write(d, e); if (this.writableEnded) return this; this.writableEnded = true; this.writable = false; try { this.shut(); } catch (_) { /* it was gone already */ } queueMicrotask(() => { this.emit('finish'); if (typeof f === 'function') f(); this.emit('close'); }); return this; }
  destroy() { if (!this.destroyed) { this.destroyed = true; this.end(); } return this; } cork() {} uncork() {} setDefaultEncoding() { return this; } ref() { return this; } unref() { return this; }
}

const hello = bridge.now('app.hello').v; // system, folders, arguments: once, at the start
const path = require('./path')(hello.platform === 'win32', () => hello.cwd);
const process = Object.assign(new EventEmitter(), {
  platform: hello.platform, arch: hello.arch, pid: hello.pid, ppid: hello.ppid, argv: hello.argv, argv0: hello.argv[0], execPath: hello.exe, execArgv: [], resourcesPath: hello.resources, env: { ...hello.env }, version: 'v24.0.0', versions: { node: '24.0.0', swoopdive: hello.version }, exitCode: undefined, title: 'SwoopDive', windowsStore: hello.store || undefined, release: { name: 'node' },
  cwd: () => hello.cwd, uptime: () => performance.now() / 1000, hrtime: Object.assign((t) => { const n = performance.now(); const s = Math.floor(n / 1000); const r = [s, Math.round((n % 1000) * 1e6)]; if (!t) return r; let d = [r[0] - t[0], r[1] - t[1]]; if (d[1] < 0) d = [d[0] - 1, d[1] + 1e9]; return d; }, { bigint: () => BigInt(Math.round(performance.now() * 1e6)) }),
  nextTick: (f, ...a) => queueMicrotask(() => f(...a)), memoryUsage: Object.assign(() => ({ rss: 0, heapUsed: 0, heapTotal: 0, external: 0 }), { rss: () => 0 }), umask: () => 0o022, emitWarning: (w) => bridge.oops(w), getSystemVersion: () => hello.system, getuid: hello.uid == null ? undefined : () => hello.uid,
  exit: (code) => { try { process.emit('exit', code || process.exitCode || 0); } catch (_) { /* on the way out */ } bridge.now('app.exit', { code: code == null ? process.exitCode || 0 : code }); throw Object.assign(new Error('the end'), { over: true }); },
  kill: (pid, s) => { try { bridge.now('proc.signal', { pid, signal: s === 0 ? 0 : num(s) }); } catch (e) { throw Object.assign(new Error(`kill ${e.code}`), { code: e.code, syscall: 'kill' }); } return true; },
});
process.stdout = Object.assign(new Writable((b) => bridge.now('app.out', { to: 1 }, b)), { isTTY: false, columns: 100 }); process.stderr = Object.assign(new Writable((b) => bridge.now('app.out', { to: 2 }, b)), { isTTY: false, columns: 100 }); for (const s of [process.stdout, process.stderr]) s.end = (d) => { if (d != null) s.write(d); return s; };
let stdin = null; Object.defineProperty(process, 'stdin', { get() { if (!stdin) { stdin = new Readable(); stdin.isTTY = !!hello.tty; stdin.fd = 0; bridge.on('stdin', (e, body) => { if (e.over) stdin.push(null); else stdin.push(buf(body)); }); bridge.go('app.stdin').catch(bridge.oops); } return stdin; } });
const SIGNALS = { SIGHUP: 1, SIGINT: 2, SIGQUIT: 3, SIGKILL: 9, SIGTERM: 15, SIGUSR1: 30, SIGUSR2: 31, SIGCONT: 19, SIGSTOP: 17 }; const num = (s) => (typeof s === 'number' ? s : SIGNALS[s] || 15); const called = (n) => Object.keys(SIGNALS).find((k) => SIGNALS[k] === n) || `SIG${n}`;

const fs = require('./fs')({ bridge, Buffer, path, Readable, setTimeout });

// Other programs.
const kids = new Map();
class ChildProcess extends EventEmitter {
  constructor(file, args, o) {
    super(); this.spawnfile = file; this.spawnargs = [file, ...args]; this.exitCode = null; this.signalCode = null; this.killed = false; this.pid = undefined; this.connected = false; const io = Array.isArray(o.stdio) ? o.stdio : typeof o.stdio === 'string' ? [o.stdio, o.stdio, o.stdio] : ['pipe', 'pipe', 'pipe']; const how = [0, 1, 2].map((i) => io[i] || 'pipe').map((x) => (['pipe', 'ignore', 'inherit'].includes(x) ? x : 'ignore'));
    const env = Object.fromEntries(Object.entries(o.env || process.env).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)])); let id = 0; let bad = null;
    try { const r = bridge.now('proc.spawn', { file: String(file), args: args.map(String), cwd: o.cwd || '', env, how, detached: !!o.detached, hide: !!o.windowsHide, shell: o.shell ? (typeof o.shell === 'string' ? o.shell : true) : false, verbatim: !!o.windowsVerbatimArguments }).v; id = r.id; this.pid = r.pid; } catch (e) { bad = Object.assign(new Error(`spawn ${file} ${e.code}`), { code: e.code, errno: -2, syscall: `spawn ${file}`, path: file, spawnargs: args }); }
    this.id = id; this.stdin = how[0] === 'pipe' ? new Writable((b) => bridge.now('proc.write', { id }, b), () => { if (id) bridge.now('proc.end', { id }); }) : null; this.stdout = how[1] === 'pipe' ? new Readable() : null; this.stderr = how[2] === 'pipe' ? new Readable() : null; this.stdio = [this.stdin, this.stdout, this.stderr];
    if (bad) { queueMicrotask(() => setImmediate(() => { this.emit('error', bad); for (const s of [this.stdout, this.stderr]) if (s) s.push(null); this.emit('close', -2, null); })); return; } kids.set(id, this); setImmediate(() => this.emit('spawn'));
  }
  kill(s) { if (!this.id || this.exitCode !== null || this.signalCode !== null) return false; try { bridge.now('proc.kill', { id: this.id, signal: num(s) }); } catch (_) { return false; } this.killed = true; return true; }
  ref() { return this; } unref() { return this; } disconnect() {}
}
bridge.on('proc', (e, body) => {
  const c = kids.get(e.id); if (!c) return; if (e.out) { const s = e.out === 1 ? c.stdout : c.stderr; if (s) { if (e.over) s.push(null); else s.push(buf(body)); } return; }
  if (e.exit) { c.exitCode = e.signal ? null : e.code; c.signalCode = e.signal ? called(e.signal) : null; c.emit('exit', c.exitCode, c.signalCode); c.gone = true; } if (e.closed) { kids.delete(e.id); if (c.stdin) c.stdin.destroyed = true; setImmediate(() => c.emit('close', c.exitCode, c.signalCode)); }
});
const args = (a, o) => (Array.isArray(a) ? [a, o || {}] : [[], a || {}]);
const spawn = (file, a, o) => { const [x, y] = args(a, o); const c = new ChildProcess(file, x, y); if (y.timeout > 0) { const t = setTimeout(() => c.kill(y.killSignal), y.timeout); c.on('exit', () => clearTimeout(t)); } if (y.signal) { const stop = () => { c.kill(y.killSignal); c.emit('error', Object.assign(new Error('The operation was aborted'), { name: 'AbortError', code: 'ABORT_ERR' })); }; if (y.signal.aborted) setImmediate(stop); else y.signal.addEventListener('abort', stop, { once: true }); } return c; };
function execFile(file, a, o, f) {
  if (typeof a === 'function') { f = a; a = []; o = {}; } else if (!Array.isArray(a)) { f = o; o = a; a = []; } if (typeof o === 'function') { f = o; o = {}; } o = o || {}; const c = new ChildProcess(file, a, { ...o, stdio: 'pipe' }); const most = o.maxBuffer || 1 << 20; const got = [[], []]; const n = [0, 0]; let why = null; let done = false; let timer = null; const raw = o.encoding === 'buffer' || o.encoding === null;
  const end = (code, sig) => { if (done) return; done = true; clearTimeout(timer); const [out, err] = got.map((l) => { const b = Buffer.concat(l); return raw ? b : b.toString(o.encoding || 'utf8'); }); let e = why; if (!e && (code !== 0 || sig)) e = Object.assign(new Error(`Command failed: ${[file, ...a].join(' ')}\n${raw ? '' : err}`), { code: code == null ? null : code, killed: c.killed, signal: sig || null, cmd: [file, ...a].join(' ') }); else if (e && !e.path) Object.assign(e, { killed: c.killed, signal: sig || null }); if (e) Object.assign(e, { stdout: out, stderr: err }); if (f) f(e, out, err); };
  [c.stdout, c.stderr].forEach((s, i) => s.on('data', (d) => { n[i] += d.length; if (n[i] > most) { if (!why) { why = Object.assign(new RangeError(`${i ? 'stderr' : 'stdout'} maxBuffer length exceeded`), { code: 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER' }); c.kill(o.killSignal); } return; } got[i].push(d); }));
  if (o.timeout > 0) timer = setTimeout(() => { c.kill(o.killSignal); }, o.timeout); if (o.signal) o.signal.addEventListener('abort', () => { why = Object.assign(new Error('The operation was aborted'), { name: 'AbortError', code: 'ABORT_ERR' }); c.kill(); }, { once: true }); c.on('error', (e) => { why = e; end(null, null); }); c.on('close', end); return c;
}
execFile[Symbol.for('nodejs.util.promisify.custom')] = (...a) => new Promise((yes, no) => { execFile(...a, (e, stdout, stderr) => (e ? no(e) : yes({ stdout, stderr }))); });
function spawnSync(file, a, o) {
  const [x, y] = args(a, o); const env = Object.fromEntries(Object.entries(y.env || process.env).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)])); const text = (b) => (y.encoding && y.encoding !== 'buffer' ? buf(b).toString(y.encoding) : buf(b));
  try { const r = bridge.now('proc.run', { file, args: x.map(String), cwd: y.cwd || '', env, timeout: y.timeout || 0, hide: !!y.windowsHide }, y.input != null ? oneOf(y.input) : undefined); const out = text(r.body.subarray(0, r.v.out)); const err = text(r.body.subarray(r.v.out)); return { pid: r.v.pid, status: r.v.signal ? null : r.v.code, signal: r.v.signal ? called(r.v.signal) : null, stdout: out, stderr: err, output: [null, out, err], ...(r.v.late ? { error: Object.assign(new Error(`spawnSync ${file} ETIMEDOUT`), { code: 'ETIMEDOUT' }) } : {}) }; } catch (e) { return { status: null, signal: null, stdout: null, stderr: null, output: null, pid: 0, error: Object.assign(new Error(`spawnSync ${file} ${e.code}`), { code: e.code, path: file }) }; }
}
const execFileSync = (file, a, o) => { const r = spawnSync(file, a, o); if (r.error) throw r.error; if (r.status !== 0) throw Object.assign(new Error(`Command failed: ${file}`), r); return r.stdout; };

// Sums, chance, packing.
class Hash {
  constructor(kind) { this.kind = kind; this.parts = []; this.size = 0; this.id = 0; } update(d, e) { const b = oneOf(d, e); this.parts.push(this.size + b.length > 65536 ? b : new Uint8Array(b)); this.size += b.length; if (this.size > 1 << 22) this.flush(); return this; }
  flush() { this.id = bridge.now('crypto.more', { kind: this.kind, id: this.id }, Buffer.concat(this.parts)).v; this.parts = []; this.size = 0; } digest(e) { const b = buf(bridge.now('crypto.hash', { kind: this.kind, id: this.id }, Buffer.concat(this.parts)).body); return e ? b.toString(e) : b; }
}
const web = self.crypto; const randomBytes = (n) => { const b = Buffer.alloc(n); for (let i = 0; i < n; i += 65536) web.getRandomValues(b.subarray(i, Math.min(n, i + 65536))); return b; };
const crypto = { createHash: (k) => { if (!/^sha(?:1|256|512)$/.test(k)) throw new Error('Digest method not supported'); return new Hash(k); }, randomBytes, randomUUID: () => { const h = randomBytes(16); h[6] = (h[6] & 15) | 64; h[8] = (h[8] & 63) | 128; const s = h.toString('hex'); return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`; }, randomInt: (a, b) => { if (b === undefined) { b = a; a = 0; } const span = b - a; const top = Math.floor(2 ** 48 / span) * span; for (;;) { const n = randomBytes(6).readUIntBE(0, 6); if (n < top) return a + (n % span); } }, timingSafeEqual: (a, b) => { if (a.length !== b.length) throw new RangeError('Input buffers must have the same byte length'); let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0; }, webcrypto: web, getRandomValues: (a) => web.getRandomValues(a) };
const squeeze = (op) => (b, o = {}) => { try { return buf(bridge.now(`zlib.${op}`, { most: o.maxOutputLength || 0, partly: o.finishFlush === 2, level: o.level == null ? -1 : o.level }, oneOf(b)).body); } catch (e) { throw Object.assign(new Error(e.message), { code: e.code }); } };
const zlib = { constants: { Z_NO_FLUSH: 0, Z_PARTIAL_FLUSH: 1, Z_SYNC_FLUSH: 2, Z_FULL_FLUSH: 3, Z_FINISH: 4 }, inflateRawSync: squeeze('inflateRaw'), inflateSync: squeeze('inflate'), gunzipSync: squeeze('gunzip'), deflateSync: squeeze('deflate'), deflateRawSync: squeeze('deflateRaw'), gzipSync: squeeze('gzip') };
const os = { homedir: () => process.env.HOME || hello.home, tmpdir: () => hello.tmp, platform: () => hello.platform, type: () => ({ darwin: 'Darwin', win32: 'Windows_NT', linux: 'Linux' })[hello.platform], release: () => hello.release, arch: () => hello.arch, uptime: () => bridge.now('app.uptime').v, cpus: () => Array.from({ length: hello.cores }, () => ({ model: hello.cpu, speed: 0, times: {} })), totalmem: () => hello.memory, freemem: () => bridge.now('app.freemem').v, hostname: () => hello.host, userInfo: () => ({ username: hello.user, homedir: hello.home, uid: hello.uid, gid: -1, shell: process.env.SHELL || null }), devNull: hello.platform === 'win32' ? '\\\\.\\nul' : '/dev/null', EOL: hello.platform === 'win32' ? '\r\n' : '\n', constants: { signals: SIGNALS }, networkInterfaces: () => ({}), loadavg: () => [0, 0, 0] };
const url = { URL, URLSearchParams, fileURLToPath: (u) => { const x = typeof u === 'string' ? new URL(u) : u; if (x.protocol !== 'file:') throw Object.assign(new TypeError('The URL must be of scheme file'), { code: 'ERR_INVALID_URL_SCHEME' }); const p = decodeURIComponent(x.pathname); return hello.platform === 'win32' ? (x.hostname ? `\\\\${x.hostname}` : '') + (x.hostname ? p : p.slice(1)).replace(/\//g, '\\') : p; }, pathToFileURL: (p) => { const q = path.resolve(p).split(path.sep).map(encodeURIComponent).join('/'); return new URL(`file://${q.startsWith('/') ? '' : '/'}${q.replace(/^([A-Za-z])%3A/, '$1:')}`); } };
/** Lines of a stream; the way bin/swoopdive.js and the tools for other programs read them. */
class Lines extends EventEmitter {
  constructor(o) { super(); this.input = o.input; this.output = o.output; this.rest = ''; this.closed = false; const text = new TextDecoder(); this.input.on('data', (d) => { this.rest += typeof d === 'string' ? d : text.decode(d, { stream: true }); const l = this.rest.split(/\r?\n/); this.rest = l.pop(); for (const x of l) this.emit('line', x); }); this.input.on('end', () => { if (this.rest) this.emit('line', this.rest); this.rest = ''; this.close(); }); }
  close() { if (!this.closed) { this.closed = true; this.emit('close'); } } question(q, f) { if (this.output) this.output.write(q); this.once('line', f); } setPrompt() {} prompt() {} pause() { return this; } resume() { return this; } write() {}
  async *[Symbol.asyncIterator]() { const got = []; let wake = () => {}; this.on('line', (l) => { got.push(l); wake(); }); this.on('close', () => wake()); for (;;) { if (got.length) yield got.shift(); else if (this.closed) return; else await new Promise((r) => { wake = r; }); } }
}
const readline = { createInterface: (o) => new Lines(o) };
const vm = { runInNewContext: (code, box) => new Function(...Object.keys(box || {}), `return (${code})`)(...Object.values(box || {})) }; // without the time limit: see docs/PARITY.md, "a file that is made to be endless"

// The network: no rules of a browser, the proxy of the system, answers piece by piece.
const lines = new Map(); let nth = 0; bridge.on('net', (e, body) => { const l = lines.get(e.id); if (l) l(e, body); });
const real = self.fetch.bind(self); if (!ReadableStream.prototype[Symbol.asyncIterator]) ReadableStream.prototype[Symbol.asyncIterator] = async function* () { const r = this.getReader(); try { for (;;) { const { done, value } = await r.read(); if (done) return; yield value; } } finally { r.releaseLock(); } };
const aborted = (s) => (s && s.reason) || Object.assign(new Error('This operation was aborted'), { name: 'AbortError', code: 20 });
async function fetch(where, o = {}) {
  if (where && typeof where === 'object' && where.url && !(where instanceof URL)) { o = { method: where.method, headers: where.headers, signal: where.signal, ...o }; where = where.url; } const at = new URL(String(where)); if (!/^https?:$/.test(at.protocol)) throw Object.assign(new TypeError('fetch failed'), { cause: new Error(`unknown scheme ${at.protocol}`) });
  const signal = o.signal; if (signal && signal.aborted) throw aborted(signal); const head = new Map(); const add = (k, v) => head.set(String(k).toLowerCase(), String(v)); if (o.headers) { if (typeof o.headers.forEach === 'function' && !Array.isArray(o.headers)) o.headers.forEach((v, k) => add(k, v)); else for (const [k, v] of Array.isArray(o.headers) ? o.headers : Object.entries(o.headers)) add(k, v); }
  let body; let b = o.body; if (b != null) { if (b instanceof URLSearchParams) { b = String(b); if (!head.has('content-type')) add('content-type', 'application/x-www-form-urlencoded;charset=UTF-8'); } if (typeof b === 'string') { body = bridge.enc.encode(b); if (!head.has('content-type')) add('content-type', 'text/plain;charset=UTF-8'); } else if (typeof FormData !== 'undefined' && b instanceof FormData || typeof Blob !== 'undefined' && b instanceof Blob) { const r = new Response(b); if (!head.has('content-type') && r.headers.get('content-type')) add('content-type', r.headers.get('content-type')); body = new Uint8Array(await r.arrayBuffer()); } else body = oneOf(b); }
  const id = ++nth; let ctl = null; let over = false; const stop = () => { if (!over) { over = true; lines.delete(id); bridge.go('net.stop', { id }).catch(() => {}); } };
  return new Promise((yes, no) => {
    let open = false; const off = () => { const e = aborted(signal); stop(); if (open) { try { ctl.error(e); } catch (_) { /* it is closed */ } } else no(e); }; if (signal) signal.addEventListener('abort', off, { once: true });
    lines.set(id, (e, part) => {
      if (e.head) { open = true; const nobody = [101, 204, 205, 304].includes(e.status) || o.method === 'HEAD'; const h = new Headers(); for (const [k, v] of e.headers) { try { h.append(k, v); } catch (_) { /* nothing a page knows */ } } const r = new Response(nobody ? null : new ReadableStream({ start(c) { ctl = c; }, cancel: stop }), { status: e.status, statusText: e.text, headers: h }); Object.defineProperty(r, 'url', { value: e.url }); Object.defineProperty(r, 'redirected', { value: e.url !== String(at) }); yes(r); return; }
      if (e.data) { if (ctl) ctl.enqueue(new Uint8Array(part)); return; } over = true; lines.delete(id); if (signal) signal.removeEventListener('abort', off); if (e.error) { const x = Object.assign(new TypeError(open ? 'terminated' : 'fetch failed'), { cause: Object.assign(new Error(e.error), { code: e.code }) }); if (open) { try { ctl.error(x); } catch (_) { /* closed */ } } else no(x); } else if (ctl) { try { ctl.close(); } catch (_) { /* closed */ } }
    });
    bridge.go('net.start', { id, method: String(o.method || 'GET').toUpperCase(), url: String(at), headers: [...head], follow: o.redirect !== 'manual' }, body).catch((e) => { stop(); no(e); });
  });
}
/** The package `ws`, as far as providers/realtime.js uses it. */
class WebSocketLine extends EventEmitter {
  constructor(u, p, o) { super(); if (p && !Array.isArray(p) && typeof p === 'object') { o = p; p = []; } this.readyState = 0; this.id = ++nth; this.bufferedAmount = 0; lines.set(this.id, (e, body) => { if (e.open) { this.readyState = 1; this.emit('open'); } else if (e.data) { this.emit('message', buf(new Uint8Array(body)), !!e.binary); } else if (e.error) { this.emit('error', Object.assign(new Error(e.error), { code: e.code })); } if (e.closed) { this.readyState = 3; lines.delete(this.id); this.emit('close', e.code || 1006, Buffer.from(e.reason || '')); } }); bridge.go('net.socket', { id: this.id, url: String(u), protocols: [].concat(p || []), headers: Object.entries((o && o.headers) || {}) }).catch((e) => { this.emit('error', e); }); }
  send(d, o, f) { const done = typeof o === 'function' ? o : f; if (this.readyState !== 1) { const e = new Error('WebSocket is not open'); if (done) { done(e); return; } throw e; } bridge.now('net.send', { id: this.id, binary: typeof d !== 'string' }, oneOf(d)); if (done) queueMicrotask(() => done()); }
  ping() {} pong() {} close(code, why) { if (this.readyState >= 2) return; this.readyState = 2; bridge.go('net.close', { id: this.id, code: code || 1000, reason: String(why || '') }).catch(() => {}); } terminate() { this.close(); }
}
Object.assign(WebSocketLine, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 }); WebSocketLine.WebSocket = WebSocketLine;
AbortSignal.timeout = (ms) => { const c = new AbortController(); setTimeout(() => c.abort(Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError', code: 23 })), ms); return c.signal; };
if (!AbortSignal.any) AbortSignal.any = (l) => { const c = new AbortController(); for (const s of l) { if (s.aborted) { c.abort(s.reason); break; } s.addEventListener('abort', () => c.abort(s.reason), { once: true }); } return c.signal; };

const assert = Object.assign((v, m) => { if (!v) throw new Error(m || 'assertion failed'); }, { ok: (v, m) => { if (!v) throw new Error(m || 'assertion failed'); } });
const util = { promisify: (f) => f[Symbol.for('nodejs.util.promisify.custom')] || ((...a) => new Promise((yes, no) => { f(...a, (e, r) => (e ? no(e) : yes(r))); })), inspect: (v) => { try { return typeof v === 'string' ? `'${v}'` : JSON.stringify(v); } catch (_) { return String(v); } }, format: (...a) => a.map((x) => (typeof x === 'string' ? x : util.inspect(x))).join(' '), TextDecoder, TextEncoder, types: {} };
const modules = {
  fs, 'fs/promises': fs.promises, path, os, url, util, crypto, zlib, vm, readline, assert, events: EventEmitter, stream: { Readable, Writable }, buffer: { Buffer }, process, child_process: { spawn, execFile, spawnSync, execFileSync, ChildProcess }, perf_hooks: { performance }, timers: bridge.clock, 'timers/promises': { setTimeout: (ms, v) => new Promise((r) => { setTimeout(() => r(v), ms); }) }, ws: WebSocketLine,
  worker_threads: { isMainThread: true, parentPort: null, workerData: null, Worker: class extends EventEmitter { constructor(file, o) { super(); const x = require('./worker').start(file, (o && o.workerData) || null, this); this.terminate = async () => x.stop(); } postMessage() {} unref() {} } },
};
module.exports = { modules, process, Buffer, fetch, bridge, hello, Readable, Writable, EventEmitter, buf, oneOf, pageFetch: real };
