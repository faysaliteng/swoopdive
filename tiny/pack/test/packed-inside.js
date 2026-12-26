'use strict';
/** Runs inside the engine of the build for tests, after the app itself (stage.json, "hand"): says that it is up, and does what packed.js asks for, in the engine or in the window. */
const fs = require('fs'); const path = require('path'); const electron = require('electron'); const { app, BrowserWindow } = electron; const out = process.env.SWOOPDIVE_STAGE_OUT;
const tell = (name, v) => { const f = path.join(out, name); fs.writeFileSync(`${f}.part`, JSON.stringify(v)); fs.renameSync(`${f}.part`, f); }; const page = () => BrowserWindow.getAllWindows().find((w) => /ui\/index\.html/.test(w.webContents.getURL())); const errors = []; process.on('uncaughtException', (e) => { errors.push(String((e && e.stack) || e).slice(0, 600)); });
let done = 0;
const look = async () => {
  let q = null; try { q = JSON.parse(fs.readFileSync(path.join(out, 'do.json'), 'utf8')); } catch (_) {} if (!q || q.pid !== process.pid || q.id <= done) return; done = q.id;
  let r; try { r = { v: q.where === 'page' ? await page().webContents.executeJavaScript(q.js, true) : await new Function('electron', 'page', `return (async () => (${q.js}))()`)(electron, page) }; } catch (e) { r = { error: String((e && e.message) || e) }; } tell(`did-${q.id}.json`, { ...r, errors });
};
app.whenReady().then(async () => {
  for (let i = 0; i < 600; i++) { try { if (page() && await page().webContents.executeJavaScript('!!window.swoopdive && document.body.innerText.length > 100', true)) break; } catch (_) {} await new Promise((r) => setTimeout(r, 50)); }
  tell(`up-${process.pid}.json`, { pid: process.pid, at: Date.now(), version: app.getVersion(), packaged: app.isPackaged, data: app.getPath('userData'), home: require('os').homedir(), argv: process.argv.slice(1) }); for (;;) { await look(); await new Promise((r) => setTimeout(r, 100)); }
});
