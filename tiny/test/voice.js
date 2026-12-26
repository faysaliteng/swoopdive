'use strict';
/**
 * node tiny/test/voice.js <program> <folder with the speech models and the speech library>: one spoken order in and one spoken answer out, in the real app that nobody sees.
 * No microphone is opened and nothing is played: the order is a sound file of the system's own voice, given to the page where the microphone's samples would come out; the answer is taken where the page would play it.
 * Then the answer is given to the app as an order: what it writes down says whether the words were the right ones.
 */
const fs = require('fs'); const path = require('path'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const RATE = 16000; const ORDER = 'Hey SwoopDive. Look at my screen, please.'; const SAYS = 'I looked at the screen.';
const b64 = (f) => Buffer.from(f.buffer, f.byteOffset, f.byteLength).toString('base64'); const floats = (t) => { const b = Buffer.from(t, 'base64'); return new Float32Array(Uint8Array.from(b).buffer); };
if (process.env.SWOOPDIVE_APP_TEST !== __filename && require.main === module) outside(); else inside();

function outside() {
  const { spawn, execFileSync } = require('child_process'); const http = require('http'); const os = require('os'); const data = fs.mkdtempSync(path.join(os.tmpdir(), 'swoopdive-voice-')); const from = fs.realpathSync(process.argv[3]); fs.mkdirSync(path.join(data, 'voice')); for (const f of fs.readdirSync(from)) execFileSync('/bin/cp', ['-cRL', path.join(from, f), path.join(data, 'voice', f)]);
  const voices = execFileSync('/usr/bin/say', ['-v', '?'], { encoding: 'utf8' }).split('\n').map((l) => /^(.+?)\s+(en_(?:US|GB))\s/.exec(l)).filter(Boolean).map((m) => m[1]); execFileSync('/usr/bin/say', ['-v', ['Samantha', 'Alex', 'Daniel'].map((n) => voices.find((v) => v.startsWith(n))).find(Boolean) || voices[0], '-o', path.join(data, 'order.wav'), '--file-format=WAVE', '--data-format=LEI16@16000', ORDER]);
  const server = http.createServer((q, r) => { q.resume(); q.on('end', () => { if (q.method !== 'POST') { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': 'text/event-stream' }); r.end(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: `done Hello | ${SAYS}\n` }, finish_reason: 'stop' }] })}\n\ndata: [DONE]\n\n`); }); });
  server.listen(0, '127.0.0.1', () => {
    const p = spawn(path.resolve(process.argv[2]), [], { stdio: ['ignore', 'inherit', 'inherit'], env: { ...process.env, SWOOPDIVE_APP_TEST: __filename, SWOOPDIVE_UNSEEN: '1', SWOOPDIVE_LEAVES_CLIPBOARD: '1', SWOOPDIVE_APP_DATA: data, AUTOBOT_HOME: path.join(data, 'autobot'), MADE_UP_AI: `http://127.0.0.1:${server.address().port}/v1` } });
    const late = setTimeout(() => { console.log('too long, ended'); p.kill('SIGKILL'); }, 150000); p.on('close', (code) => { clearTimeout(late); server.close(); fs.rmSync(data, { recursive: true, force: true }); console.log(`over: ${code}`); process.exitCode = code === 0 ? 0 : 1; });
  });
}

function inside() {
  const told = []; exports.ears = (fork) => () => { const p = fork(); p.on('message', (m) => told.push(JSON.stringify(m).slice(0, 220))); return p; };
  exports.mic = () => {}; const base = require('./inside.js'); if (base.options) exports.options = base.options;
  exports.start = async ({ app, win, service, store, voice }) => {
    let code = 1; const t0 = Date.now(); const say = (k, v) => console.log(`${k}: ${JSON.stringify(v)}`); const log = []; const send = win.webContents.send.bind(win.webContents); win.webContents.send = (ch, e) => { if (ch === 'event' && e) log.push({ at: Date.now(), ...e }); return send(ch, e); };
    const since = async (from, f, ms) => { for (const end = Date.now() + ms; Date.now() < end;) { const e = log.slice(from).find(f); if (e) return e; await sleep(20); } return null; }; const js = (c) => win.webContents.executeJavaScript(c, true);
    try {
      // The page of the app: what is spoken goes in where the microphone's part gives its samples, 100 ms at a time and a little noise in between; what it would play is kept.
      await js(`(() => { const T = window.__test = { queue: [], last: 0, played: [] }; let next = Date.now(); const room = () => Float32Array.from({ length: 1600 }, () => (Math.random() - 0.5) * 0.0006);
        T.feed = setInterval(() => { while (next <= Date.now()) { next += 100; const p = T.queue.shift(); if (p && !T.queue.length) T.last = Date.now(); api.sound(p || room()); } }, 20);
        T.speak = (t) => { const b = atob(t); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); const s = new Float32Array(u.buffer); for (let i = 0; i < s.length; i += 1600) { const p = room(); s.subarray(i, i + 1600).forEach((v, k) => { p[k] += v; }); T.queue.push(p); } };
        window.AudioContext = class { constructor() { this.t0 = performance.now(); this.destination = {}; } get currentTime() { return (performance.now() - this.t0) / 1000; } async resume() {} async suspend() {} createBuffer(n, len, rate) { return new OfflineAudioContext(n, len, rate).createBuffer(n, len, rate); }
          createBufferSource() { const c = this; const s = { connect() {}, stop() { clearTimeout(s.t); }, start(at) { T.played.push({ at, rate: s.buffer.sampleRate, samples: s.buffer.getChannelData(0).slice() }); s.t = setTimeout(() => s.onended && s.onended(), (at - c.currentTime + s.buffer.duration) * 1000); } }; return s; } };
        return 0; })()`);
      store.setKey('service:demo', 'none'); store.set({ agreed: true, services: [{ id: 'demo', url: process.env.MADE_UP_AI, model: 'demo', format: 'openai', sees: false }], service: 'demo', backend: 'service', shortcut: '', voice: true, voiceModel: 'quick', voiceLanguage: 'en', voiceAuto: true, voiceStay: true, talks: 'always', voiceWake: true }); voice.apply();
      for (let i = 0; i < 600 && !voice.ready(); i++) await sleep(100); say('the part that listens is ready after ms', voice.ready() && Date.now() - t0); await sleep(800);
      const turn = async (name, sound, button) => {
        const from = log.length; if (button) { await js("api.call('listen', { from: 'win' }); 0"); await sleep(400); } await js(`__test.played.length = 0; __test.last = 0; __test.speak(${JSON.stringify(b64(sound))}); 0`); let end = 0; while (!(end = await js('__test.last'))) await sleep(50);
        const heard = await since(from, (e) => e.kind === 'voice_did', 20000); const first = await since(from, (e) => e.kind === 'started', 8000); const ended = await since(from, (e) => e.kind === 'ended', 40000); let n = 0; for (let i = 0; i < 200; i++) { const s = log.slice(from).filter((e) => e.kind === 'sound'); n = s.length; if (n && s[n - 1].last && await js('__test.played.length') === n) break; await sleep(100); }
        const got = JSON.parse(await js(`JSON.stringify(__test.played.map((p) => { const u = new Uint8Array(p.samples.buffer); let t = ''; for (let i = 0; i < u.length; i += 8192) t += String.fromCharCode(...u.subarray(i, i + 8192)); return { rate: p.rate, b: btoa(t) }; }))`)); const sound1 = log.slice(from).find((e) => e.kind === 'sound'); const words = heard && heard.text;
        const parts = got.map((g) => { const s = floats(g.b); const m = Math.floor(s.length * RATE / g.rate); return Float32Array.from({ length: m }, (_, i) => { const x = i * g.rate / RATE; const k = Math.floor(x); return s[k] + ((s[k + 1] || 0) - s[k]) * (x - k); }); }); const all = new Float32Array(parts.reduce((k, p) => k + p.length, 0)); let at = 0; for (const p of parts) { all.set(p, at); at += p.length; } const loud = Math.sqrt(all.reduce((k, v) => k + v * v, 0) / (all.length || 1));
        say(name, { heard: words, did: heard && heard.did, jobAfterMs: first && first.at - end, job: ended && ended.status, answer: ended && ended.message, speaksAfterMs: sound1 && ended && sound1.at - ended.at, seconds: Number((all.length / RATE).toFixed(2)), loud: Number(loud.toFixed(3)), pieces: got.length }); return { words, ended, all, loud };
      };
      const wav = fs.readFileSync(path.join(process.env.SWOOPDIVE_APP_DATA, 'order.wav')); const from = wav.indexOf('data') + 8; const order = Float32Array.from({ length: Math.floor((wav.length - from) / 2) }, (_, i) => wav.readInt16LE(from + i * 2) / 32768);
      say('the sound file', { seconds: order.length / RATE, loud: order.reduce((m, v) => Math.max(m, Math.abs(v)), 0) }); const a = await turn('the order, called by its name', order); const right = /look at my screen/i.test(a.words || '') && a.ended && a.ended.status === 'done' && a.ended.message === SAYS && a.all.length > RATE * 0.6 && a.loud > 0.01; let b = null;
      if (right) { await since(log.length, (e) => e.kind === 'voice' && e.next, 6000); await sleep(1500); b = await turn('the answer, given back to it while it listens for what comes next', a.all); } const again = !!b && /looked at the screen/i.test(b.words || ''); say('RIGHT', { order: right, answer: again }); if (right && again) code = 0;
      if (code) say('events', log.filter((e) => !['voice_get', 'sound'].includes(e.kind)).slice(-30).map((e) => `${e.at - t0} ${JSON.stringify(e).slice(0, 160)}`));
    } catch (e) { say('FAIL', `${e} ${e && e.stack}`); }
    say('the part that listens', voice.inner()); if (code) say('it said', told.filter((m) => !/"alive"/.test(m)).slice(-20));
    voice.close(); await Promise.race([service.close(), sleep(3000)]).catch(() => {}); app.exit(code);
  };
}
