'use strict';
/** The bar when nobody uses it: invisible, lets the mouse through, and is back when it is wanted. */
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const path = require('path');
const { makeFade } = require('../app/lib/fade'); const app = (f) => fs.readFileSync(path.join(__dirname, '..', 'app', f), 'utf8');

const bar = (o = {}) => {
  const x = { on: true, used: false, seen: true, at: null, t: 0, did: [], first: 0, ...o };
  const fade = makeFade({ on: () => x.on, used: () => x.used, seen: () => x.seen, at: () => x.at, show: (a) => x.did.push(a ? 'gone' : 'there'), first: () => { const ms = x.first; x.first = 0; return ms; }, now: () => x.t });
  x.pass = (ms) => { for (const end = x.t + ms; x.t < end;) { x.t += 300; fade.look(); } }; return Object.assign(x, { fade });
};

test('bar: three seconds after its last use it is gone, once, and a use brings it back at once', () => {
  const x = bar(); x.pass(2700); assert.deepStrictEqual(x.did, []); x.pass(600); assert.deepStrictEqual(x.did, ['gone']); x.pass(6000); assert.deepStrictEqual(x.did, ['gone']);
  x.fade.use(); assert.deepStrictEqual(x.did, ['gone', 'there']); assert.strictEqual(x.fade.away(), false); x.pass(2700); assert.strictEqual(x.fade.away(), false); x.pass(600); assert.strictEqual(x.fade.away(), true);
});

test('bar: while it is used it stays, however long that takes; what is to be read stays longer', () => {
  const x = bar({ used: true }); x.pass(60000); assert.deepStrictEqual(x.did, []); x.used = false; x.pass(2700); assert.deepStrictEqual(x.did, []); x.pass(600); assert.deepStrictEqual(x.did, ['gone']);
  x.fade.use(12000); x.pass(14700); assert.strictEqual(x.fade.away(), false); x.pass(600); assert.strictEqual(x.fade.away(), true); x.used = true; x.pass(300); assert.strictEqual(x.fade.away(), false, 'a job or a question that begins shows it');
});

test('bar: it is back where the mouse rests, not under a mouse on its way, and stays as long as the mouse is there', () => {
  const x = bar(); x.pass(3300); for (let i = 0; i < 20; i++) { x.at = { x: 100 + i * 20, y: 50 }; x.pass(300); } assert.strictEqual(x.fade.away(), true, 'on its way'); x.at = null; x.pass(300);
  x.at = { x: 200, y: 50 }; x.pass(600); assert.strictEqual(x.fade.away(), true); x.at = { x: 201, y: 51 }; x.pass(300); assert.strictEqual(x.fade.away(), false, 'it rests'); x.pass(30000); assert.strictEqual(x.fade.away(), false); x.at = null; x.pass(3300); assert.strictEqual(x.fade.away(), true);
});

test('bar: switched off it never goes, and switching it off or closing the bar leaves nothing invisible behind', () => {
  const x = bar({ on: false }); x.pass(30000); assert.deepStrictEqual(x.did, []); x.on = true; x.pass(3300); assert.strictEqual(x.fade.away(), true); x.on = false; x.pass(300); assert.strictEqual(x.fade.away(), false);
  const y = bar(); y.pass(3300); y.seen = false; y.pass(300); assert.deepStrictEqual(y.did, ['gone', 'there']); y.pass(30000); y.seen = true; y.pass(600); assert.strictEqual(y.fade.away(), false, 'shown again it is there');
});

test('bar: before it goes for the very first time it says so, with time to read it', () => {
  const x = bar({ first: 9000 }); x.pass(3300); assert.deepStrictEqual(x.did, []); x.pass(8100); assert.deepStrictEqual(x.did, []); x.pass(1200); assert.deepStrictEqual(x.did, ['gone']);
});

