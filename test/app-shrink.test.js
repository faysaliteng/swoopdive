'use strict';
/** The bar when nobody uses it: it shrinks to a small button at the edge, and is there again when the mouse comes to that. The code of the app itself runs here, on a made-up screen (helpers/floating.js). */
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const os = require('os'); const path = require('path');
const { floating } = require('./helpers/floating'); const looks = require('../app/lib/look'); const floats = require('../app/lib/floats'); const { createStore, DEFAULTS } = require('../app/lib/store'); const app = (f) => fs.readFileSync(path.join(__dirname, '..', 'app', f), 'utf8').replace(/\r\n/g, '\n');
const tick = () => new Promise((r) => setImmediate(r)); const start = (o) => { const x = floating(o); x.go = async (ms) => { for (let i = 0; i < ms; i += 50) { x.pass(50); await tick(); } }; x.job = async (o1 = {}) => { x.busy = true; x.toBox({ kind: 'started', task: 'x', ...o1 }); await x.go(400); }; x.over1 = async (e = {}) => { x.busy = false; x.toBox({ kind: 'ended', status: 'done', message: 'Done.', ...e }); await x.go(700); }; return x; };
const small = async (x) => { x.away(); x.hideBar(); await x.go(200); assert.strictEqual(x.shape(), 'small'); };

test('small button: after the time that is chosen, and not before; Never means never', async () => {
  assert.strictEqual(DEFAULTS.shrinkAfter, 60); for (const n of [10, 30, 60, 300, 900]) { const x = start({ settings: { shrinkAfter: n } }); x.showBar(true); await x.go(n * 1000 - 700); assert.strictEqual(x.shape(), 'bar', `${n} s`); await x.go(1200); assert.strictEqual(x.shape(), 'small', `${n} s`); }
  const x = start({ settings: { shrinkAfter: 0 } }); x.showBar(true); await x.go(1200000); assert.strictEqual(x.shape(), 'bar'); x.hideBar(); await x.go(200); assert.strictEqual(x.shape(), 'small', 'its cross leaves the trace all the same');
});

test('bar at rest: until it is due nobody asks the system, and it shrinks at the same moment as before', async () => {
  const x = start({ beats: true }); x.showBar(true); x.away(); await x.go(3000); const n = x.asked; await x.go(40000); const each = (x.asked - n) / 40; assert.ok(each <= 0.3, `${each} questions a second; each goes through three processes on Windows`); await x.go(15500); assert.strictEqual(x.shape(), 'bar', 'before the time'); await x.go(2500); assert.strictEqual(x.shape(), 'small', 'after it'); const m = x.asked; await x.go(60000); assert.ok(x.asked - m <= 2, 'the small button asks nothing either');
  for (const tells of [true, false]) {
    const y = start({ beats: true, tells }); y.showBar(true); y.away(); await y.go(50000); const b = y.box.b; y.to(b.x + 100, b.y + 40); await y.go(1500); y.away(); await y.go(57000); assert.strictEqual(y.shape(), 'bar', `the mouse was on it ten seconds before the time (${tells})`); await y.go(6000); assert.strictEqual(y.shape(), 'small');
    const z = start({ beats: true, tells }); z.showBar(true); const c = z.box.b; z.to(c.x + 100, c.y + 40); await z.go(200000); assert.strictEqual(z.shape(), 'bar', 'as long as the mouse lies on it'); z.away(); await z.go(57000); assert.strictEqual(z.shape(), 'bar'); await z.go(6000); assert.strictEqual(z.shape(), 'small');
    const w = start({ beats: true, tells }); w.showBar(true); w.away(); await w.go(20000); const p = w.box.b; w.to(p.x + 46, p.y + 45); w.grab({ on: true }); w.grab({ moves: true }); w.to(p.x + 46, p.y - 255); await w.go(60); w.grab({ on: false }); await w.go(200); const q = w.box.b; assert.ok(q.y < p.y, 'dragged'); w.away(); await w.go(40000); w.to(q.x + 100, q.y + 40); await w.go(1500); w.away(); await w.go(57000); assert.strictEqual(w.shape(), 'bar', 'the mouse is seen at its new place'); await w.go(6000); assert.strictEqual(w.shape(), 'small');
    const v = start({ beats: true, tells, settings: { floats: 'voice' } }); v.become('voice', true); v.away(); await v.go(50000); v.to(v.spot().x, v.spot().y); await v.go(1500); v.away(); await v.go(56000); assert.strictEqual(v.shape(), 'voice', 'the voice button'); await v.go(7000); assert.strictEqual(v.shape(), 'small');
  }
  const h = start({ beats: true }); h.showBar(true); h.away(); await h.go(5000); h.box.on = false; await h.go(12000); const k = h.asked; const b = h.box.b; for (let i = 0; i < 100; i++) { h.to(b.x + 50 + i, b.y + 40); await h.go(100); } assert.ok(h.asked - k <= 5, `a hidden bar hears nothing of the mouse (${h.asked - k})`);
});

