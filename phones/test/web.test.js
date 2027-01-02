'use strict';
/** The reader and the actions in a real browser: ENGINE=chromium (as in Android's WebView) or webkit (as on an iPhone), and there in both ways of calling them. Needs the package playwright, so it runs at GitHub. */
const test = require('node:test'); const assert = require('node:assert/strict'); const { begin, source } = require('./web.js'); const { checks } = require('./web-checks.js'); const engine = process.env.ENGINE || 'chromium';
test(`pages in ${engine}`, async (t) => {
  const web = await begin(engine);
  for (const world of ['page', 'own']) for (const c of checks) if (!c.only || c.only === world) await t.test(`${world}: ${c.name}`, { timeout: 90000 }, async () => { const e = web.env({}, world); try { await c.run(e); } finally { await e.close(); } });
  // The browser's own script engine: the one of Android's WebView, and the one of an iPhone.
  await t.test('the rules for sending and the orders without an AI: every case gets the same answer', { timeout: 120000 }, async () => {
    const p = await web.env({}, 'page').open('words.html'); await p.evaluate(`window.rules = ${source('rules.js').replace(/^[\s\S]*?var swoopRules = /, '').replace(/;\s*$/, '')}; 0`); const all = JSON.parse(source('cases/cases.json'));
    const got = await p.evaluate((cases) => { const from = performance.now(); const a = cases.map((c) => window.rules(JSON.stringify(c.ask))); return { a, ms: performance.now() - from }; }, all.cases); const wrong = all.cases.filter((c, i) => got.a[i] !== all.answers[c.gives]); console.log(`  ${engine}: ${got.a.length} answers, ${wrong.length} wrong, ${Math.round(got.ms)} ms`); assert.ok(got.a.length > 3400); assert.deepEqual(wrong.slice(0, 3), []);
  });
  for (const n of web.notes) console.log(`  ${n}`); await web.end();
});
