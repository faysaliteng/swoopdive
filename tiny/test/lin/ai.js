#!/usr/bin/env node
'use strict';
/**
 * A made-up AI on this computer, for the packed app: node ai.js <file for its port> [file for what it is asked]. "again and again" in the job gets line after line, slowly; every other job is done at once.
 * As long as <file for its port>.say is there, its lines are the answer to every job. The little test that a service gets before it is saved is passed as a model without eyes and without functions.
 */
const http = require('http'); const fs = require('fs'); const [,, place, book] = process.argv; const rest = (ms) => new Promise((r) => { setTimeout(r, ms); }); const QUICK = ['click Count up', 'click Count up', 'click A word', 'type Pelican', 'click Keep it', 'done Kept: Pelican | It is kept.']; const SLOW = [...Array(40).fill('click Count up'), 'done Counted | It is counted.']; const asked = new Map();
const trial = (b) => (b.includes('Which color is this picture') ? 'unknown' : b.includes('What is the capital of France') ? 'Paris' : b.includes('Which pass word stands in the middle') ? (/The pass word is \\"(\w+)\\"/.exec(b) || [])[1] || 'none' : '');
http.createServer((q, a) => { let b = ''; q.on('data', (d) => { b += d; }); q.on('end', async () => {
  if (q.method !== 'POST') { a.writeHead(404); a.end(); return; } if (book) fs.appendFileSync(book, `${b}\n`); const part = (x) => `data: ${JSON.stringify(x)}\n\n`; const key = q.headers.authorization || ''; let said = ''; try { said = fs.readFileSync(`${place}.say`, 'utf8').trim(); } catch (_) { /* its own answers */ }
  const slow = b.includes('Count up again and again'); /* the quick job always comes first, and a later one quotes it */ const given = trial(b) || said; const n = given ? 0 : asked.get(slow) || 0; if (!given) asked.set(slow, n + 1); console.log(`${Date.now()} asked, ${given ? `answer: ${given.slice(0, 60)}` : slow ? 'slow' : 'quick'}, ${b.length} characters, key: ${key}`);
  const lines = given ? given.split('\n') : slow ? SLOW : n % 2 ? QUICK.slice(-1) : QUICK; a.writeHead(200, { 'content-type': 'text/event-stream' }); a.on('close', () => { if (!a.writableEnded) console.log(`${Date.now()} hung up`); }); // written down at the moment itself, not at the next line
  for (const x of lines) { if (slow && !given) await rest(500); if (a.destroyed) return; a.write(part({ choices: [{ index: 0, delta: { content: `${x}\n` }, finish_reason: null }] })); } a.write(part({ choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] })); a.end('data: [DONE]\n\n'); }); }).listen(0, '127.0.0.1', function up() { fs.writeFileSync(place, String(this.address().port)); });