test('small button: it stands at the edge nearest to where the bar was, whole on the screen, and lets every click beside it through', async () => {
  const x = start(); x.showBar(true); const bar = x.box.b; await small(x); const r = 23; assert.deepStrictEqual(x.box.b, { x: bar.x + bar.width / 2 - r, y: 25 + 835 - 2 * r, width: 2 * r, height: 2 * r }); assert.deepStrictEqual([x.through, x.forward, !!x.may, x.keys], [true, true, false, 0], 'and never has the keyboard');
  const d = x.dot(); for (const [dx, dy, on] of [[0, 0, true], [14, 0, true], [0, -14, true], [18, 0, false], [15, 15, false], [22, 22, false]]) { x.away(); await x.go(60); x.to(d.x + dx, d.y + dy); await x.go(60); assert.strictEqual(!x.through, on, `${dx},${dy}`); }
  const A = { x: 1440, y: -200, width: 1920, height: 1080 }; for (const size of [60, 100, 140]) for (const [was, edge] of [[{ x: 1500, y: 100, width: 300, height: 100 }, 'left'], [{ x: 3000, y: 200, width: 300, height: 100 }, 'right'], [{ x: 2300, y: -180, width: 300, height: 100 }, 'top'], [{ x: 2300, y: 760, width: 300, height: 100 }, 'bottom'], [{ x: 3100, y: 740, width: 260, height: 140 }, 'right,bottom']]) {
    const s = looks.smallSpot({ ...looks.LOOK, barSize: size }, A, was); const w = s.window; assert.ok(w.x >= A.x && w.y >= A.y && w.x + w.width <= A.x + A.width && w.y + w.height <= A.y + A.height, JSON.stringify([size, was, w])); const at = { left: w.x === A.x, right: w.x + w.width === A.x + A.width, top: w.y === A.y, bottom: w.y + w.height === A.y + A.height }; assert.ok(edge.split(',').some((e) => at[e]), JSON.stringify([size, edge, w]));
  }
  assert.deepStrictEqual([60, 80, 100, 140].map((n) => looks.width('small', { ...looks.LOOK, barSize: n })), [36, 36, 46, 64], 'large enough to be hit at every size');
});

test('small button: the mouse has to stay on it for a moment; then the bar is there again, at the same place, and shrinks again after the time', async () => {
  const x = start(); x.showBar(true); const bar = x.box.b; await small(x); const d = x.dot(); for (let i = 0; i < 12; i++) { x.to(d.x - 60 + i * 10, d.y); await x.go(20); if (i % 2) await tick(); } x.away(); await x.go(300); assert.strictEqual(x.shape(), 'small', 'a mouse that only passes');
  x.onDot(); await x.go(100); assert.strictEqual(x.shape(), 'small'); await x.go(200); assert.strictEqual(x.shape(), 'bar'); assert.deepStrictEqual(x.box.b, bar); assert.strictEqual(x.through, false); assert.strictEqual(x.keys, 0, 'the keyboard stays where it is');
  x.to(bar.x + 100, bar.y + 40); await x.go(200000); assert.strictEqual(x.shape(), 'bar', 'as long as the mouse is on it'); x.away(); await x.go(59000); assert.strictEqual(x.shape(), 'bar'); await x.go(1500); assert.strictEqual(x.shape(), 'small');
});

