'use strict';
/**
 * The speech engine in a process of its own (Electron's utilityProcess): the app never waits for it, and its memory is
 * given back when it ends. Samples come in, text goes out; nothing is written to disk and nothing goes to a network.
 */
const { createEars, RATE } = require('./ears'); const { langOf, known, kin } = require('../../src/language'); const { strange, orEnglish } = require('./accent'); const { aloneStop, isPause } = require('./words'); const { circles, shouted, outOf, labelled, oneScript, meant, inLetters, doubtful, better, signs } = require('./one-script');
const port = process.parentPort; const say = (m) => port.postMessage(m);
const LANG = { en: 'English', de: 'German', fr: 'French', es: 'Spanish', it: 'Italian', pt: 'Portuguese', nl: 'Dutch', pl: 'Polish', ru: 'Russian', uk: 'Ukrainian', tr: 'Turkish', ar: 'Arabic', hi: 'Hindi', bn: 'Bengali', zh: 'Chinese', ja: 'Japanese', ko: 'Korean', sv: 'Swedish', da: 'Danish', fi: 'Finnish', cs: 'Czech', el: 'Greek', ro: 'Romanian', hu: 'Hungarian', id: 'Indonesian', vi: 'Vietnamese', th: 'Thai', fa: 'Persian', bg: 'Bulgarian', hr: 'Croatian', sk: 'Slovak', sl: 'Slovenian', lt: 'Lithuanian', lv: 'Latvian', et: 'Estonian', ca: 'Catalan', ms: 'Malay', fil: 'Filipino', mk: 'Macedonian', sr: 'Serbian', nb: 'Norwegian', no: 'Norwegian', yue: 'Cantonese' };
let ears = null; let language = ''; let code = ''; let home = ''; let elsewhere = false; let waiting = []; let early = 0; let writing = 0; // since when a sentence is being written down
let long = 0; let failed = 0; let took = 0; // ms of sound in that sentence; how many in a row could not be written down; samples that were really listened to: the app compares them with what it sent

/** Tells voices apart. Loaded only when it is to answer to one voice, or to learn it. */
let extractor = null;
function tellApart(file) { if (extractor || !file) return; const engine = require('sherpa-onnx-node'); extractor = new engine.SpeakerEmbeddingExtractor({ model: file, numThreads: 1, provider: 'cpu', debug: 0 }); }
function who(samples) { if (!extractor) return null; const s = extractor.createStream(); s.acceptWaveform({ sampleRate: RATE, samples }); s.inputFinished(); const v = extractor.compute(s, false); const n = Math.hypot(...v) || 1; return v.map((x) => x / n); }

/** Hears the user's own name by its sound. Loaded only when the app has such a name. */
let spotter = null; let spotted = ''; let parts = null; let stopper = null; // the one that hears "stop" is made when the first job begins
function hearStop() { if (!stopper && parts) { const p = parts; parts = null; try { stopper = require('./spotter').createStopper({ engine: require('sherpa-onnx-node'), ...p }); } catch (e) { say({ kind: 'error', text: `The part that hears a stop does not start: ${String((e && e.message) || e).split('\n')[0].slice(0, 160)}` }); } } return stopper; }
function hearName({ dir, name, tmp }) { if (dir && !stopper) parts = { dir, tmp }; if (spotted === (dir ? name : '')) return; spotted = ''; spotter = null; if (!dir || !name) return; spotter = require('./spotter').createSpotter({ engine: require('sherpa-onnx-node'), dir, name, tmp }); spotted = name; }

