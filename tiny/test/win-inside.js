'use strict';
/** Runs inside the engine of the Rust app on Windows (SWOOPDIVE_APP_TEST), started by win-try.js: uses the app and looks at the desktop with `wintry`. */
const fs = require('fs'); const path = require('path'); const { execFileSync, spawn } = require('child_process'); const out = process.env.SHOTS; const EYES = process.env.WINTRY; const ROOT = path.join(__dirname, '..', '..'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const see = (...a) => { const t = execFileSync(EYES, a.map(String), { encoding: 'utf8' }).trim(); try { return JSON.parse(t.split('\n').pop()); } catch (_) { throw new Error(`wintry ${a[0]}: ${t.slice(0, 200)}`); } }; let nth = 0; const shot = (n) => see('shot', path.join(out, `${String(++nth).padStart(2, '0')}-${n}.png`));
const must = (ok, why) => { if (!ok) throw new Error(typeof why === 'string' ? why : JSON.stringify(why)); }; const until = async (f, ms, why) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await f(); if (v) return v; await sleep(100); } throw new Error(typeof why === 'function' ? why() : why); };
async function check(name, f) { const t = Date.now(); try { const v = await f(); console.log(`ok   ${name} (${Date.now() - t} ms)${v === undefined ? '' : `: ${typeof v === 'string' ? v : JSON.stringify(v)}`}`); return true; } catch (e) { console.log(`FAIL ${name} (${Date.now() - t} ms): ${String((e && e.message) || e).slice(0, 900)}`); try { shot(`failed-${name.replace(/\W+/g, '-').slice(0, 40)}`); } catch (_) { /* no eyes */ } return false; } }
const mine = () => see('windows', process.pid); const titled = (re) => mine().find((w) => re.test(w.title)); const BAR = /^SwoopDive bar$/; const WIN = /^SwoopDive \(test build/;

const PARTS = {
  async start({ app, win, box, service, store, toggleBar }) {
    const js = (w, c) => w.webContents.executeJavaScript(`(() => { try { return ${c}; } catch (e) { return 'ERR ' + e.message; } })()`, true);
    await check('times', () => ({ up: Math.round(Date.now() - Number(process.env.BEGAN)), engine: Math.round(performance.now()), version: app.getVersion(), system: process.getSystemVersion(), languages: app.getPreferredSystemLanguages(), data: app.getPath('userData'), documents: app.getPath('documents'), windows11: require('os').release() }));
    await check('the window is there', async () => { await sleep(800); const w = titled(WIN); shot('window'); must(w && w.visible && w.at[2] >= 900 && w.at[3] >= 640, w || mine()); return w; });
    await check('its eight pages', async () => { const seen = {}; for (const p of ['job', 'ai', 'permissions', 'look', 'know', 'away', 'wallet', 'general']) { const r = await js(win, `void document.querySelector('[data-page="${p}"]').click()`); await sleep(250); seen[p] = r || await js(win, 'document.querySelector("main").innerText.length'); shot(`page-${p}`); } must(Object.values(seen).every((n) => n > 100), seen); return seen; });
    await check('what the web view has', () => js(win, 'JSON.stringify({ secure: isSecureContext, microphone: typeof (navigator.mediaDevices||{}).getUserMedia, worklet: typeof AudioWorkletNode, voices: speechSynthesis.getVoices().length, agent: navigator.userAgent, corner: document.querySelectorAll("#corner button").length, scale: devicePixelRatio })'));
    await check('the state', async () => { const t = Date.now(); const s = await service.call('state'); must(s && Array.isArray(s.access), s); return { ms: Date.now() - t, access: s.access.map((a) => `${a.id}:${a.on}`), sealed: s.sealed }; });
    await check('the clock of the engine', async () => { const late = []; for (let i = 0; i < 40; i++) { const a = performance.now(); await sleep(20); late.push(performance.now() - a - 20); } late.sort((a, b) => a - b); return `late by ${late[20].toFixed(1)} ms in the middle, ${late[39].toFixed(1)} at worst`; });
    await check('one question to Rust', async () => { const all = []; for (let i = 0; i < 200; i++) { const a = performance.now(); fs.existsSync(`C:\\no-${i}`); all.push(performance.now() - a); } all.sort((a, b) => a - b); return `${all[100].toFixed(2)} ms in the middle, ${all[199].toFixed(1)} at worst`; });
    const native = require(path.join(ROOT, 'src', 'native')).createWinNative();
    await check('the helper program starts', async () => native.ping());
    await check('the helper sees the screen', async () => { const w = await native.watchStart({ fps: 15 }); const t = Date.now(); const f = await native.frame({ quality: 0.7 }); must(f.jpeg, f); fs.writeFileSync(path.join(out, 'helper-sees.jpg'), Buffer.from(f.jpeg, 'base64')); return { width: w.width, height: w.height, ms: Date.now() - t, bytes: f.jpeg.length }; });
    await check('the helper reads the window', async () => { const t = await native.tree({}); return { app: t.app, elements: t.nodes.length, first: t.nodes.slice(0, 6).map((n) => `${n.role} ${n.title}`) }; }); if (native.close) native.close();
    await check('the bar comes', async () => { toggleBar(); await sleep(900); const w = titled(BAR); must(w && w.visible, w || mine()); box.setContentProtection(false); await sleep(300); shot('bar'); return w; });
    await check('the bar has its page', () => js(box, 'document.body.innerText.replace(/\\s+/g, " ").slice(0, 200)'));
    await check('the bar goes', async () => { toggleBar(); await sleep(400); must(!titled(BAR).visible, titled(BAR)); });
    void store;
  },
  async job({ win, box, service, store }) {
    const js = (w, c) => w.webContents.executeJavaScript(`(() => { try { return ${c}; } catch (e) { return 'ERR ' + e.message; } })()`, true); box.setContentProtection(false); const rec = path.join(out, 'desk.json'); const desk = () => JSON.parse(fs.readFileSync(rec, 'utf8'));
    store.setKey('service:demo', 'none'); store.set({ history: true, agreed: true, services: [{ id: 'demo', url: process.env.MADE_UP_AI, model: 'demo', format: 'openai', sees: false }], service: 'demo', backend: 'service', shortcut: '' });
    const p = spawn(EYES, ['desk', rec, '60', '60'], { stdio: 'ignore' }); await check('the small window is open', () => until(() => fs.existsSync(rec) && desk(), 8000, 'it never came')); shot('before');
    await check('a job from beginning to end', async () => {
      const t0 = Date.now(); const r = await service.call('run', { task: 'Count up twice, write Pelican and keep it' }); must(r && r.ok, r); const seen = [];
      for (let i = 0; i < 360 && service.busy(); i++) { if ([2, 6, 10, 16, 24, 40].includes(i)) { shot(`during-${i}`); const b = titled(BAR); seen.push(b && [b.visible, ...b.at]); } await sleep(250); }
      const past = store.jobs().past[0]; await sleep(700); shot('after'); must(past && past.status === 'done', past || 'nothing in the history'); return { message: past.message, ms: Date.now() - t0, box: seen };
    });
    await check('the small window kept its own record of it', () => { const d = desk(); must(d.pressed === 2 && d.kept === 'Pelican', d); return d.log.map((x) => `${x[0] - d.log[0][0]} ${x[1]}`).join(' | '); });
    await check('the page Job tells the steps', async () => { win.show(); await sleep(600); shot('window-after'); return js(win, 'document.querySelector("main").innerText.replace(/\\s+/g, " ").slice(0, 500)'); }); p.kill();
  },
};
exports.start = async (all) => {
  const errors = []; process.on('uncaughtException', (e) => { errors.push(e); console.log('ERROR', (e && e.stack) || e); }); const part = PARTS[process.env.PART]; try { await part(all); } catch (e) { console.log(`FAIL ${process.env.PART}: ${(e && e.stack) || e}`); }
  if (errors.length) console.log(`FAIL ${errors.length} errors nobody took`); console.log('over'); await Promise.race([all.service.close(), sleep(3000)]).catch(() => {}); all.app.exit(0);
};