test('small button: a mouse that lies where it appears opens nothing until it moves, so nothing comes and goes all night', async () => {
  const x = start({ settings: { shrinkAfter: 10 } }); x.showBar(true); await small(x); x.to(x.dot().x, x.dot().y + 10); await x.go(300); assert.strictEqual(x.shape(), 'bar'); await x.go(11000); assert.strictEqual(x.shape(), 'small', 'the mouse lies below the bar, where the button comes'); await x.go(600000); assert.strictEqual(x.shape(), 'small'); x.mouse = { x: x.mouse.x + 5, y: x.mouse.y }; await x.go(400); assert.strictEqual(x.shape(), 'bar');
});

test('small button: writing, a list, the menu, talking, a question and a bar in the hand keep the bar; an empty field gives the keyboard back', async () => {
  const x = start({ settings: { shrinkAfter: 10 } }); const keeps = async (what, on, off) => { x.showBar(true); await on(); await x.go(30000); assert.notStrictEqual(x.shape(), 'small', what); await off(); await x.go(11000); assert.strictEqual(x.shape(), 'small', `${what}, and after it`); };
  await keeps('a list', () => x.listAis(true), () => x.listAis(false)); await keeps('the menu', () => x.barMenu(), () => x.closed()); await keeps('talking', () => { x.listening = 'bar'; }, () => { x.listening = ''; }); await keeps('a question that waits', () => { x.holds = true; }, () => { x.holds = false; }); await keeps('standby', () => { x.standby = true; }, () => { x.standby = false; }); await keeps('facts', () => { x.facts = true; }, () => { x.facts = false; });
  await keeps('words that are not sent', async () => { await x.write(true); x.type(true); }, () => x.type(false)); assert.strictEqual(x.writes(), false); assert.strictEqual(x.may, false, 'the keyboard is not in the small button');
  x.showBar(true); await x.write(true); x.type(false); await x.go(11000); assert.deepStrictEqual([x.shape(), x.may], ['small', false], 'the cursor stood in an empty field');
});

test('small button: the shortcut, a click, a voice that calls and something to tell bring the bar; the card and the window that listen do not', async () => {
  const x = start(); x.showBar(true); await small(x); x.toggleBar(); await tick(); assert.strictEqual(x.shape(), 'bar', 'the shortcut'); assert.strictEqual(x.writes(), true); await small(x); x.grow(); assert.strictEqual(x.shape(), 'bar', 'a click'); await small(x);
  for (const from of ['card', 'win']) { x.listening = from; await x.go(1000); assert.strictEqual(x.shape(), 'small', from); } x.listening = 'wake'; await x.go(400); assert.strictEqual(x.shape(), 'bar', 'called by its name'); x.listening = ''; await small(x); x.standby = true; await x.go(2000); assert.strictEqual(x.shape(), 'small', 'closed on standby it stays small'); x.standby = false; x.toBox({ kind: 'noted', text: 'I noted that.' }); assert.strictEqual(x.shape(), 'bar', 'there is something to read');
  assert.match(app('main.js'), /payload\.open && shape === 'small'\) grow\(\)/); assert.match(app('ui/box.js'), /if \(tiny\) \{ if \(!moves\) api\.call\('near', \{ open: true \}\); return; \}/);
});

