'use strict';
/**
 * One of the two workers, as a process: today's (JavaScript, with the package sherpa-onnx-node) or the one in Rust. Both take and give the same messages:
 * open('js' | 'rust', 'voice' | 'talk') → { post(message), on(f), exit: Promise, kill(), pid }
 * SPEECH_BIN: the program in Rust; SPEECH_LIB: the folder of the speech library; NODE: another program than this Node for today's worker.
 */
const path = require('path'); const { spawn, fork } = require('child_process');
const LIB = path.join(__dirname, '..', '..', '..', '..', 'app', 'lib'); const BIN = process.env.SPEECH_BIN; const HOME = process.env.SPEECH_LIB;

const bin = (s) => ({ $bin: ['f32', 0, s.byteLength] });
function pack(m) { const s = m instanceof Float32Array ? m : null; const j = Buffer.from(JSON.stringify(s ? bin(s) : m)); const b = s ? Buffer.from(s.buffer, s.byteOffset, s.byteLength) : Buffer.alloc(0); const h = Buffer.alloc(8); h.writeUInt32LE(4 + j.length + b.length); h.writeUInt32LE(j.length, 4); return Buffer.concat([h, j, b]); }
/** Takes bytes as they come and gives whole messages. */
function unpacker(give) { let have = Buffer.alloc(0); return (d) => { have = Buffer.concat([have, d]); while (have.length >= 4 && have.length >= 4 + have.readUInt32LE()) { const n = have.readUInt32LE(); const j = have.readUInt32LE(4); const m = JSON.parse(have.subarray(8, 8 + j)); const b = have.subarray(8 + j, 4 + n); for (const o of [m, m.e && m.e.m]) if (o && o.samples && o.samples.$bin) o.samples = new Float32Array(new Uint8Array(b).buffer); have = have.subarray(4 + n); give(m); } }; }
function open(kind, which, { lib = HOME, bin = BIN } = {}) {
  const hear = []; const give = (m) => { for (const f of hear) f(m); }; let p; let errors = '';
  if (kind === 'js') p = fork(path.join(__dirname, 'port.js'), [path.join(LIB, `${which}-worker.js`)], { serialization: 'advanced', silent: true, ...(process.env.NODE ? { execPath: process.env.NODE, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } } : {}) }).on('message', give);
  else { p = spawn(bin, [which, lib], { stdio: ['pipe', 'pipe', 'pipe'] }); p.stdout.on('data', unpacker(give)); p.stdin.on('error', () => {}); }
  p.setMaxListeners(0); p.stderr.on('data', (d) => { errors = (errors + d).slice(-4000); });
  return { post: (m) => { if (kind === 'js') { if (p.connected) p.send(m, () => {}); } else p.stdin.write(pack(m)); }, on: (f) => hear.push(f), exit: new Promise((r) => p.on('exit', (code, signal) => r({ code, signal, errors }))), kill: () => p.kill('SIGKILL'), pid: p.pid, process: p, until: (f, ms = 20000) => new Promise((y, n) => { const late = setTimeout(() => n(new Error(`waited ${ms} ms; ${errors.slice(-300)}`)), ms); hear.push((m) => { if (f(m)) { clearTimeout(late); y(m); } }); p.on('exit', (c, s) => { clearTimeout(late); n(new Error(`it ended: ${c} ${s} ${errors.slice(-600)}`)); }); }) };
}
module.exports = { open, pack, unpacker };
