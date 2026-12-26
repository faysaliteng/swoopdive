'use strict';
/** Runs inside the engine of the Rust app under Wayland (try-wayland.sh): the window and the bar are there, the page Permissions says what this desktop does not let it do, and a job ends with that reason instead of doing something blindly. */
const fs = require('fs'); const path = require('path'); const { execFile } = require('child_process'); const out = process.env.SHOTS; const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });
exports.start = async ({ app, win, box, service, store, toggleBar }) => {
  const seen = { wrong: [] }; const say = (k, v) => { seen[k] = v; console.log(`${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`); }; const must = (ok, why) => { if (!ok) seen.wrong.push(why); console.log(`${ok ? 'ok' : 'WRONG'} ${why}`); };
  const js = (w, c) => w.webContents.executeJavaScript(`(() => { try { return ${c}; } catch (e) { return 'ERR ' + e.message; } })()`, true); const shot = (n) => new Promise((r) => { execFile('grim', [path.join(out, `${n}.png`)], (e, a, b) => { if (e) console.log(`no picture: ${b || e.message}`); r(); }); });
  try {
    process.on('uncaughtException', (e) => { must(false, `the engine had an error: ${String((e && e.stack) || e).slice(0, 500)}`); }); say('argv', process.argv.slice(1)); say('session', { wayland: process.env.WAYLAND_DISPLAY, x: process.env.DISPLAY, gdk: process.env.GDK_BACKEND || '' });
    await sleep(1500); await js(win, "void document.querySelector('[data-page=\"permissions\"]').click()"); await sleep(1500); say('permissions say', await js(win, 'document.querySelector("main").innerText.replace(/\\s+/g, " ").slice(0, 700)')); await shot('permissions'); const s = await service.call('state'); say('access', s.access.map((a) => [a.id, a.on, a.why]));
    if (!box.isVisible()) toggleBar(); await sleep(1500); say('bar', { ...box.getBounds(), visible: box.isVisible() }); must(box.isVisible(), 'the bar shows'); await shot('bar');
    store.setKey('service:demo', 'none'); store.set({ agreed: true, services: [{ id: 'demo', url: process.env.MADE_UP_AI, model: 'demo', format: 'openai', sees: false }], service: 'demo', backend: 'service' });
    const r = await service.call('run', { task: 'Count up', app: process.env.APP_NAME }); say('run', r); for (let i = 0; i < 100 && service.busy(); i++) await sleep(150); const p = store.jobs().past[0]; say('job', p && { status: p.status, message: p.message }); must(!p || p.status !== 'done', 'a job does not claim to be done'); await sleep(500); await shot('job'); say('the box says', await js(box, 'document.body.innerText.replace(/\\s+/g, " ").slice(0, 400)'));
  } catch (e) { say('FAIL', String(e.stack || e)); seen.wrong.push('it broke off'); }
  fs.writeFileSync(path.join(out, 'result.json'), JSON.stringify(seen, null, 1)); await Promise.race([service.close(), sleep(3000)]).catch(() => {}); app.exit(0);
};