test('small button: dragged, it stays where it was put, also after a restart, and the bar comes there; the bar dragged, it follows the bar again', async () => {
  const x = start(); x.showBar(true); await small(x); const drag = async (px, py) => { const b = x.box.b; x.to(b.x + b.width / 2, b.y + b.height / 2); x.grab({ on: true }); x.grab({ moves: true }); x.to(px, py); await x.go(60); x.grab({ on: false }); await x.go(1000); }; await drag(300, 400); assert.strictEqual(x.shape(), 'small', 'the hand that puts it there does not open it'); assert.deepStrictEqual([x.dot().x, x.dot().y, x.store.settings().smallAt], [300, 400, '300,400']);
  x.away(); await x.go(100); x.onDot(); await x.go(300); const b = x.box.b; assert.ok(x.shape() === 'bar' && b.x < 300 && b.x + b.width > 300 && b.y < 400 && b.y + b.height > 400, JSON.stringify(b)); const again = start({ dir: x.dir }); again.showBar(true); await small(again); assert.deepStrictEqual([again.dot().x, again.dot().y], [300, 400], 'after a restart');
  await drag(700, 200); x.away(); await small(x); assert.strictEqual(x.store.settings().smallAt, ''); assert.strictEqual(x.dot().y, 25 + 23, 'the bar is near the upper edge now'); await drag(5000, 5000); assert.deepStrictEqual([x.dot().x, x.dot().y], [1440 - 23, 860 - 23], 'never off the screen'); const w = x.box.b; assert.ok(w.x + w.width <= 1440 && w.y + w.height <= 860);
});

test('bar: two changes of shape, one right after the other, never leave an unseen window behind', async () => {
  const x = start({ calm: false }); x.showBar(true); await x.go(500); await small(x); await x.go(500); x.askLoud(true); await x.go(20); assert.strictEqual(x.box.see, 0); x.askLoud(false); await x.go(1000); assert.deepStrictEqual([x.shape(), x.box.see], ['bar', 1]); x.hideBar(); await x.go(30); await x.job(); await x.go(1000); assert.deepStrictEqual([x.shape(), x.box.see], ['box', 1]);
});

