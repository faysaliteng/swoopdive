'use strict';
/**
 * SCRIPT=tiny/test/screens.js node tiny/test/try.js <program> <folder for the pictures>: two screens, in the real app that nobody sees.
 * The list of the screens and the place of the mouse are made up where the system tells them; everything after that is the app's own: where the bar, the small button and the card go. Their places are read back from the windows themselves.
 */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const base = require('./inside.js'); if (base.options) exports.options = base.options; exports.mic = () => {};
const bridge = require('../js/bridge.js'); let all = null; let mouse = { x: 5, y: 300 }; const tell = () => bridge.now('app.screens', all ? { all, mouse } : {}); // only a trial build takes them
const S = (id, x, y, width, height, k, top, foot = 0) => ({ id, label: `made up ${id}`, primary: id === 1, scaleFactor: k, internal: id === 1, bounds: { x, y, width, height }, workArea: { x, y: y + top, width, height: height - top - foot }, size: { width, height } });
const BOOK = S(1, 0, 0, 1512, 982, 2, 38, 70); const CASES = { 'a larger one on the right, higher up': S(2, 1512, -200, 2560, 1440, 1, 25), 'one on the left': S(2, -1920, 0, 1920, 1080, 1, 25), 'one above': S(2, -200, -1080, 1920, 1080, 1, 25), 'one below, twice as fine': S(2, 0, 982, 1920, 1080, 2, 25), 'an upright one on the left, lower': S(2, -1080, 300, 1080, 1920, 1, 25) };
exports.start = async ({ app, win, box, service, store, voice, toggleBar }) => {
  const { BrowserWindow } = require('electron'); let wrong = 0; const until = async (f, ms = 8000) => { for (const end = Date.now() + ms; Date.now() < end;) { const v = await f(); if (v) return v; await sleep(50); } return null; };
  const say = (ok, name, r) => { if (!ok) wrong++; console.log(`${ok ? 'right' : 'WRONG'} ${name}: ${JSON.stringify(r)}`); }; const lies = (b, s) => { const w = s.workArea; return b.x >= w.x && b.y >= w.y && b.x + b.width <= w.x + w.width && b.y + b.height <= w.y + w.height; }; const mid = (s) => ({ x: s.bounds.x + Math.round(s.bounds.width / 3), y: s.bounds.y + Math.round(s.bounds.height / 3) });
  const card = () => [...BrowserWindow.getAllWindows()].find((x) => /card\.html/.test(x.webContents.getURL())); const call = (c) => win.webContents.executeJavaScript(c, true); const text = async () => { const w = card(); return w && w.isVisible() ? w.webContents.executeJavaScript('document.body.innerText', true) : ''; };
  try {
    store.set({ agreed: true, floats: 'bar', shrinkAfter: 10, shortcut: '' }); all = [BOOK, Object.values(CASES)[0]]; tell(); await sleep(700); if (box.isVisible()) toggleBar(); await until(() => !box.isVisible() || box.getBounds().width < 100, 3000);
    for (const [name, two] of Object.entries(CASES)) for (const on of [two, BOOK]) {
      all = [BOOK, two]; mouse = mid(on); tell(); await sleep(700); if (box.isVisible()) { box.hide(); await sleep(300); } toggleBar(); await until(() => box.isVisible() && box.getBounds().width > 100, 4000); await sleep(400); const bar = box.getBounds(); const middle = Math.abs(bar.x + bar.width / 2 - (on.workArea.x + on.workArea.width / 2)) <= 1;
      await call("api.call('showCard').then(() => 0)"); await until(async () => /Bloom/.test(await text()), 5000); await sleep(200); const c = card(); const at = c && c.getBounds(); await until(async () => !/Bloom/.test(await text()), 12000);
      say(lies(bar, on) && middle && !!at && lies(at, on), `${name}, the mouse on ${on === two ? 'the second' : 'the first'}`, { bar, card: at, free: on.workArea });
    }
    // The small button on the second screen, and that screen is pulled out.
    const two = Object.values(CASES)[0]; all = [BOOK, two]; mouse = mid(two); tell(); await sleep(700); if (box.isVisible()) { box.hide(); await sleep(300); } toggleBar(); await until(() => box.isVisible() && box.getBounds().width > 100, 4000); mouse = { x: two.bounds.x + 3, y: two.bounds.y + 300 }; tell(); const small = await until(() => { const b = box.getBounds(); return b.width < 90 && b; }, 40000); say(!!small && lies(small, two), 'the small button stays on the second screen', { small });
    all = [BOOK]; mouse = { x: 5, y: 300 }; tell(); await sleep(600); require('electron').screen.emit('display-removed', {}, two); require('electron').screen.emit('display-metrics-changed', {}, BOOK, ['bounds']); const back = await until(() => { const b = box.getBounds(); return lies(b, BOOK) && b; }, 5000); say(!!back, 'the second screen is pulled out: it comes to the first', { was: small, now: box.getBounds() });
  } catch (e) { wrong++; console.log(`WRONG ${e.stack}`); }
  console.log(wrong ? `WRONG: ${wrong}` : 'ALL RIGHT'); all = null; tell(); if (voice) voice.close(); await Promise.race([service.close(), sleep(3000)]).catch(() => {}); app.exit(wrong ? 1 : 0);
};
