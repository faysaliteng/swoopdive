'use strict';
/**
 * The whole way of the voice on a computer that has nothing yet: the speech library and the models of the release are fetched from where the app fetches them, the natural voice says two sentences, and the part that
 * listens writes down what it said. Nothing is played and no microphone is asked: the sound goes from one part to the other as numbers.
 * SPEECH_APP: the built example `app`; SPEECH_ROUND: a folder for the models (about 700 MB; what is there already is not fetched again).
 */
const { test, after } = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const path = require('path'); const { spawn } = require('child_process'); const { unpacker } = require('./worker'); const S = require('./sounds');
const APP = process.env.SPEECH_APP && path.resolve(process.env.SPEECH_APP); const DIR = process.env.SPEECH_ROUND && path.resolve(process.env.SPEECH_ROUND); const js = path.join(__dirname, '..', '..', '..', 'js'); const open = new Set(); after(() => { for (const x of open) x(); });
/** Bytes behind the JSON, as tiny/js/bridge.js does it. */
function frame(head, bytes = Buffer.alloc(0)) { const j = Buffer.from(JSON.stringify(head)); const h = Buffer.alloc(8); h.writeUInt32LE(4 + j.length + bytes.length); h.writeUInt32LE(j.length, 4); return Buffer.concat([h, j, bytes]); }
function app() {
  const p = spawn(APP, [], { stdio: ['pipe', 'pipe', 'inherit'] }); const waits = new Map(); const ears = new Map(); let n = 0; const events = [];
  p.stdout.on('data', unpacker((m) => { if (m.e) { events.push(m.e); const f = ears.get(m.e.k); if (f) f(m.e); return; } const w = waits.get(m.n); waits.delete(m.n); if (m.error) w.no(Object.assign(new Error(m.error), { code: m.code })); else w.ok({ v: m.v }); }));
  const go = (op, a = {}, b) => new Promise((ok, no) => { waits.set(++n, { ok, no }); p.stdin.write(frame({ n, op: op.replace(/^speech\./, ''), a }, b)); }); const close = () => { open.delete(close); p.stdin.end(); p.kill('SIGKILL'); }; open.add(close);
  return { go, on: (k, f) => ears.set(k, f), events, close, process: p, exit: new Promise((r) => p.on('exit', r)) };
}
/** The adapter in tiny/js/speech.js, with this process in the place of the bridge. */
async function models(a, dir, more) {
  let has = (await a.go('speech.library', { dir })).v; a.on('speech-get', () => {}); const bridge = { on: (k, f) => a.on(k, async (e) => { if (e.over) has = (await a.go('speech.library', { dir })).v; f(e); }), go: a.go, now: () => ({ v: has }) };
  const at = require.resolve(path.join(js, 'speech.js')); delete require.cache[at]; const b = path.join(js, 'bridge.js'); const M = require('module'); const old = M._resolveFilename; M._resolveFilename = function f(r, ...x) { return r === './bridge' ? b : old.call(this, r, ...x); }; require.cache[b] = { id: b, filename: b, loaded: true, exports: bridge };
  try { return require(at)(require(path.join(js, '..', '..', 'app', 'lib', 'models.js'))).createModels({ dir, fetch, ...more }); } finally { M._resolveFilename = old; delete require.cache[b]; }
}
/** Another number of samples a second, by straight lines between them: good enough for speech, which has little above 8000. */
const to16 = (x, rate) => { const n = Math.floor((x.length * 16000) / rate); const y = new Float32Array(n); for (let i = 0; i < n; i++) { const p = (i * rate) / 16000; const k = Math.floor(p); y[i] = x[k] + ((x[k + 1] ?? x[k]) - x[k]) * (p - k); } return y; };
const plain = (t) => t.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').trim(); const SAID = ['Please open the calendar and write down the meeting on Monday.', 'Then send the new pictures to my sister.'];

test('from nothing to a sentence that was said and written down', { skip: !(APP && DIR) && 'SPEECH_APP and SPEECH_ROUND', timeout: 1500000 }, async () => {
  fs.mkdirSync(DIR, { recursive: true }); const a = app(); const m = await models(a, DIR); const t0 = Date.now(); for (const id of ['talk', 'quick']) { await m.get(id); assert.ok(m.has(id), id); } console.log(`${process.platform} ${process.arch}: library and models there after ${Math.round((Date.now() - t0) / 1000)} s`);
  const got = []; const waits = new Set(); a.on('speech', (e) => { got.push(e); for (const w of waits) w(e); }); const until = (id, f, ms) => new Promise((y, n) => { const late = setTimeout(() => n(new Error(`nothing within ${ms} ms; came: ${JSON.stringify(got.map((e) => ({ ...e, m: e.m && { ...e.m, samples: undefined } }))).slice(-600)}`)), ms); const w = (e) => { if (e.id !== id) return; if (e.over || (e.m && e.m.kind === 'broken')) { clearTimeout(late); n(new Error(`it ended: ${JSON.stringify(e).slice(0, 600)}`)); } else if (e.m && f(e.m)) { clearTimeout(late); waits.delete(w); y(e.m); } }; waits.add(w); });
  await a.go('speech.start', { id: 1, what: 'mouth' }); await a.go('speech.post', { id: 1, m: { op: 'load', model: m.config('talk') } }); const sound = []; let t = Date.now();
  for (const [i, s] of SAID.entries()) { const last = until(1, (x) => { if (x.kind !== 'sound' || x.id !== i) return false; sound[i] = x; return x.last; }, 180000); await a.go('speech.post', { id: 1, m: { op: 'say', id: i, pieces: [s], lang: 'en', sid: 0, speed: 1.05 } }); await last; } const spoken = Date.now() - t;
  assert.ok(sound.every((x) => x.samples && x.samples.length > x.rate), 'each sentence is longer than a second'); await a.go('speech.start', { id: 2, what: 'ears' }); const ready = until(2, (x) => x.kind === 'ready', 180000); await a.go('speech.post', { id: 2, m: { op: 'load', model: m.config('quick', ''), precise: false, vad: m.vadFile, platform: process.platform, lang: '' } }); await ready;
  const wrote = []; t = Date.now(); for (const [i, x] of sound.entries()) {
    const s = to16(x.samples, x.rate); const all = S.room(s.length + 48000); s.forEach((v, k) => { all[k + 8000] += v; }); const end = until(2, (y) => y.kind === 'final' && y.id === i, 180000); await a.go('speech.post', { id: 2, m: { op: 'begin', args: ['tap', i] } });
    for (let k = 0; k + 512 <= all.length; k += 512) { const part = all.slice(k, k + 512); await a.go('speech.post', { id: 2, m: { $bin: ['f32', 0, 2048] } }, Buffer.from(part.buffer)); if (k % 4096 === 0) await new Promise((r) => setTimeout(r, 60)); } wrote.push((await end).text);
  }
  console.log(`${process.platform} ${process.arch}: said in ${spoken} ms, written down in ${Date.now() - t} ms: ${wrote.join(' | ')}`); assert.deepStrictEqual(wrote.map(plain), SAID.map(plain)); a.close();
});