test('small button: a second screen, and one that is taken away', async () => {
  const two = { x: 1440, y: 0, width: 1920, height: 1080 }; const x = start({ screens: [{ x: 0, y: 25, width: 1440, height: 835 }, two], settings: { smallAt: '3000,500' } }); x.showBar(true); await small(x); assert.deepStrictEqual([x.dot().x, x.dot().y], [3000, 500]); x.screens = [x.screens[0]]; x.set(x.spotFor('small')); assert.deepStrictEqual([x.dot().x, x.dot().y], [1417, 500]); x.screens = [x.screens[0], two]; x.spotFor('small'); assert.strictEqual(x.dot().x, 3000, 'it is there again with the screen');
  assert.match(app('main.js'), /screen\.on\(n, \(\) => \{ if \(paper\) paper\.settle\(\); if \(ROUND\.includes\(shape\) &&/);
});

test('small button: while a job runs the box stays as it is chosen; closed, or where nothing is wanted beside the work, the button is there and its ring turns', async () => {
  const x = start({ settings: { shrinkAfter: 10 } }); x.showBar(true); await small(x); await x.job(); assert.strictEqual(x.shape(), 'box'); await x.go(120000); assert.strictEqual(x.shape(), 'box'); x.hideBar(); await x.go(200); assert.strictEqual(x.shape(), 'small'); await x.go(60000); assert.strictEqual(x.shape(), 'small'); x.onDot(); await x.go(300); assert.strictEqual(x.shape(), 'box'); x.away(); await x.go(60000); assert.strictEqual(x.shape(), 'box'); await x.over1(); assert.strictEqual(x.shape(), 'bar'); await x.go(9000); assert.strictEqual(x.shape(), 'bar', 'the answer can be read'); await x.go(5000); assert.strictEqual(x.shape(), 'small');
  const y = start({ settings: { beside: 'none' } }); y.showBar(true); await y.job(); assert.strictEqual(y.shape(), 'small'); y.away(); await y.go(100); y.onDot(); await y.go(300); assert.strictEqual(y.shape(), 'box', 'under the mouse it shows what it does'); y.away(); await y.go(61000); assert.strictEqual(y.shape(), 'small'); y.toBox({ kind: 'confirm', reason: 'x' }); assert.strictEqual(y.shape(), 'box', 'a question is seen whole'); await y.go(120000); assert.strictEqual(y.shape(), 'box'); y.toBox({ kind: 'step', did: 'x' }); await y.go(100); assert.strictEqual(y.shape(), 'small'); await y.over1(); assert.strictEqual(y.shape(), 'bar');
  assert.match(app('ui/style.css'), /\.busy \.orb::before \{[^}]*animation: round/, 'the ring of the sign'); const z = start(); z.showBar(true); await small(z); z.busy = true; z.toBox({ kind: 'started', quick: true }); await z.go(500); assert.strictEqual(z.shape(), 'small', 'a simple command takes no place'); await z.over1(); assert.strictEqual(z.shape(), 'bar');
});

test('small button: the voice button leaves the same trace, and comes back out of it', async () => {
  const x = start({ settings: { floats: 'voice', shrinkAfter: 30 } }); x.showBar(true); assert.strictEqual(x.shape(), 'voice'); const v = x.spot(); await x.go(31000); assert.strictEqual(x.shape(), 'small'); const d = x.dot(); assert.ok(Math.hypot(d.x - v.x, d.y - v.y) < 60, JSON.stringify([d, v])); x.onDot(); await x.go(300); assert.strictEqual(x.shape(), 'voice'); assert.deepStrictEqual([x.spot().x, x.spot().y], [v.x, v.y]); x.away(); await x.go(29000); assert.strictEqual(x.shape(), 'voice'); await x.go(2000); assert.strictEqual(x.shape(), 'small');
});

test('small button: who wants nothing to float has none, and a desktop that cannot show it keeps the bar', async () => {
  const x = start({ settings: { floats: 'none', beside: 'none' } }); x.showBar(true); x.hideBar(); await x.go(300); assert.strictEqual(x.shape(), 'nothing'); await x.job(); assert.strictEqual(x.shape(), 'nothing'); await x.over1(); await x.go(60000); assert.strictEqual(x.shape(), 'nothing');
  const y = start({ env: { WAYLAND_DISPLAY: 'wayland-0' }, settings: { shrinkAfter: 10 } }); y.showBar(true); await y.go(60000); assert.strictEqual(y.shape(), 'bar'); y.hideBar(); assert.strictEqual(y.shape(), 'nothing', 'the cross closes it, as ever'); y.barMenu(); assert.deepStrictEqual(y.menu.filter((m) => m.label).map((m) => m.label), ['Settings and history…']); const z = start(); z.showBar(true); await small(z); z.store.set({ floats: 'none' }); z.dress(z.store.settings()); assert.strictEqual(z.shape(), 'nothing', 'chosen while it is small');
});

test('small button: SwoopDive clicks beneath it, and “Are you OK?” comes out of it', async () => {
  const x = start(); x.showBar(true); await small(x); const d = x.dot(); await x.makeWay([{ x: d.x - 100, y: d.y }]); assert.strictEqual(x.box.see, 1); x.makeWay([{ x: d.x, y: d.y }]); assert.strictEqual(x.box.see, 0.3); await x.go(1000); assert.strictEqual(x.box.see, 1); x.askLoud(true); assert.strictEqual(x.shape(), 'ask'); await x.go(300); assert.strictEqual(x.shape(), 'ask'); x.askLoud(false); await x.go(300); assert.strictEqual(x.shape(), 'bar');
});

test('bar: a right click shrinks it, or opens the setting that says when', async () => {
  const x = start(); x.showBar(true); x.barMenu(); assert.deepStrictEqual(x.menu.filter((m) => m.label).map((m) => m.label), ['Shrink to the small button', 'When it shrinks…', 'Settings and history…']); x.menu[0].click(); x.closed(); await x.go(200); assert.strictEqual(x.shape(), 'small'); x.barMenu(); assert.strictEqual(x.menu[0].label, 'Open the bar'); x.menu[1].click(); assert.ok(x.open); assert.deepStrictEqual(x.window[x.window.length - 1], { kind: 'goto', page: 'look-bar', set: 'shrinkAfter' });
  assert.match(app('ui/app.js'), /if \(e\.set\) return find\.go\(\{ e: \$\(e\.set\) \}\);/); assert.match(app('ui/box.js'), /addEventListener\('contextmenu', [^\n]*api\.call\('menu'\)/); assert.match(app('main.js'), /'micHide', 'ai', 'menu'\]\.includes\(op\)/);
});

test('small button: one setting, on top of its group; the tick for invisible is gone, and an old file is carried over', () => {
  const html = app('ui/index.html'); const card = html.slice(html.indexOf('<section id="bar-card"'), html.indexOf('</section>', html.indexOf('<section id="bar-card"'))); assert.strictEqual((card.match(/class="set"/g) || []).length > 8, true); assert.ok(card.indexOf('id="shrinkAfter"') < card.indexOf('id="floats"'), 'on top'); assert.deepStrictEqual([.../<select id="shrinkAfter">(.*?)<\/select>/.exec(card)[1].matchAll(/value="(\d+)">([^<]+)/g)].map((m) => [Number(m[1]), m[2]]), [[0, 'Never'], [10, 'After 10 seconds'], [30, 'After 30 seconds'], [60, 'After 1 minute'], [300, 'After 5 minutes'], [900, 'After 15 minutes']]);
  for (const w of ['hide', 'small', 'shrink', 'button', 'inactivity', 'seconds', 'minutes']) assert.match(card.slice(card.indexOf('id="shrinks"'), card.indexOf('</label>', card.indexOf('id="shrinks"'))), new RegExp(`data-words="[^"]*\\b${w}\\b`), w); for (const f of ['ui/index.html', 'ui/look.js', 'ui/style.css', 'ui/box.js', 'main.js']) assert.ok(!/bar-fades|fadeTold|#box\.away/.test(app(f)), f);
  const old = (file) => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shrink-')); fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify(file)); return createStore({ dir }).settings(); }; assert.strictEqual(old({ barFades: false }).shrinkAfter, 0, 'it was to stay in sight'); assert.strictEqual(old({ barFades: true }).shrinkAfter, 60); assert.strictEqual(old({ speed: 'fast' }).shrinkAfter, 60); assert.strictEqual(old({ barFades: false, shrinkAfter: 30 }).shrinkAfter, 30); assert.strictEqual(old({ boxStays: false }).floats, 'none'); assert.ok(!('barFades' in old({ barFades: false }))); for (const bad of [5, '60', -1, null]) assert.strictEqual(old({ shrinkAfter: bad }).shrinkAfter, 60, String(bad)); assert.strictEqual(old({ smallAt: 'x' }).smallAt, '');
  assert.deepStrictEqual([['bar', 'none'], ['voice', 'none'], ['none', 'none'], ['bar', 'box']].map(([f, b]) => floats.works({ floats: f, beside: b })), ['small', 'voice', 'none', 'box']); assert.strictEqual(floats.works({ floats: 'bar', beside: 'none' }, false), 'none');
});

test('bar: how long there is something to read in it', () => {
  const main = app('main.js'); const reads = new Function(`${main.slice(main.indexOf('const READS'), main.indexOf('\n', main.indexOf('const reads =')))}; return reads;`)();
  assert.deepStrictEqual([{ kind: 'ended' }, { kind: 'step' }, { kind: 'schedule' }, { kind: 'schedule', text: 'x' }, { kind: 'standby', report: [1] }, { kind: 'voice', listening: false }, { kind: 'voice', error: 'x' }, { kind: 'voice_did', why: 'x' }, { kind: 'voice_did', did: 'run' }].map(reads), [12000, 0, 0, 20000, 60000, 0, 10000, 10000, 0]);
});

test('box: beside a job it is thin glass; it is solid under the mouse, while it asks, and at the end, and for those who want less to shine through', () => {
  const css = app('ui/style.css'); const at = css.indexOf('#box.work:is('); const rule = css.slice(at, css.indexOf('}', at)); for (const c of ['.ask', '.good', '.bad', '.held', ':hover', ':focus-within']) assert.ok(rule.includes(c), c);
  assert.match(rule, /--bar: var\(--thin\); --bar-low: var\(--thin-low\)/); const see = [...css.matchAll(/--thin(?:-low)?: rgba\([^)]*, (\.\d+)\)/g)].map((m) => Number(m[1])); assert.strictEqual(see.length, 10, 'five themes of glass; high contrast has none'); for (const n of see) assert.ok(n >= 0.35 && n <= 0.6, String(n)); assert.ok((rule.match(/0 0 \d+px var\(--halo\)/g) || []).length >= 3, 'the letters bring their own dark ground');
  assert.match(css.slice(css.lastIndexOf('@media', at), at), /prefers-reduced-transparency: no-preference\) and \(prefers-contrast: no-preference\) \{/, 'forced colours come with a wish for contrast in every web view that has them');
});

test('API keys: all services stand there by name, those most people have first; one press opens the form with it chosen, and the search leaves only what fits', () => {
  const js = app('ui/app.js').replace(/\r\n/g, '\n'); const at = js.indexOf('const FIRST ='); const code = js.slice(at, js.indexOf('\n}\n', at) + 2); const { SERVICES } = require('../src/services'); const did = []; let shown = []; const els = { 'ai-chips': { replaceChildren: (...x) => { shown = x; } }, 'service-find': { value: '' }, 'service-none': {} };
  const run = new Function('S', '$', 'button', 'form', 'brands', `${code} return chips;`)({ catalog: SERVICES }, (id) => els[id], (text, f) => ({ text, f, prepend(m) { this.mark = m; } }), (on, o) => did.push(o.id), { forName: (n) => `mark of ${n}` }); run(); const names = shown.map((x) => x.text);
  assert.deepStrictEqual(names.slice(0, 5), ['OpenAI', 'Google Gemini', 'Anthropic', 'OpenRouter', 'DeepSeek']); assert.strictEqual(names[names.length - 1], 'Another address'); assert.strictEqual(new Set(names).size, names.length); assert.strictEqual(names.length - 1, SERVICES.filter((x) => !x.local && !/-chat$/.test(x.id)).length, 'none is left out'); shown[4].f(); shown[shown.length - 1].f(); assert.deepStrictEqual(did, ['deepseek', 'other']); assert.deepStrictEqual([shown[4].mark, shown[shown.length - 1].mark], ['mark of DeepSeek', undefined]);
  els['service-find'].value = 'kimi'; run(); assert.deepStrictEqual(shown.map((x) => x.text), ['Moonshot (Kimi)', 'Another address']); assert.strictEqual(els['service-none'].hidden, true); els['service-find'].value = 'no such one'; run(); assert.strictEqual(shown.length, 1); assert.match(els['service-none'].textContent, /Another address/); for (const s of SERVICES) assert.match(s.get, /^https:\/\//, s.id);
});

const { measured, skip } = require('./helpers/measure');
test('small button: in every size, theme and design, with letters and a screen of 100 and 150 %, in every state: 30 points and more, in the middle of its window, nothing cut or beside it, its ring turns only while a job runs, and it is seen on white, on black and on grey', { skip, timeout: 210000 }, async () => {
  const { list } = await measured('small-page.js'); assert.deepStrictEqual(list.filter((x) => x.bad.length).map((x) => `${x.name}, ${x.size} %, screen ${x.screen}, letters ${x.letters}, ${x.theme}, ${x.design}, ${x.barSeen} % opaque ${x.media}: ${x.bad.join('; ')}`), []); assert.ok(list.length >= 3000, `${list.length} measured`);
  const pale = list.filter((x) => x.on && (x.barSeen === 100 || /contrast|forced/.test(x.media))).flatMap((x) => Object.entries(x.on).filter(([, part]) => part < 12).map(([ground, part]) => `${x.theme}, ${x.design}, ${x.size} %${x.media ? `, ${x.media}` : ''}: only ${part} % of it stands out on ${ground}`)); assert.deepStrictEqual(pale, []);
});
