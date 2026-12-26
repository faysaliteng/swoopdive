'use strict';
/** Runs inside the engine of a build for tests (SWOOPDIVE_APP_TEST): says when the window is there and what stands in it, lets the app be, and ends it when it is told to. Started by open.js. */
const fs = require('fs'); const path = require('path'); const out = process.env.OPEN_OUT; exports.unseen = !!process.env.SWOOPDIVE_UNSEEN;
const tell = (name, v) => { const f = path.join(out, name); fs.writeFileSync(`${f}.part`, JSON.stringify(v)); fs.renameSync(`${f}.part`, f); };
exports.start = async ({ app, win, service }) => {
  const at = Date.now(); const errors = []; process.on('uncaughtException', (e) => { errors.push(String((e && e.stack) || e).slice(0, 600)); });
  setTimeout(() => service.ready(), 600); // as in the real app: it looks which AI there is
  const text = await win.webContents.executeJavaScript('document.body.innerText.length', true).catch((e) => String(e)); tell('up.json', { at, pid: process.pid, text, visible: win.isVisible(), data: app.getPath('userData'), home: process.env.AUTOBOT_HOME, claude: process.env.SWOOPDIVE_CLAUDE_CONFIG, packaged: app.isPackaged, version: app.getVersion(), resources: process.resourcesPath });
  const look = setInterval(async () => { if (!fs.existsSync(path.join(out, 'end'))) return; clearInterval(look); const words = await win.webContents.executeJavaScript('document.body.innerText.length', true).catch((e) => String(e)); await Promise.race([service.close(), new Promise((r) => setTimeout(r, 3000))]).catch(() => {}); tell('over.json', { errors, text: words }); app.exit(0); }, 500);
};