test('bar: the app takes every use into account, lets the mouse through, and takes no click there itself', () => {
  const main = app('main.js'); const code = main.slice(main.indexOf('const fade = '), main.indexOf('const READS'));
  for (const use of ["!['bar', 'voice'].includes(shape)", 'opened', 'writes', 'asked', '!!held', 'picking', 'service.busy()', 'service.holds()', 'service.facts()', 'voice.status().listening', 'service.absent.standby.on()', 'service.absent.watch.on()', 'service.schedule.show()']) assert.ok(code.includes(use), use);
  assert.match(code, /solid\(\); toBoxWindow\(\{ kind: 'away', on: away \}\); pass\(\);/); assert.match(main, /function pass\(\) \{[\s\S]{0,260}const away = passes \|\| fade\.away\(\); const on = away \|\|/); assert.match(main, /setInterval\(\(\) => fade\.look\(\), 300\)/); assert.match(main, /WAYLAND_DISPLAY && process\.env\.XDG_SESSION_TYPE !== 'wayland'/, 'where nothing could bring it back it stays');
  for (const f of ['function showBar(', 'function become(']) { const i = main.indexOf(f); assert.ok(main.slice(i, i + 260).includes('fade.use()'), f); } assert.match(main, /box\.isVisible\(\) && !fade\.away\(\) && !service\.busy\(\)\)\) showWindow\(\)/);
  const reads = new Function(`${main.slice(main.indexOf('const READS'), main.indexOf('\n', main.indexOf('const reads =')))}; return reads;`)();
  assert.deepStrictEqual([{ kind: 'ended' }, { kind: 'step' }, { kind: 'schedule' }, { kind: 'schedule', text: 'x' }, { kind: 'standby', report: [1] }, { kind: 'voice', listening: false }, { kind: 'voice', error: 'x' }, { kind: 'voice_did', why: 'x' }, { kind: 'voice_did', did: 'run' }].map(reads), [12000, 0, 0, 20000, 60000, 0, 10000, 10000, 0]);
  const { DEFAULTS = null } = require('../app/lib/store'); if (DEFAULTS) assert.strictEqual(DEFAULTS.barFades, true); assert.match(app('ui/index.html'), /id="bar-fades"/); assert.match(app('ui/look.js'), /'bar-fades': 'barFades'/);
});

test('box: beside a job it is thin glass; it is solid under the mouse, while it asks, and at the end, and for those who want less to shine through', () => {
  const css = app('ui/style.css'); const at = css.indexOf('#box.work:is('); const rule = css.slice(at, css.indexOf('}', at)); for (const c of ['.ask', '.good', '.bad', '.held', ':hover', ':focus-within']) assert.ok(rule.includes(c), c);
  assert.match(rule, /--bar: var\(--thin\); --bar-low: var\(--thin-low\)/); const see = [...css.matchAll(/--thin(?:-low)?: rgba\([^)]*, (\.\d+)\)/g)].map((m) => Number(m[1])); assert.strictEqual(see.length, 10, 'five themes of glass; high contrast has none'); for (const n of see) assert.ok(n >= 0.35 && n <= 0.6, String(n)); assert.ok((rule.match(/0 0 \d+px var\(--halo\)/g) || []).length >= 3, 'the letters bring their own dark ground');
  assert.match(css.slice(css.lastIndexOf('@media', at), at), /prefers-reduced-transparency: no-preference\) and \(prefers-contrast: no-preference\) and \(forced-colors: none/); assert.match(css, /#box\.away \{ opacity: 0 !important;/, 'whatever opacity the user has chosen');
});

test('API keys: all services stand there by name, those most people have first; one press opens the form with it chosen, and the search leaves only what fits', () => {
  const js = app('ui/app.js').replace(/\r\n/g, '\n'); const at = js.indexOf('const FIRST ='); const code = js.slice(at, js.indexOf('\n}\n', at) + 2); const { SERVICES } = require('../src/services'); const did = []; let shown = []; const els = { 'ai-chips': { replaceChildren: (...x) => { shown = x; } }, 'service-find': { value: '' }, 'service-none': {} };
  const run = new Function('S', '$', 'button', 'form', 'brands', `${code} return chips;`)({ catalog: SERVICES }, (id) => els[id], (text, f) => ({ text, f, prepend(m) { this.mark = m; } }), (on, o) => did.push(o.id), { forName: (n) => `mark of ${n}` }); run(); const names = shown.map((x) => x.text);
  assert.deepStrictEqual(names.slice(0, 5), ['OpenAI', 'Google Gemini', 'Anthropic', 'OpenRouter', 'DeepSeek']); assert.strictEqual(names[names.length - 1], 'Another address'); assert.strictEqual(new Set(names).size, names.length); assert.strictEqual(names.length - 1, SERVICES.filter((x) => !x.local && !/-chat$/.test(x.id)).length, 'none is left out'); shown[4].f(); shown[shown.length - 1].f(); assert.deepStrictEqual(did, ['deepseek', 'other']); assert.deepStrictEqual([shown[4].mark, shown[shown.length - 1].mark], ['mark of DeepSeek', undefined]);
  els['service-find'].value = 'kimi'; run(); assert.deepStrictEqual(shown.map((x) => x.text), ['Moonshot (Kimi)', 'Another address']); assert.strictEqual(els['service-none'].hidden, true); els['service-find'].value = 'no such one'; run(); assert.strictEqual(shown.length, 1); assert.match(els['service-none'].textContent, /Another address/); for (const s of SERVICES) assert.match(s.get, /^https:\/\//, s.id);
});
