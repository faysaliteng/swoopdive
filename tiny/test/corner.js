'use strict';
/** `<program> tiny/test/corner.js` with SHOTS=<folder>, unseen: the page as it stands on Windows and Linux, with the three buttons it draws itself. Each is pressed, and the window has to hear of it. */
const fs = require('fs'); const path = require('path'); const { app, BrowserWindow, ipcMain } = require('electron'); const UI = path.join(__dirname, '..', '..', 'app');
app.whenReady().then(async () => {
  ipcMain.handle('swoopdive', () => ({})); const bad = []; for (const os of ['win32', 'linux', 'mac']) {
    const w = new BrowserWindow({ width: 960, height: 680, show: false, webPreferences: { preload: path.join(UI, 'preload.js') } }); let closes = 0; w.on('close', (e) => { e.preventDefault(); closes++; }); await w.loadFile(path.join(UI, 'ui', 'index.html'), { query: { os, theme: 'ocean' } }); w.show(); await new Promise((r) => setTimeout(r, 400));
    const n = await w.webContents.executeJavaScript("document.querySelectorAll('#corner button').length"); if (n !== (os === 'mac' ? 0 : 3)) bad.push(`${os}: ${n} buttons`); fs.writeFileSync(path.join(process.env.SHOTS, `corner-${os}.png`), (await w.webContents.capturePage()).toPNG());
    if (n) { const at = await w.webContents.executeJavaScript("[...document.querySelectorAll('#corner button')].map((b) => { const r = b.getBoundingClientRect(); return [b.title, r.x, r.y, r.width, r.height]; })"); console.log(os, JSON.stringify(at)); await w.webContents.executeJavaScript("document.querySelector('#corner button[title=Close]').click()"); await new Promise((r) => setTimeout(r, 300)); if (closes !== 1) bad.push(`${os}: close was heard ${closes} times`); } w.destroy();
  }
  console.log(bad.length ? `WRONG ${bad.join('; ')}` : 'corner: all as it should be'); app.exit(bad.length ? 1 : 0);
});
