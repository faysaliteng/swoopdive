'use strict';
/**
 * node tiny/test/lin/drive.js <program> <folder>: starts the Rust app with a data folder of its own and a made-up AI on this computer (as tiny/test/try.js does on the Mac), and the file INSIDE in its engine.
 * LINES: what the AI says, one command each; WAIT: how long it rests before each of them, in ms; LIMIT: after that it is ended.
 */
const { spawn } = require('child_process'); const fs = require('fs'); const os = require('os'); const path = require('path'); const http = require('http');
const LINES = (process.env.LINES || 'done Hello | I looked at the screen.').split('\\n'); const WAIT = Number(process.env.WAIT || 0); const SEND = (process.env.LINES_SEND || '').split('\\n'); let sent = 0; let asked = 0; let first = ''; const rest = (ms) => new Promise((r) => { setTimeout(r, ms); });
const server = http.createServer((req, res) => { let b = ''; req.on('data', (d) => { b += d; }); req.on('end', async () => {
  if (req.method !== 'POST') { res.writeHead(404); res.end(); return; } if (!asked) first = b; const l = /Send the message/.test(b) ? (sent++ ? SEND.slice(-1) : SEND) : asked++ && !process.env.WAIT ? LINES.slice(-1) : LINES; const part = (x) => `data: ${JSON.stringify(x)}\n\n`; res.writeHead(200, { 'content-type': 'text/event-stream' });
  for (const x of l) { if (WAIT) await rest(WAIT); if (res.destroyed) return; res.write(part({ choices: [{ index: 0, delta: { content: `${x}\n` }, finish_reason: null }] })); } res.write(part({ choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] })); res.end('data: [DONE]\n\n'); }); });
server.listen(0, '127.0.0.1', () => {
  const out = path.resolve(process.argv[3]); fs.mkdirSync(out, { recursive: true }); const data = process.env.DATA || fs.mkdtempSync(path.join(os.tmpdir(), 'swoopdive-lin-'));
  const env = { ...process.env, SWOOPDIVE_APP_TEST: process.env.INSIDE || path.join(__dirname, 'inside.js'), SWOOPDIVE_APP_DATA: data, AUTOBOT_HOME: path.join(data, 'autobot'), SHOTS: out, MADE_UP_AI: `http://127.0.0.1:${server.address().port}/v1`, BEGAN: String(Date.now()) };
  const log = fs.createWriteStream(path.join(out, 'app.txt')); const p = spawn(path.resolve(process.argv[2]), [], { env, stdio: ['ignore', 'pipe', 'pipe'] }); let part = ''; const said = (d) => { log.write(d); const l = (part + d).split('\n'); part = l.pop(); for (const x of l) if (!/^\s/.test(x)) console.log(x.slice(0, 700)); }; p.stdout.on('data', said); p.stderr.on('data', said);
  const late = setTimeout(() => { console.log('WRONG: too long, ended'); p.kill('SIGKILL'); }, Number(process.env.LIMIT || 90000));
  p.on('close', (code, signal) => { clearTimeout(late); let bad = code !== 0; try { const r = JSON.parse(fs.readFileSync(path.join(out, 'result.json'), 'utf8')); if (r.wrong && r.wrong.length) { bad = true; console.log(`WRONG: ${r.wrong.join('; ')}`); } } catch (_) { bad = true; console.log('WRONG: it wrote no result'); } console.log(`over: ${code} ${signal || ''}, the AI was asked ${asked} times, first with ${first.length} characters`); server.close(); server.closeAllConnections(); if (!process.env.DATA) fs.rmSync(data, { recursive: true, force: true }); process.exitCode = bad ? 1 : 0; });
});
