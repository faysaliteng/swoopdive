'use strict';
/** The reader and the actions in a real browser: ENGINE=chromium (as in Android's WebView) or webkit (as on an iPhone), and there in both ways of calling them. Needs the package playwright, so it runs at GitHub. */
const test = require('node:test'); const { begin } = require('./web.js'); const { checks } = require('./web-checks.js'); const engine = process.env.ENGINE || 'chromium';
test(`pages in ${engine}`, async (t) => {
  const web = await begin(engine);
  for (const world of ['page', 'own']) for (const c of checks) if (!c.only || c.only === world) await t.test(`${world}: ${c.name}`, { timeout: 90000 }, async () => { const e = web.env({}, world); try { await c.run(e); } finally { await e.close(); } });
  for (const n of web.notes) console.log(`  ${n}`); await web.end();
});
