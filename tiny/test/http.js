'use strict';
/**
 * Stands for Node's `http.createServer` in the page tests (test/helpers/window-app.js), only from source: the app itself never serves anything, so its stand-ins have no server.
 * The server is a Node beside the app, on 127.0.0.1; what it is asked comes in as lines of JSON, and the test answers in here. So the app's own requests go over the network of this computer, as they would to a real AI.
 */
const OUTSIDE = `const open = new Map(); let n = 0; const say = (m) => process.stdout.write(JSON.stringify(m) + '\\n');
const s = require('http').createServer((q, a) => { const id = ++n; open.set(id, a); let b = ''; q.setEncoding('utf8'); q.on('data', (d) => { b += d; }); q.on('end', () => say({ id, method: q.method, url: q.url, headers: q.headers, body: b })); a.on('close', () => { open.delete(id); say({ id, gone: true }); }); });
s.listen(Number(process.argv[1]) || 0, '127.0.0.1', () => say({ port: s.address().port })); let t = ''; process.stdin.setEncoding('utf8'); process.stdin.on('end', () => process.exit(0));
process.stdin.on('data', (d) => { t += d; const l = t.split('\\n'); t = l.pop(); for (const x of l) { const m = JSON.parse(x); const a = open.get(m.id); if (!a) continue; if (m.head) a.writeHead(m.head, m.headers); if (m.text !== undefined) a.write(m.text); if (m.end) a.end(); if (m.kill) a.destroy(); } });`;
const { spawn } = require('child_process'); const { EventEmitter } = require('events'); // the test takes `spawn` away later, so it is kept now
exports.createServer = (on) => {
  const s = new EventEmitter(); let p = null; let port = 0; const open = new Map(); const say = (m) => { if (p) p.stdin.write(`${JSON.stringify(m)}\n`); };
  s.listen = (want, _host, then) => {
    p = spawn('node', ['-e', OUTSIDE, String(want || 0)], { stdio: ['pipe', 'pipe', 'inherit'] }); p.on('error', (e) => s.emit('error', e)); let t = ''; p.stdout.setEncoding('utf8');
    p.stdout.on('data', (d) => { t += d; const l = t.split('\n'); t = l.pop(); for (const x of l) { const m = JSON.parse(x); if (m.port) { port = m.port; if (then) then(); s.emit('listening'); continue; } if (m.gone) { const a = open.get(m.id); open.delete(m.id); if (a) a.emit('close'); continue; }
      const q = Object.assign(new EventEmitter(), { method: m.method, url: m.url, headers: m.headers, setEncoding() {} }); const a = Object.assign(new EventEmitter(), { headersSent: false, writeHead(c, h) { a.headersSent = true; say({ id: m.id, head: c, headers: h || {} }); return a; }, write(x2) { say({ id: m.id, text: String(x2) }); return true; }, end(x2) { say({ id: m.id, ...(x2 === undefined ? {} : { text: String(x2) }), end: true }); return a; }, destroy() { say({ id: m.id, kill: true }); } });
      open.set(m.id, a); on(q, a); q.emit('data', m.body); q.emit('end'); } }); return s;
  };
  s.address = () => ({ address: '127.0.0.1', family: 'IPv4', port }); s.close = (f) => { const x = p; p = null; if (x) x.stdin.end(); if (f) queueMicrotask(f); return s; }; return s;
};
