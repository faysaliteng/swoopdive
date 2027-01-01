'use strict';
/**
 * The room in which app/lib/voice-worker.js and app/lib/talk-worker.js run here, unchanged: what they ask of Node and of the package sherpa-onnx-node, and no more.
 * `native` is Rust (src/worker.rs). Of each engine there is one at a time, of those that wait for a word one for each word, so nothing has to be collected: a new one takes the place of the old. Such a one has two streams: the one that runs on with the
 * microphone, and `aside`, in which the last moments are looked at once more.
 */
(function host(native, files, compile) {
  const waits = new Map(); let hears = null; const kept = new Map(); // jobs that run; who gets the messages; what would have been written to a file
  const job = (kind, what, samples) => new Promise((ok, no) => { waits.set(native.job(kind, JSON.stringify(what), samples), { ok, no }); });

  /** A stream of the recogniser is only what has to be written down: the library sees it all at once, in the job. */
  class OfflineRecognizer {
    static async createAsync(config) { await job('recogniser', config); return new OfflineRecognizer(); }
    createStream() { return { samples: null, options: {}, acceptWaveform(o) { this.samples = o.samples; }, setOption(k, v) { this.options[k] = String(v); } }; }
    async decodeAsync(s) { return { text: (await job('decode', s.options, s.samples)).text }; }
  }
  class Vad {
    constructor(config, seconds) { native.vad(JSON.stringify(config), seconds); }
    acceptWaveform(s) { native.vadAccept(s); }
    isEmpty() { return native.vadEmpty(); }
    isDetected() { return native.vadDetected(); }
    pop() { native.vadPop(); }
    reset() { native.vadReset(); }
  }
  class KeywordSpotter {
    /** Its kind stands in the name of its list: "name-123.txt", "stop-123.txt". */
    constructor(config) { this.of = ((/([a-z]+)-[^/\\]*$/.exec(config.keywordsFile) || [])[1]) || 'name'; native.spotter(this.of, JSON.stringify(config), kept.get(config.keywordsFile) || ''); }
    createStream(aside = false) { const of = aside ? `${this.of}+` : this.of; native.spotterStream(of); return { of, acceptWaveform(o) { native.spotterAccept(of, o.samples); } }; }
    isReady(s) { return native.spotterReady(s.of); }
    decode(s) { native.spotterDecode(s.of); }
    getResult(s) { return JSON.parse(native.spotterResult(s.of)); }
  }
  class SpeakerEmbeddingExtractor {
    constructor(config) { native.voices(JSON.stringify(config)); }
    createStream() { return { samples: null, acceptWaveform(o) { this.samples = o.samples; }, inputFinished() {} }; }
    compute(s) { return native.voicesCompute(s.samples); }
  }
  class OfflineTts {
    static async createAsync(config) { await job('tts', config); return new OfflineTts(); }
    async generateAsync(o) { const r = await job('say', { text: o.text, ...o.generationConfig }); return { samples: r.samples, sampleRate: r.rate }; }
  }

  const port = { on(kind, f) { if (kind === 'message') hears = f; }, postMessage(m) { const { samples: s } = m; native.post(JSON.stringify(s ? { ...m, samples: { $bin: ['f32', 0, s.byteLength] } } : m), s); } };
  const process = { parentPort: port, platform: native.platform, pid: native.pid, env: {} };
  const flat = (p) => { const out = []; for (const x of p.split('/')) if (x === '..') out.pop(); else if (x && x !== '.') out.push(x); return `/${out.join('/')}`; };
  const system = {
    fs: { existsSync: (f) => f in files, readFileSync: (f) => native.read(f), writeFileSync: (f, text) => { kept.set(f, text); }, rmSync: (f) => { kept.delete(f); } },
    path: { join: (...p) => (p[0] === '/app/lib' ? flat(p.join('/')) : p.join('/')) },
    os: { cpus: () => Array.from({ length: native.cpus }) },
    worker_threads: { isMainThread: true }, rust: native,
  };
  const made = new Map();
  function load(name) {
    const had = made.get(name); if (had) return had.exports; const m = { exports: {} }; made.set(name, m); const dir = name.replace(/\/[^/]*$/, '');
    compile(name)(m.exports, (n) => need(n, dir), m, name, dir, process); return m.exports;
  }
  function need(n, dir) {
    if (system[n]) return system[n]; if (n === 'sherpa-onnx-node') { native.library(); return { OfflineRecognizer, Vad, KeywordSpotter, SpeakerEmbeddingExtractor, OfflineTts }; }
    const at = flat(n.startsWith('/') ? n : `${dir}/${n}`); for (const f of [at, `${at}.js`]) if (f in files) return load(f); throw new Error(`Cannot find module '${n}'`);
  }
  return {
    load,
    message(json, samples) { let m = JSON.parse(json); if (m && m.$bin) m = samples || new Float32Array(0); hears({ data: m }); if (m && m.op === 'spot' && !m.dir) native.spotterDrop('name'); },
    done(id, error, json, samples) { const w = waits.get(id); waits.delete(id); if (!w) return; if (error) w.no(new Error(error)); else w.ok({ ...JSON.parse(json), samples }); },
  };
})