async function load({ model, precise, vad, platform, lang, pieces, quick, home: was = '' }) {
  const t0 = Date.now(); const engine = require('sherpa-onnx-node'); language = precise ? LANG[lang] || '' : ''; code = lang || ''; home = was;
  const cpus = require('os').cpus().length; const numThreads = Math.max(1, Math.min(4, Math.floor(cpus / 2)));
  const recogniser = await engine.OfflineRecognizer.createAsync({ featConfig: { sampleRate: RATE, featureDim: 80 }, modelConfig: { ...model, numThreads, provider: 'cpu', debug: 0 }, decodingMethod: 'greedy_search' });
  const v = new engine.Vad({ sileroVad: { model: vad, threshold: 0.5, minSilenceDuration: 0.1, minSpeechDuration: 0.06, windowSize: 512, maxSpeechDuration: 3600 }, sampleRate: RATE, numThreads: 1, provider: 'cpu', debug: 0 }, 5);
  // `pieces`: the sound of the computer, written down as it goes on (hear.js), and nobody is spoken to.
  ears = (pieces ? require('./hear').createPieces : createEars)({
    platform, emit: say, who, spot: () => spotter, stopper: hearStop, ...(pieces && quick ? { breath: 0.4, least: 0.2, soon: 100, notes: require('./sounds').createSounds({ emit: say }) } : {}),
    vad: { accept: (s) => { v.acceptWaveform(s); while (!v.isEmpty()) v.pop(); return v.isDetected(); }, reset: () => v.reset() },
    write: async (samples) => { writing = Date.now(); long = Math.round((samples.length * 1000) / RATE); try {
      const once = async (l, x) => { const s = recogniser.createStream(); if (l) s.setOption('language', l); s.acceptWaveform({ sampleRate: RATE, samples: x }); const { text } = await recogniser.decodeAsync(s); const says = labelled(text); if (!says) return text;
        return says.text || l || says.name === 'None' ? says.text : once(LANG[home] || says.name, x); }; // only the name of a language and no sentence: it is heard once more as that one
      // It wrote in circles: the same sound comes once more a little later and softer, then without the language, and what is only a circle is nothing that anybody has said.
      const read = async (l) => { const t = await once(l, samples); if (!circles(t)) return oneScript(t, code); const one = pieces ? '' : shouted(t, (w) => aloneStop(w) || isPause(w)); if (one) return oneScript(one, code); const x = new Float32Array(samples.length + 2400); samples.forEach((v, i) => { x[i + 2400] = v * 0.8; }); const again = await once(l, x); return oneScript(outOf([t, again, ...(circles(again) && l ? [await once('', x)] : [])]), code); };
      let text = await read(elsewhere ? '' : language); failed = 0; if (pieces) return text;
      // Bengali in Hindi letters, or the other way round: it is read once more as what it was, and where the model cannot be told the language, the letters are changed.
      // The same for every other pair of near languages: whoever spoke Italian before does not speak Portuguese now, only because the sentence is short.
      if (!code && precise && !elsewhere && home && LANG[home]) { const is = langOf(text, ''); if (is && kin(is, home)) { const again = await read(LANG[home]).catch(() => ''); if (again && known(again, home) >= known(text, is)) text = again; } }
      if (!code && precise && !elsewhere) { const to = doubtful(text, home); if (to) { const again = await read(LANG[to]).catch(() => ''); if (again) text = better(text, again, to, home); } }
      if (!code && precise && !elsewhere && strange(text, home)) text = orEnglish(text, await read('English').catch(() => '')); // English with an accent
      const to = code && code !== 'bn' && code !== 'hi' ? '' : meant(text, code || home); if (to && (!code || code === to)) text = inLetters(text, to);
      if (!code && !elsewhere) { const n = signs(text); if (n.bn > 1 && n.bn > n.hi) home = 'bn'; else if (n.hi > 1 && n.hi > n.bn) home = 'hi'; else if (!n.bn && !n.hi) { const l = langOf(text, ''); if (l && known(text, l) > 1) home = l; } } return text;
    } catch (e) { failed++; throw e; } finally { writing = 0; } },
  });
  say({ kind: 'ready', ms: Date.now() - t0 }); const all = waiting; waiting = []; early = 0; all.forEach(on);
}
function on(m) {
  if (m instanceof Float32Array) { if (ears.hear(m) !== false) took += m.length; } else if (typeof ears[m.op] === 'function') ears[m.op](...(m.args || []));
}
port.on('message', ({ data: m }) => {
  if (m && m.op === 'load') { load(m).catch((e) => { say({ kind: 'broken', text: String((e && e.message) || e).split('\n')[0].slice(0, 200) }); }); return; }
  if (m && m.op === 'who') { try { tellApart(m.file); } catch (e) { say({ kind: 'error', text: `The part that tells voices apart does not start: ${String((e && e.message) || e).split('\n')[0].slice(0, 160)}` }); } return; }
  if (m && m.op === 'spot') { try { hearName(m); } catch (e) { say({ kind: 'error', text: `The part that hears the name does not start: ${String((e && e.message) || e).split('\n')[0].slice(0, 160)}` }); } return; }
  if (m && m.op === 'language') { language = m.precise ? LANG[m.lang] || '' : ''; code = m.lang || ''; return; }
  if (m && m.op === 'speaking') elsewhere = !!(m.args[0] != null && m.args[2] && m.args[2] !== code); // while it speaks another language than theirs, the model finds out by itself which one it hears: else it writes our English in Bengali words, and those look like theirs
  if (m && m.op === 'alive') { say({ kind: 'alive', busy: writing ? Date.now() - writing : 0, long: writing ? long : 0, failed, sent: m.sent, took }); if (ears) hearStop(); return; } // the part that knows a stop by its sound is there before the first job: loading it while somebody says "stop" took a second on a slow computer
  // What is said while the model still loads is kept, a minute of it at most.
  if (!ears) { if (m instanceof Float32Array) { early += m.length; if (early > 60 * RATE) return; } waiting.push(m); return; }
  try { on(m); } catch (e) { say({ kind: 'error', text: String((e && e.message) || e).slice(0, 200) }); }
});
