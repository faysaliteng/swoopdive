'use strict';
/**
 * node tiny/test/unseen-mic.js <program>: the app after a normal start, its settings window never opened, turns its microphone on for "Hey", and sound arrives.
 * WebKit lets a page that nobody can see wait for the microphone for ever unless it is told otherwise (tiny/src/mac.rs, may_hear_unseen). The first start leaves that out, and there the page has to wait; if it does not, this check shows nothing.
 * The microphone is WebKit's own made-up one (a tone); the real one is never opened, and macOS is not asked. It needs the build for tests.
 */
const fs = require('fs'); const path = require('path'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
if (process.env.SWOOPDIVE_APP_TEST !== __filename && require.main === module) outside(); else inside();

async function outside() {
  const { spawn } = require('child_process'); const os = require('os'); let bad = 0;
  for (const waits of [true, false]) {
    const data = fs.mkdtempSync(path.join(os.tmpdir(), 'swoopdive-mic-')); const env = { ...process.env, SWOOPDIVE_APP_TEST: __filename, SWOOPDIVE_UNSEEN: '1', SWOOPDIVE_LEAVES_CLIPBOARD: '1', SWOOPDIVE_MOCK_MIC: '1', SWOOPDIVE_APP_DATA: data, AUTOBOT_HOME: path.join(data, 'autobot') }; delete env.SWOOPDIVE_MIC_WAITS; if (waits) env.SWOOPDIVE_MIC_WAITS = '1';
    const p = spawn(path.resolve(process.argv[2]), [], { stdio: ['ignore', 'pipe', 'inherit'], env }); let t = ''; p.stdout.on('data', (d) => { t += d; }); const late = setTimeout(() => p.kill('SIGKILL'), 60000); const code = await new Promise((r) => p.on('close', r)); clearTimeout(late); fs.rmSync(data, { recursive: true, force: true });
    const got = JSON.parse((/^MIC (.*)$/m.exec(t) || [0, 'null'])[1]); const hidden = !!got && got.page === 'hidden' && !got.shown; const hears = !!got && got.blocks > 10 && got.loud > 0.001; const ok = hidden && (waits ? !hears && got.answered === false : hears && got.answered === true); if (!ok) bad++;
    console.log(`${ok ? 'right' : 'WRONG'} ${waits ? 'without the switch the page waits' : 'with it the microphone is open'}: ${JSON.stringify(got)}${got ? '' : ` code ${code} ${t.slice(-600)}`}`);
  }
  console.log(bad ? `${bad} WRONG` : 'ALL RIGHT'); process.exitCode = bad ? 1 : 0;
}

function inside() {
  exports.unseen = true; exports.mic = () => {}; const base = require('./inside.js'); if (base.options) exports.options = base.options; // unseen: the settings window is made, and not shown
  exports.start = async ({ app, win }) => {
    let blocks = 0; let loud = 0; require('electron').ipcMain.on('sound', (_e, x) => { blocks++; for (const v of x) loud = Math.max(loud, Math.abs(v)); }); const js = (c) => win.webContents.executeJavaScript(c, true);
    try {
      await js(`(() => { const m = navigator.mediaDevices; const real = m.getUserMedia.bind(m); window.__mic = { asked: 0, answered: false }; m.getUserMedia = async (c) => { __mic.asked++; try { const s = await real(c); __mic.answered = true; __mic.name = s.getAudioTracks()[0].label; return s; } catch (e) { __mic.error = e.name; throw e; } }; return 0; })()`);
      const t0 = Date.now(); win.webContents.send('event', { kind: 'mic', on: true }); for (let i = 0; i < 100 && blocks <= 20; i++) await sleep(100); const ms = Date.now() - t0; const page = JSON.parse(await js('JSON.stringify({ ...__mic, page: document.visibilityState })'));
      console.log(`MIC ${JSON.stringify({ ...page, shown: win.isVisible(), blocks, loud: Number(loud.toFixed(4)), ms })}`); win.webContents.send('event', { kind: 'mic', on: false }); await sleep(300); app.exit(0);
    } catch (e) { console.log(`BROKE ${e.stack}`); app.exit(1); }
  };
}
