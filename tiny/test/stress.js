'use strict';
/** A program for the engine alone (`<program> tiny/test/stress.js`, unseen): many questions at once, waiting and not waiting, with timers, a program that writes and files in between. Every answer has to come, and the right one. */
const fs = require('fs'); const os = require('os'); const path = require('path'); const { spawn } = require('child_process'); const { app } = require('electron'); const ALL = Number(process.env.ROUNDS || 20000);
app.whenReady().then(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'swoopdive-stress-')); const t0 = Date.now(); let ticks = 0; let heard = 0; let wrong = 0; let waits = 0; let worst = 0; const every = setInterval(() => { ticks++; }, 5); const p = spawn('/bin/sh', ['-c', 'while :; do echo 0123456789; sleep 0.003; done']); p.stdout.on('data', (d) => { heard += d.length; });
  for (let i = 0; i < ALL; i++) {
    const f = path.join(dir, `f${i % 50}`); const s = `text ${i}`; const a = performance.now(); fs.writeFileSync(f, s); if (fs.readFileSync(f, 'utf8') !== s) wrong++; worst = Math.max(worst, performance.now() - a);
    if (i % 7 === 0) { waits++; fs.promises.readFile(f, 'utf8').then((t) => { if (!t.startsWith('text')) wrong++; waits--; }, () => { wrong++; waits--; }); } if (i % 50 === 0) await new Promise((r) => setTimeout(r, i % 3)); if (i % 1000 === 0) console.log(`round ${i}, ${Date.now() - t0} ms, ${ticks} ticks, ${heard} heard, worst ${worst.toFixed(1)} ms, ${wrong} wrong`);
  }
  while (waits) await new Promise((r) => setTimeout(r, 10)); clearInterval(every); p.kill(); fs.rmSync(dir, { recursive: true, force: true }); console.log(`all ${ALL} rounds in ${Date.now() - t0} ms, ${ticks} ticks, ${heard} heard, ${wrong} wrong`); app.exit(wrong ? 1 : 0);
});
