'use strict';
/**
 * The same samples, all at once while the key is held, so that what is written down does not depend on how fast the computer is: do two workers, or two builds of the speech library, write the same?
 *   node test/fixed.js <quick|precise> <a> <b> …recordings       a, b: js (today's worker), rust, or a folder with another speech library for the one in Rust. The first two letters of a recording are its language, for "precise".
 * The precise model is not quite the same each time, not even with itself: compare `rust rust` before you blame anything.
 */
const path = require('path'); const { open } = require('./worker'); const { wav, load } = require('./sounds'); const [model, a, b, ...files] = process.argv.slice(2);
async function run(kind) {
  const w = open(kind === 'js' ? 'js' : 'rust', 'voice', kind === 'js' || kind === 'rust' ? {} : { lib: kind }); const out = []; w.post(load(model)); await w.until((m) => m.kind === 'ready', 180000);
  for (const [i, f] of files.entries()) { if (model === 'precise') w.post({ op: 'language', precise: true, lang: path.basename(f).slice(0, 2) }); const s = wav(f); const over = w.until((m) => m.kind === 'final' && m.id === i, 180000); w.post({ op: 'begin', args: ['hold', i] }); for (let k = 0; k < s.length; k += 512) w.post(s.slice(k, k + 512)); w.post({ op: 'finish', args: [i] }); out.push((await over).text); }
  w.kill(); await w.exit; return out;
}
(async () => { const x = await run(a); const y = await run(b); let same = 0; files.forEach((f, i) => { if (x[i] === y[i]) { same++; if (process.env.SHOW) console.log(`same      ${path.basename(f)}: ${x[i]}`); } else console.log(`DIFFERENT ${path.basename(f)}\n   ${x[i]}\n   ${y[i]}`); }); console.log(`${model}, ${a} and ${b}: ${same} of ${files.length} the same`); })().catch((e) => { console.error(e.message); process.exit(1); });
