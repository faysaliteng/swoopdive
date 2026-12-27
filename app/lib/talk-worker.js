'use strict';
/** The natural voices in a process of their own: text comes in, sound goes out. Nothing is written to disk and nothing goes to a network. */
const port = process.parentPort; let tts = null; let from = 0; let chain = Promise.resolve();
const broken = (e) => port.postMessage({ kind: 'broken', text: String((e && e.message) || e).split('\n')[0].slice(0, 200) });
async function load({ model }) {
  const engine = require('sherpa-onnx-node'); const cpus = require('os').cpus().length;
  tts = await engine.OfflineTts.createAsync({ model: { ...model, numThreads: Math.max(1, Math.min(4, Math.floor(cpus / 2))), provider: 'cpu', debug: 0 }, maxNumSentences: 1 });
}
/** More rounds sound more natural, up to eight. The others have the time while the first piece is heard; that one gets as many as this computer makes in half a second or so, and never fewer than five. */
let cost = 0; // ms for one round of one letter, on this computer
const rounds = (text) => (cost ? Math.max(5, Math.min(8, Math.floor(650 / (cost * Math.max(12, text.length))))) : 6);
async function say({ id, pieces, lang, sid, speed, style }) {
  for (let i = 0; i < pieces.length; i++) {
    if (id < from) return; const numSteps = i ? 8 : rounds(pieces[i]); const t0 = Date.now(); const a = await tts.generateAsync({ text: pieces[i], sid, speed, enableExternalBuffer: false, generationConfig: { sid, speed, numSteps, extra: { lang, ...style } } }); const now = (Date.now() - t0) / (numSteps * Math.max(12, pieces[i].length)); cost = cost ? cost * 0.6 + now * 0.4 : now; if (id < from) return;
    port.postMessage({ kind: 'sound', id, samples: a.samples, rate: a.sampleRate, last: i === pieces.length - 1 });
  }
}
port.on('message', ({ data: m }) => {
  if (m.op === 'load') chain = chain.then(() => load(m)).catch(broken); else if (m.op === 'hush') from = m.from; else if (m.op === 'say') chain = chain.then(() => say(m)).catch(broken);
});
