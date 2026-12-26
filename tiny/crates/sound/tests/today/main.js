'use strict';
/**
 * What the Electron app hands on, measured: its own page (app/call/ear.html with ear.js and worklet.js) gets a made-up sound instead of that of the computer, and what comes out is written to levels.json, which
 * tests/like_today.rs compares with. Nothing is played (no loudspeaker is opened), no window is seen, no permission is asked for.   electron tests/today/main.js
 */
const { app, BrowserWindow, ipcMain } = require('electron'); const path = require('path'); const fs = require('fs'); const os = require('os');
const own = fs.mkdtempSync(path.join(os.tmpdir(), 'today-')); app.setPath('userData', own); process.on('exit', () => fs.rmSync(own, { recursive: true, force: true })); if (app.setActivationPolicy) app.setActivationPolicy('accessory');
const blocks = []; ipcMain.on('sound', (_e, x) => blocks.push([Date.now(), x])); ipcMain.on('failed', (_e, why) => { console.error(why); app.exit(1); });
app.whenReady().then(async () => {
  const w = new BrowserWindow({ show: false, webPreferences: { preload: path.join(__dirname, 'made-up.js'), contextIsolation: false, sandbox: false, backgroundThrottling: false } });
  await w.loadFile(path.join(__dirname, '..', '..', '..', '..', '..', 'app', 'call', 'ear.html')); await w.webContents.executeJavaScript('start()', true); const plan = await w.webContents.executeJavaScript('play()', true); await new Promise((r) => setTimeout(r, plan.long * 1000 + 1500));
  const all = Float32Array.from(blocks.flatMap(([, x]) => [...x])); let first = all.findIndex((v) => Math.abs(v) > 0.01); const level = (hz, a, b) => { let c = 0; let s = 0; for (let i = a; i < b; i++) { c += all[i] * Math.cos((2 * Math.PI * hz * i) / 16000); s += all[i] * Math.sin((2 * Math.PI * hz * i) / 16000); } return (2 * Math.hypot(c, s)) / (b - a); };
  const tones = plan.tones.map((t) => { const a = first + Math.round((t.at + 0.15) * 16000); return { ...t, out: Math.round(level(t.hz <= 8000 ? t.hz : 16000 - t.hz, a, a + 3200) * 1e5) / 1e5 }; }); // above 8000 Hz: what is folded back
  const silent = blocks.slice(-10); const out = { rate: 16000, sizes: [...new Set(blocks.map(([, x]) => x.length))], silence: { blocks: silent.length, ms: silent.at(-1)[0] - silent[0][0], loudest: Math.max(...silent.flatMap(([, x]) => [...x].map(Math.abs))) }, tones };
  fs.writeFileSync(path.join(__dirname, 'levels.json'), `${JSON.stringify(out, null, 1)}\n`); console.log(JSON.stringify(out)); app.exit(0);
}).catch((e) => { console.error(e); app.exit(1); });
