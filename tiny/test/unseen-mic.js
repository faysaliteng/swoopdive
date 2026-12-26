'use strict';
/**
 * node tiny/test/unseen-mic.js <program>: the microphone of the app while its settings window cannot be seen, three times one after the other, as somebody talks who uses only the bar.
 * never: the window was never opened, as after a normal start. closed: it was open while the microphone was opened the first time, and was closed then.
 * WebKit lets the page of such a window wait for the microphone for ever, for two reasons (tiny/src/mac.rs, may_hear_unseen and asks). A start that leaves both repairs out comes first, and there the page has to wait; if it does not, this check shows nothing.
 * The microphone is WebKit's own made-up one (a tone); the real one is never opened, and macOS is not asked. It needs the build for tests. The window is not really on the screen here: opening and closing a real one is not shown.
 */
const fs = require('fs'); const path = require('path'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
if (process.env.SWOOPDIVE_APP_TEST !== __filename && require.main === module) outside(); else inside();

async function outside() {
  const { spawn } = require('child_process'); const os = require('os'); let bad = 0;
  for (const [how, waits] of [['never', true], ['closed', true], ['never', false], ['closed', false]]) {
    const data = fs.mkdtempSync(path.join(os.tmpdir(), 'swoopdive-mic-')); const env = { ...process.env, SWOOPDIVE_APP_TEST: __filename, SWOOPDIVE_UNSEEN: '1', SWOOPDIVE_LEAVES_CLIPBOARD: '1', SWOOPDIVE_MOCK_MIC: '1', SWOOPDIVE_APP_DATA: data, AUTOBOT_HOME: path.join(data, 'autobot'), HOW: how }; delete env.SWOOPDIVE_MIC_WAITS; if (waits) env.SWOOPDIVE_MIC_WAITS = '1';
    const p = spawn(path.resolve(process.argv[2]), [], { stdio: ['ignore', 'pipe', 'inherit'], env }); let t = ''; p.stdout.on('data', (d) => { t += d; }); const late = setTimeout(() => p.kill('SIGKILL'), 60000); const code = await new Promise((r) => p.on('close', r)); clearTimeout(late); fs.rmSync(data, { recursive: true, force: true });
    const got = JSON.parse((/^MIC (.*)$/m.exec(t) || [0, 'null'])[1]); const ok = !!got && got.times.length === 3 && got.times.every((x) => x.page === 'hidden' && !x.shown && (waits ? !x.answered && !x.blocks : x.answered && x.blocks > 10 && x.loud > 0.001)); if (!ok) bad++;
    console.log(`${ok ? 'right' : 'WRONG'} ${how} opened${how === 'closed' ? ' and closed again' : ''}, ${waits ? 'without the repair the page waits' : 'with it there is sound, three times'}: ${JSON.stringify(got)}${got ? '' : ` code ${code} ${t.slice(-600)}`}`);
  }
  console.log(bad ? `${bad} WRONG` : 'ALL RIGHT'); process.exitCode = bad ? 1 : 0;
}

function inside() {
  const closed = process.env.HOW === 'closed'; exports.unseen = !closed; exports.mic = () => {}; const base = require('./inside.js'); if (base.options) exports.options = base.options; // unseen: the settings window is made, and not shown
  exports.start = async ({ app, win }) => {
    let blocks = 0; let loud = 0; require('electron').ipcMain.on('sound', (_e, x) => { blocks++; for (const v of x) loud = Math.max(loud, Math.abs(v)); }); const js = (c) => win.webContents.executeJavaScript(c, true); const mic = (on) => win.webContents.send('event', { kind: 'mic', on });
    try {
      await js(`(() => { const m = navigator.mediaDevices; const real = m.getUserMedia.bind(m); window.__mic = { answered: false }; m.getUserMedia = async (c) => { __mic = { answered: false }; const mine = __mic; const s = await real(c); mine.answered = true; mine.name = s.getAudioTracks()[0].label; return s; }; return 0; })()`);
      if (closed) { await sleep(500); mic(true); for (let i = 0; i < 80 && blocks < 5; i++) await sleep(100); if (blocks < 5) throw new Error('no sound with the window open'); mic(false); win.hide(); await sleep(800); }
      const times = []; for (let n = 0; n < 3; n++) { blocks = 0; loud = 0; const t0 = Date.now(); mic(true); for (let i = 0; i < 40 && blocks <= 20; i++) await sleep(100); times.push({ ...JSON.parse(await js('JSON.stringify({ ...__mic, page: document.visibilityState })')), shown: win.isVisible(), blocks, loud: Number(loud.toFixed(3)), ms: Date.now() - t0 }); mic(false); await sleep(600); }
      console.log(`MIC ${JSON.stringify({ times })}`); app.exit(0);
    } catch (e) { console.log(`BROKE ${e.stack}`); app.exit(1); }
  };
}
