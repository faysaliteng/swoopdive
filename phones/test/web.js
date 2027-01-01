'use strict';
/** Pages and a browser for the checks. Two addresses of this machine are two sites, so a part of "another site" is a real one. ENGINE=chromium or webkit. */
const http = require('http'); const fs = require('fs'); const path = require('path'); const here = path.join(__dirname, '..'); const source = (f) => fs.readFileSync(path.join(here, f), 'utf8');
async function begin(engine) {
  const playwright = require('playwright'); const serve = http.createServer((q, a) => { const f = path.join(here, 'pages', path.basename(new URL(q.url, 'http://x').pathname)); if (!fs.existsSync(f)) { a.writeHead(404); a.end(); return; } a.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); a.end(fs.readFileSync(f, 'utf8').split('{{other}}').join(`http://localhost:${serve.address().port}`)); });
  await new Promise((go) => serve.listen(0, go)); const port = serve.address().port; const browser = await playwright[engine].launch(); const notes = [];
  const env = (code, world) => {
    const pages = []; const src = { page: code.page || source('page.js'), act: code.act || source('act.js') }; const t = { home: `http://127.0.0.1:${port}/`, other: `http://localhost:${port}/`, world, note: (s) => notes.push(`${engine}, ${world}: ${s}`) };
    t.open = async (name) => { const c = await browser.newContext({ viewport: { width: 412, height: 780 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }); const p = await c.newPage(); pages.push(c); await p.goto(t.home + name, { waitUntil: 'load' }); return p; };
    t.ask = async (p, ask) => { const text = await p.evaluate(`(${src.page})(${JSON.stringify({ world, ...ask })})`); if (typeof text !== 'string') throw new Error(`the answer is no text: ${text}`); const r = JSON.parse(text); if (r.why === 'error') throw new Error(`the reader stumbled: ${r.what}`); return r; };
    t.read = (p, more) => t.ask(p, { do: 'read', ...more }); t.act = async (p, ask) => { const r = JSON.parse(await p.evaluate(`(${src.act})(${src.page},${JSON.stringify({ world, ...ask })})`)); if (r.why === 'error') throw new Error(`the action stumbled: ${r.what}`); return r; };
    if (engine === 'chromium') t.zoom = async (p, by) => { const c = await p.context().newCDPSession(p); await c.send('Emulation.setPageScaleFactor', { pageScaleFactor: by }); await p.waitForTimeout(200); };
    t.close = async () => { for (const c of pages.splice(0)) await c.close(); }; return t;
  };
  return { env, notes, end: async () => { await browser.close(); serve.close(); } };
}
module.exports = { begin, source };
