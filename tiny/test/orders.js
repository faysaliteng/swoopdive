'use strict';
/**
 * EVERY=1 SCRIPT=tiny/test/orders.js node tiny/test/try.js <program> <folder for the pictures>
 * Several orders one after the other, written into the bar of the real app that nobody sees: at once, after a while, and with the small button in between. Each has to be carried out once, on a made-up computer.
 * Two of them with a system that takes its time: the bar stays in front for 400 ms after it has given the keyboard back. The first look at the screen has to wait for that, or the job looks for its button in SwoopDive itself.
 * The bar is opened by a click into it. The windows are not really on the screen: which window a system really brings to the front is not shown here.
 */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const base = require('./inside.js');
const ll = require('../../src/live-loop'); const real = ll.createLiveLoop; let parts = null; ll.createLiveLoop = (d) => { parts = d; return real(d); }; const { computer, button } = require('../../test/helpers/computer'); const did = [];
const pc = computer({ controls: [button('Count up', 100, 100), button('Cancel', 300, 100)] }); ll.createLiveLoop = real; pc.after = (name) => { did.push({ name, at: Date.now() }); };
exports.mic = () => {}; const tools = { ...require('../../src/mcp'), createBadge: () => new Proxy({}, { get: (_t, k) => (k === 'pid' ? async () => 777 : k === 'ready' ? async () => true : k === 'then' ? undefined : () => {}) }), createSign: () => ({ hud: {} }) }; // nothing real can be clicked here, see asks.js
exports.options = { ...(base.options || {}), tools, agentOptions: { native: parts.native, watcher: parts.watcher, engine: parts.engine, monitor: null, openApp: null, openTerminal: null, oneWindow: null, whichScreen: null } };
exports.start = async ({ app, win, box, service, store, toggleBar }) => {
  const js = (c) => box.webContents.executeJavaScript(c, true); let wrong = 0; let slow = 0; let free = 0; const hide = box.hide.bind(box); const focused = box.isFocused.bind(box); box.hide = () => { if (slow) free = Date.now() + slow; return hide(); }; box.isFocused = () => Date.now() < free || focused();
  try {
    store.setKey('service:demo', 'none'); store.set({ history: true, agreed: true, services: [{ id: 'demo', url: process.env.MADE_UP_AI, model: 'demo', format: 'openai', sees: false }], service: 'demo', backend: 'service', shortcut: '' }); await sleep(1200); win.hide(); await sleep(300);
    for (const [name, wait, way] of [['the first', 0], ['at once', 0], ['at once again', 0], ['the system is slow', 300, 'slow'], ['after a second', 1000], ['the small button in between', 300, 'small'], ['slow once more', 0, 'slow'], ['after five seconds', 5000]]) {
      await sleep(wait); if (way === 'small') { await js("api.call('hide').then(() => 0)"); await sleep(900); await js("api.call('near', { open: true }).then(() => 0)"); await sleep(500); } if (!box.isVisible()) toggleBar(); did.length = 0; free = 0; slow = way === 'slow' ? 400 : 0;
      await js('(() => { write(true); return 0; })()'); await sleep(400); const keyboard = box.isFocused(); const t0 = Date.now(); await js("(() => { const t = document.getElementById('t'); t.value = 'click Count up'; t.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('f').requestSubmit(); return 0; })()");
      const clicks = () => did.filter((x) => x.name === 'click'); for (let i = 0; i < 160 && !(clicks().length && !service.busy()); i++) await sleep(50); await sleep(150); const first = did.length ? did[0].at : 0; const ok = keyboard && clicks().length === 1 && (!slow || (free > 0 && first >= free)); if (!ok) wrong++;
      console.log(`${ok ? 'right' : 'WRONG'} ${name}: ${JSON.stringify({ keyboard, clicks: clicks().length, 'first look after ms': first ? first - t0 : null, ...(slow ? { 'another window in front after ms': free - t0 } : {}), says: await js("document.getElementById('box').innerText.replace(/\\s+/g, ' ').slice(-60)") })}`);
    }
    console.log(wrong ? `WRONG: ${wrong}` : 'ALL RIGHT');
  } catch (e) { wrong++; console.log(`WRONG ${e.stack}`); }
  await Promise.race([service.close(), sleep(2000)]).catch(() => {}); app.exit(wrong ? 1 : 0);
};
