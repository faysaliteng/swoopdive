'use strict';
/**
 * node tiny/test/rest.js <program> <escape|page|engine>: what happens seldom, in the real app that nobody sees.
 * escape: a job whose AI never stops answering ends when Escape is pressed twice (the helper's own line for it is given to the app, no key is pressed), and the AI is hung up on.
 * page: the process that draws the window is ended, and the page is there again by itself. engine: the process that runs the app is ended, and the app starts anew.
 */
const fs = require('fs'); const path = require('path'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
if (process.env.SWOOPDIVE_APP_TEST !== __filename && require.main === module) outside(); else inside();

function outside() {
  const { spawn } = require('child_process'); const os = require('os'); const data = fs.mkdtempSync(path.join(os.tmpdir(), 'swoopdive-rest-')); const what = process.argv[3];
  const server = require('http').createServer((q, r) => { q.resume(); q.on('end', () => { if (q.method !== 'POST') { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': 'text/event-stream' }); console.log('the AI is asked'); const part = (t) => r.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: t }, finish_reason: null }] })}\n\n`); part('wait 60\n'); const more = setInterval(() => part(' '), 200); r.on('close', () => { clearInterval(more); console.log(`hung up at ${Date.now()}`); }); }); });
  server.listen(0, '127.0.0.1', () => {
    const p = spawn(path.resolve(process.argv[2]), [], { stdio: ['ignore', 'inherit', 'inherit'], env: { ...process.env, SWOOPDIVE_APP_TEST: __filename, SWOOPDIVE_UNSEEN: '1', SWOOPDIVE_LEAVES_CLIPBOARD: '1', SWOOPDIVE_TRIES_AGAIN: '1', SWOOPDIVE_APP_DATA: data, AUTOBOT_HOME: path.join(data, 'autobot'), MADE_UP_AI: `http://127.0.0.1:${server.address().port}/v1`, WHAT: what } });
    const late = setTimeout(() => { console.log('too long, ended'); p.kill('SIGKILL'); }, 60000);
    p.on('close', async (code) => { clearTimeout(late); for (let i = 0; what === 'engine' && i < 80 && !fs.existsSync(path.join(data, 'second')); i++) await sleep(250); if (what === 'engine') { const second = fs.existsSync(path.join(data, 'second')); console.log(second ? `right engine: the app is there again, ${fs.readFileSync(path.join(data, 'second'), 'utf8')}` : 'WRONG engine: the app does not come back'); code = second ? 0 : 1; await sleep(1500); } server.close(); server.closeAllConnections(); fs.rmSync(data, { recursive: true, force: true }); console.log(`over: ${code}`); process.exitCode = code === 0 ? 0 : 1; });
  });
}

function inside() {
  const what = process.env.WHAT; const cp = require('child_process'); const real = cp.spawn; let monitor = null; cp.spawn = (f, a, o) => { const c = real(f, a, o); if (Array.isArray(a) && a.includes('--monitor')) monitor = c; return c; };
  const base = require('./inside.js'); if (base.options) exports.options = base.options; exports.mic = () => {};
  exports.start = async ({ app, win, service, store }) => {
    const dir = process.env.SWOOPDIVE_APP_DATA; let code = 1; const js = (c) => win.webContents.executeJavaScript(c, true); const say = (ok, t) => { console.log(`${ok ? 'right' : 'WRONG'} ${what}: ${t}`); if (ok) code = 0; };
    try {
      if (what === 'engine') { const been = path.join(dir, 'first'); if (fs.existsSync(been)) { const text = await js('document.body.innerText.length'); fs.writeFileSync(path.join(dir, 'second'), `after ${Date.now() - Number(fs.readFileSync(been, 'utf8'))} ms, ${text} letters in its window`); app.exit(0); return; } await sleep(1000); fs.writeFileSync(been, String(Date.now())); require('../js/bridge.js').now('app.breaks', { w: 'engine' }); return; }
      if (what === 'page') { await js('window.__old = 1; 0'); const t0 = Date.now(); require('../js/bridge.js').now('app.breaks', { w: win.label }); let ms = 0; for (let i = 0; i < 100 && !ms; i++) { await sleep(100); const r = await Promise.race([js('JSON.stringify({ old: window.__old || 0, text: document.body.innerText.length, at: document.readyState })').catch(() => null), sleep(1000)]); const x = r && JSON.parse(r); if (x && !x.old && x.at === 'complete' && x.text > 200) { ms = Date.now() - t0; } }
        await sleep(500); await js("void document.querySelector('[data-page=\"look\"]').click()"); await sleep(300); say(!!ms && await js("document.querySelector('[data-page=\"look\"]').matches('.on, [aria-current], [aria-selected=true]') || document.querySelector('main').innerText.length > 100"), `there again after ${ms} ms, and it takes a press`); }
      if (what === 'escape') { store.setKey('service:demo', 'none'); store.set({ agreed: true, services: [{ id: 'demo', url: process.env.MADE_UP_AI, model: 'demo', format: 'openai', sees: false }], service: 'demo', backend: 'service', shortcut: '' });
        const r = await service.call('run', { task: 'Wait here for a long time' }); if (!r || !r.ok) throw new Error(JSON.stringify(r)); for (let i = 0; i < 100 && !monitor; i++) await sleep(100); await sleep(3000); const busy = service.busy(); const t0 = Date.now(); if (monitor) monitor.stdout.emit('data', `${JSON.stringify({ evt: 'stop', why: 'esc2', t: t0 })}\n`); let ms = 0; for (let i = 0; i < 300 && !ms; i++) { await sleep(20); if (!service.busy()) ms = Date.now() - t0; } await sleep(500); const past = store.jobs().past[0]; say(!!monitor && busy && !!ms && ms < 3000, JSON.stringify({ heard: !!monitor, wasBusy: !!busy, pressedAt: t0, endedAfterMs: ms, status: past && past.status, message: past && past.message })); await Promise.race([service.close(), sleep(2000)]); }
    } catch (e) { say(false, e.stack); }
    app.exit(code);
  };
}
