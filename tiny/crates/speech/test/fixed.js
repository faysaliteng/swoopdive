'use strict';
/**
 * Do two workers, or two builds of the speech library, write the same? The same samples while the key is held, one block after the other, and the next one only when nothing is being written down any more: a sentence is looked at
 * while it goes on, and what is seen depends on the moment of the look, so that at full speed even one worker is not always the same as itself (ALL=1 feeds that way).
 * How often it is looked at depends on how long the last look took. STEADY=1, with the example `steady` as SPEECH_BIN, takes that away too: then every difference is a real one.
 *   node test/fixed.js <quick|precise> <a> <b> …recordings       a, b: js (today's worker), rust, or a folder with another speech library for the one in Rust. The first two letters of a recording are its language, for "precise".
 * The precise model is not quite the same each time, not even with itself: compare `rust rust` before you blame anything.
 */
const path = require('path'); const { execFileSync } = require('child_process'); const { open } = require('./worker'); const { wav, load } = require('./sounds'); const [model, a, b, ...files] = process.argv.slice(2);
/** Seconds of the processor that a process has used. */
const used = (pid) => execFileSync('ps', ['-o', 'time=', '-p', String(pid)], { encoding: 'utf8' }).trim().split(':').reduce((n, x) => n * 60 + Number(x), 0);
async function run(kind) {
  const w = open(kind === 'js' ? 'js' : 'rust', 'voice', kind === 'js' || kind === 'rust' ? {} : { lib: kind }); const out = []; let looks = 0; w.on((m) => { if (m.kind === 'partial') looks++; }); const t0 = Date.now(); w.post(load(model)); await w.until((m) => m.kind === 'ready', 180000); const u0 = used(w.pid); const t1 = Date.now();
  for (const [i, f] of files.entries()) { if (model === 'precise') w.post({ op: 'language', precise: true, lang: path.basename(f).slice(0, 2) }); const s = wav(f); const over = w.until((m) => m.kind === 'final' && m.id === i, 180000); w.post({ op: 'begin', args: ['hold', i] }); for (let k = 0; k < s.length; k += 512) { w.post(s.slice(k, k + 512)); if (process.env.ALL !== '1') for (;;) { const m = w.until((x) => x.kind === 'alive', 180000); w.post({ op: 'alive', sent: 0 }); if (!(await m).busy) break; await new Promise((y) => { setTimeout(y, 5); }); } } w.post({ op: 'finish', args: [i] }); out.push((await over).text); }
  console.log(`${kind}: ready after ${((t1 - t0) / 1000).toFixed(1)} s with ${u0.toFixed(1)} s of the processor; then ${((Date.now() - t1) / 1000).toFixed(0)} s, ${(used(w.pid) - u0).toFixed(1)} s of the processor, ${looks} looks`); w.kill(); await w.exit; return out;
}
(async () => { const x = await run(a); const y = await run(b); let same = 0; files.forEach((f, i) => { if (x[i] === y[i]) { same++; if (process.env.SHOW) console.log(`same      ${path.basename(f)}: ${x[i]}`); } else console.log(`DIFFERENT ${path.basename(f)}\n   ${x[i]}\n   ${y[i]}`); }); console.log(`${model}, ${a} and ${b}: ${same} of ${files.length} the same`); })().catch((e) => { console.error(e.message); process.exit(1); });
