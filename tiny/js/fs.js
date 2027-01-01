'use strict';
/** Node's `fs` over the bridge, as far as the engine uses it. Mistakes look like Node's: `code`, `syscall`, `path` and the words. */
module.exports = ({ bridge, Buffer, path, Readable, setTimeout }) => {
  const WORDS = { ENOENT: 'no such file or directory', EACCES: 'permission denied', EPERM: 'operation not permitted', EEXIST: 'file already exists', ENOTDIR: 'not a directory', EISDIR: 'illegal operation on a directory', ENOTEMPTY: 'directory not empty', EROFS: 'read-only file system', ENOSPC: 'no space left on device', EBADF: 'bad file descriptor', EINVAL: 'invalid argument', EXDEV: 'cross-device link not permitted', EBUSY: 'resource busy or locked' };
  const NO = { ENOENT: -2, EACCES: -13, EPERM: -1, EEXIST: -17, ENOTDIR: -20, EISDIR: -21, ENOTEMPTY: -66, EROFS: -30, ENOSPC: -28, EBADF: -9, EINVAL: -22 };
  const named = (e, call, p, to) => { if (!e || !e.code) return e; const m = `${e.code}: ${WORDS[e.code] || e.message}, ${call}${p !== undefined ? ` '${p}'` : ''}${to !== undefined ? ` -> '${to}'` : ''}`; const x = new Error(m); x.code = e.code; x.errno = NO[e.code] || -5; x.syscall = call; if (p !== undefined) x.path = p; if (to !== undefined) x.dest = to; return x; };
  const str = (p) => { if (p && typeof p === 'object' && typeof p.href === 'string') return decodeURIComponent(p.pathname); if (Buffer.isBuffer(p)) return p.toString(); if (typeof p !== 'string') throw Object.assign(new TypeError(`The "path" argument must be of type string. Received ${p === null ? 'null' : typeof p}`), { code: 'ERR_INVALID_ARG_TYPE' }); if (p.includes('\0')) throw Object.assign(new TypeError('The argument \'path\' must be a string without null bytes.'), { code: 'ERR_INVALID_ARG_VALUE' }); return path.isAbsolute(p) ? p : path.resolve(p); };
  const mode = (m) => (typeof m === 'string' ? parseInt(m, 8) : m); const opts = (o) => (typeof o === 'string' ? { encoding: o } : o || {});
  const bytes = (d, e) => (typeof d === 'string' ? (!e || /^utf-?8$/i.test(e) ? bridge.enc.encode(d) : Buffer.from(d, e)) : ArrayBuffer.isView(d) ? new Uint8Array(d.buffer, d.byteOffset, d.byteLength) : bridge.enc.encode(String(d)));
  const buf = (b) => Buffer.from(b.buffer, b.byteOffset, b.byteLength); const out = (b, o) => { const e = opts(o).encoding; return e ? (/^utf-?8$/i.test(e) ? bridge.dec.decode(b) : buf(b).toString(e)) : buf(b); };
  class Stats {
    constructor(v) { Object.assign(this, v); delete this.k; Object.defineProperty(this, 'k', { value: v.k, enumerable: false }); for (const t of ['mtime', 'atime', 'ctime', 'birthtime']) this[t] = new Date(this[`${t}Ms`]); }
    isFile() { return this.k === 'f'; } isDirectory() { return this.k === 'd'; } isSymbolicLink() { return this.k === 'l'; } isFIFO() { return false; } isSocket() { return false; } isBlockDevice() { return false; } isCharacterDevice() { return false; }
  }
  const entry = (dir, [name, k]) => ({ name, parentPath: dir, path: dir, isFile: () => k === 'f', isDirectory: () => k === 'd', isSymbolicLink: () => k === 'l' });
  /** name: [message for Rust, words of the call, what it is asked with, what comes out] */
  const table = {
    stat: ['stat', (p) => ({ p: str(p) }), (r) => new Stats(r.v)], lstat: ['lstat', (p) => ({ p: str(p) }), (r) => new Stats(r.v)],
    readFile: ['read', (p) => ({ p: str(p) }), (r, p, o) => out(r.body, o)], readdir: ['readdir', (p) => ({ p: str(p) }), (r, p, o) => (opts(o).withFileTypes ? r.v.map((x) => entry(str(p), x)) : r.v.map((x) => x[0]))],
    writeFile: ['write', (p, d, o) => ({ p: str(p), flag: opts(o).flag, mode: mode(opts(o).mode), flush: !!opts(o).flush }), () => undefined, (p, d, o) => bytes(d, opts(o).encoding)],
    appendFile: ['write', (p, d, o) => ({ p: str(p), flag: opts(o).flag || 'a', mode: mode(opts(o).mode) }), () => undefined, (p, d, o) => bytes(d, opts(o).encoding)],
    mkdir: ['mkdir', (p, o) => ({ p: str(p), deep: !!(o && o.recursive), mode: mode(o && typeof o === 'object' ? o.mode : o) }), () => undefined], mkdtemp: ['mkdtemp', (p) => ({ p: str(p.replace(/[\\/]+$/, (m) => m)) + (/[\\/]$/.test(p) ? path.sep : '') }), (r) => r.v],
    rm: ['rm', (p, o) => ({ p: str(p), deep: !!(o && o.recursive), force: !!(o && o.force) }), () => undefined], rmdir: ['rmdir', (p) => ({ p: str(p) }), () => undefined], unlink: ['unlink', (p) => ({ p: str(p) }), () => undefined],
    rename: ['rename', (p, to) => ({ p: str(p), to: str(to) }), () => undefined], copyFile: ['copy', (p, to, m) => ({ p: str(p), to: str(to), excl: !!(m & 1) }), () => undefined], cp: ['cp', (p, to) => ({ p: str(p), to: str(to) }), () => undefined],
    realpath: ['realpath', (p) => ({ p: str(p) }), (r) => r.v], access: ['access', (p, m) => ({ p: str(p), mode: m || 0 }), () => undefined], chmod: ['chmod', (p, m) => ({ p: str(p), mode: mode(m) }), () => undefined],
    utimes: ['utimes', (p, a, m) => ({ p: str(p), atime: Number(a) > 1e11 ? Number(a) / 1000 : Number(a), mtime: Number(m) > 1e11 ? Number(m) / 1000 : Number(m) }), () => undefined], statfs: ['statfs', (p) => ({ p: str(p) }), (r) => r.v], symlink: ['symlink', (p, to) => ({ p, to: str(to) }), () => undefined], readlink: ['readlink', (p) => ({ p: str(p) }), (r) => r.v],
    open: ['open', (p, f, m) => ({ p: str(p), flag: f || 'r', mode: mode(m) }), (r) => r.v], close: ['close', (fd) => ({ fd }), () => undefined], fstat: ['fstat', (fd) => ({ fd }), (r) => new Stats(r.v)], fsync: ['sync', (fd) => ({ fd }), () => undefined], truncate: ['cut', (p, len) => ({ p: str(p), len: len || 0 }), () => undefined], ftruncate: ['truncate', (fd, len) => ({ fd, len: len || 0 }), () => undefined],
  };
  const SAY = { read: 'open', write: 'open', readdir: 'scandir', copy: 'copyfile', cut: 'open' }; const two = new Set(['rename', 'copy', 'cp', 'symlink']);
  const fs = { constants: { F_OK: 0, R_OK: 4, W_OK: 2, X_OK: 1, COPYFILE_EXCL: 1, COPYFILE_FICLONE: 2 }, Stats }; const promises = {};
  for (const [name, [op, ask, give, body]] of Object.entries(table)) {
    const wrong = (e, a) => (typeof a[0] === 'string' ? named(e, SAY[op] || op, a[0], two.has(op) ? a[1] : undefined) : named(e, SAY[op] || op));
    fs[`${name}Sync`] = (...a) => { const q = ask(...a); if (name === 'statSync' && a[1] && a[1].throwIfNoEntry === false) return fs.existsSync(a[0]) ? give(bridge.now('fs.stat', q), ...a) : undefined; try { return give(bridge.now(`fs.${op}`, q, body ? body(...a) : undefined), ...a); } catch (e) { throw wrong(e, a); } };
    promises[name] = async (...a) => { const q = ask(...a); try { return give(await bridge.go(`fs.${op}`, q, body ? body(...a) : undefined), ...a); } catch (e) { throw wrong(e, a); } };
    fs[name] = (...a) => { const f = a.pop(); promises[name](...a).then((r) => f(null, r), (e) => f(e)); };
  }
  fs.existsSync = (p) => { try { return bridge.now('fs.exists', { p: str(p) }).v; } catch (_) { return false; } }; fs.realpathSync.native = fs.realpathSync;
  fs.sizesSync = (all) => bridge.now('fs.sizes', { all }).v; // src/first-file.js: how large each of these files is, with one question
  fs.firstFileSync = (all) => bridge.now('fs.first', { all }).v; // src/first-file.js: of many files the first that is there, with one question
  const place = (b, off, len, at) => { if (off && typeof off === 'object') ({ offset: off, length: len, position: at } = off); const o = off || 0; return [b, o, len == null ? b.byteLength - o : len, at]; };
  const put = (b, off, body) => { new Uint8Array(b.buffer, b.byteOffset, b.byteLength).set(body, off); return body.length; };
  fs.readSync = (fd, ...r) => { const [b, o, n, at] = place(...r); return put(b, o, bridge.now('fs.pread', { fd, len: n, at: at == null ? undefined : at }).body); };
  const wants = (d, off, len, at) => { if (typeof d === 'string') return [bridge.enc.encode(d), typeof off === 'number' ? off : undefined]; const [b, o, n, p] = place(d, off, len, at); return [new Uint8Array(b.buffer, b.byteOffset + o, n), p]; };
  fs.writeSync = (fd, ...r) => { const [b, at] = wants(...r); return bridge.now('fs.pwrite', { fd, at: at == null ? undefined : at }, b).v; };
  class FileHandle {
    constructor(fd) { this.fd = fd; }
    async read(...r) { let q = r; if (r[0] && !ArrayBuffer.isView(r[0])) { const o = r[0]; q = [o.buffer || Buffer.alloc(16384), o.offset, o.length, o.position]; } const [b, o, n, at] = place(...q); const x = await bridge.go('fs.pread', { fd: this.fd, len: n, at: at == null ? undefined : at }); return { bytesRead: put(b, o, x.body), buffer: b }; }
    async write(...r) { const [b, at] = wants(...r); const x = await bridge.go('fs.pwrite', { fd: this.fd, at: at == null ? undefined : at }, b); return { bytesWritten: x.v, buffer: r[0] }; }
    async writeFile(d) { await this.write(d); } async appendFile(d) { await this.write(d); } async stat() { return promises.fstat(this.fd); } async sync() { return promises.fsync(this.fd); } async datasync() { return promises.fsync(this.fd); } async truncate(n) { return promises.ftruncate(this.fd, n); }
    async readFile(o) { const s = await this.stat(); const b = Buffer.alloc(s.size); await this.read(b, 0, b.length, 0); return out(b, o); } async close() { const fd = this.fd; this.fd = -1; if (fd >= 0) await promises.close(fd); } async [Symbol.asyncDispose]() { return this.close(); }
  }
  const openAt = promises.open; promises.open = async (...a) => new FileHandle(await openAt(...a)); promises.constants = fs.constants; fs.promises = promises; delete promises.close; delete promises.fstat; delete promises.fsync; const closing = async (fd) => { try { await bridge.go('fs.close', { fd }); } catch (e) { throw named(e, 'close'); } }; const table2 = { fstat: async (fd) => new Stats((await bridge.go('fs.fstat', { fd })).v), fsync: async (fd) => { await bridge.go('fs.sync', { fd }); } };
  promises.close = closing; Object.assign(promises, table2);
  fs.createReadStream = (p, o = {}) => {
    const s = new Readable(); const q = opts(o); if (q.encoding) s.setEncoding(q.encoding);
    (async () => { let h = null; try { h = await promises.open(p, 'r'); let at = q.start || 0; const end = q.end == null ? Infinity : q.end + 1; while (at < end && !s.destroyed) { const r = await bridge.go('fs.pread', { fd: h.fd, len: Math.min(1 << 18, end - at), at }); if (!r.body.length) break; at += r.body.length; await s.push(buf(r.body)); } await h.close(); h = null; s.push(null); } catch (e) { if (h) h.close().catch(() => {}); s.destroy(e); } })(); return s;
  };
  fs.watch = () => { throw Object.assign(new Error('fs.watch is not there'), { code: 'ENOSYS' }); };
  return fs;
};
