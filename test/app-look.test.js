'use strict';
/** The look of the bar and the window (Settings, Floating bar): what is kept, what fits on the screen, and that a question is seen whatever was chosen. */
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const os = require('os'); const path = require('path'); const vm = require('vm');
const app = (f) => fs.readFileSync(path.join(__dirname, '..', 'app', f), 'utf8').replace(/\r\n/g, '\n'); const looks = require('../app/lib/look'); const { createStore, DEFAULTS } = require('../app/lib/store');
const folder = () => fs.mkdtempSync(path.join(os.tmpdir(), 'swoopdive-look-')); const part = (from, to) => { const m = app('main.js'); const i = m.indexOf(from); assert.ok(i >= 0, from); return m.slice(i, m.indexOf(to, i)); };

test('look: at first today’s blue glass at 100 %, a smaller bar and a narrower box than before', () => {
  for (const k of looks.KEYS) assert.strictEqual(DEFAULTS[k], looks.LOOK[k], k); assert.deepStrictEqual(looks.LOOK, { floats: 'bar', beside: 'box', boxSide: 'right', barSize: 100, barSeen: 100, boxWide: 'normal', boxShows: 'all', asksAt: 'top', theme: 'ocean', design: 'glass' });
  assert.ok(looks.width('bar') <= 460, 'it was 580'); assert.ok(looks.width('box') >= 300 && looks.width('box') <= 320, 'it was 420'); assert.ok(looks.width('box', { boxWide: 'narrow' }) < looks.width('box') && looks.width('box', { boxWide: 'wide' }) < 420); assert.ok(looks.CHOICES.theme.length >= 6);
});

test('look: every value is checked, kept over a restart, and taken back by the factory settings; an old file without them loads well', () => {
  const dir = folder(); const make = () => createStore({ dir }); let s = make(); const mine = { floats: 'voice', beside: 'text', boxSide: 'left', barSize: 65, barSeen: 45, boxWide: 'narrow', boxShows: 'step', asksAt: 'box', theme: 'light', design: 'minimal' };
  s.set(mine); s = make(); assert.deepStrictEqual(looks.lookOf(s.settings()), mine); for (const [k, list] of Object.entries(looks.CHOICES)) for (const v of list) assert.strictEqual(s.set({ [k]: v })[k], v);
  for (const [k, [low, high]] of Object.entries(looks.RANGE)) { assert.strictEqual(s.set({ [k]: low })[k], low); assert.strictEqual(s.set({ [k]: high })[k], high); assert.strictEqual(s.set({ [k]: 77.4 })[k], 77); for (const bad of [low - 1, high + 1, NaN, Infinity, '90', null, {}, 0, -100]) assert.strictEqual(s.set({ [k]: bad })[k], 100, `${k}: ${String(bad)}`); }
  for (const k of Object.keys(looks.CHOICES)) for (const bad of ['', 'x', 1, null, ['ocean'], 'constructor']) assert.strictEqual(s.set({ [k]: bad })[k], looks.LOOK[k], `${k}: ${String(bad)}`);
  s.set(mine); const file = path.join(dir, 'settings.json'); const was = fs.readFileSync(file, 'utf8'); assert.deepStrictEqual(looks.lookOf(s.check({ barSize: 120, theme: 'nothing' })), { ...mine, barSize: 120, theme: 'ocean' }); assert.strictEqual(fs.readFileSync(file, 'utf8'), was, 'trying keeps nothing'); assert.strictEqual(s.settings().barSize, 65);
  s.reset(); assert.deepStrictEqual(looks.lookOf(make().settings()), looks.LOOK); const old = folder(); fs.writeFileSync(path.join(old, 'settings.json'), JSON.stringify({ speed: 'fast', shrinkAfter: 30 })); const o = createStore({ dir: old }).settings(); assert.deepStrictEqual([o.speed, o.shrinkAfter, looks.lookOf(o)], ['fast', 30, looks.LOOK]);
});

test('look: the log names each of them in words', () => {
  const js = app('lib/log-words.js'); const { fromCall } = require('../app/lib/log-words'); for (const k of looks.KEYS) assert.match(js, new RegExp(`${k}: '[A-Z]`), k); const [[, d]] = fromCall('set', { theme: 'forest', barSize: 80 }, { ok: true }); assert.match(d.text, /Theme: forest/); assert.match(d.text, /Size of the bar in percent: 80/);
});

const place = (s, area, at = {}) => {
  const box = { isVisible: () => true, getBounds: () => ({ x: area.x + 10, y: area.y + 10, width: 100, height: 100 }) }; const screen = { getDisplayMatching: () => ({ workArea: area }), getCursorScreenPoint: () => ({ x: 0, y: 0 }) };
  return new Function('box', 'screen', 'looks', 'fade', 's', 'at', 'h', `${part('let worn =', 'const set = ')} worn = looks.lookOf(s); ${part('function spotFor(kind)', '\n/**')}; tall = h; Object.assign(putAt, at); return spotFor;`)(box, screen, looks, {}, s, at, Math.min(area.height, looks.most('box', s)));
};
test('look: in every size and width the bar and the box stand whole on the screen, wherever they were dragged', () => {
  for (const area of [{ x: 0, y: 25, width: 1512, height: 920 }, { x: 0, y: 0, width: 1024, height: 728 }, { x: -1280, y: -200, width: 1280, height: 680 }]) for (const barSize of [60, 75, 100, 125, 140]) for (const boxWide of looks.CHOICES.boxWide) for (const boxShows of looks.CHOICES.boxShows) for (const at of [{}, { bar: [area.x - 300, area.y - 300], box: [area.x - 300, area.y - 300] }, { bar: [area.x + area.width, area.y + area.height], box: [area.x + area.width, area.y + area.height] }]) {
    const spot = place({ barSize, boxWide, boxShows }, area, at); for (const kind of ['bar', 'box', 'ask']) { const r = spot(kind); const what = JSON.stringify([area, barSize, boxWide, boxShows, at, kind, r]); assert.ok(r.x >= area.x && r.y >= area.y && r.x + r.width <= area.x + area.width && r.y + r.height <= area.y + area.height, what); assert.strictEqual(r.width, kind === 'ask' ? 860 : looks.width(kind, { barSize, boxWide })); }
  }
});

test('look: a new size moves the real bar at once, and not while it is dragged, glides or asks whether the user is OK', () => {
  const run = (from, to, o = {}) => { const did = []; const box = { isDestroyed: () => false, isVisible: () => o.seen !== false }; const f = new Function('looks', 'nativeTheme', 'win', 'CLEAR', 'mac', 'box', 'toBoxWindow', 'idle', 'o', 'did', `const ROUND = ['voice', 'small']; const grow = () => {}; let worn = looks.lookOf(o.from); let tall = 132; let loose = 0; const paper = null; const shape = 'bar'; const asked = !!o.asked; const gliding = o.gliding || 0; const held = o.held || null; const spotFor = (k) => [k, looks.width(k, worn), tall]; const set = (b) => did.push(b); const cornerButtons = () => {}; ${part('function dress(s)', '\n/** The user has taken hold')} return dress;`)(looks, { set themeSource(v) { did.push(v); } }, null, true, true, box, (e) => did.push(e.look.barSize), { use: () => did.push('there') }, { ...o, from }, did); f(to); return did; };
  assert.deepStrictEqual(run({}, { barSize: 60 }), ['dark', 60, 'there', ['bar', 264, 79]]); assert.deepStrictEqual(run({}, { theme: 'light' }), ['light', 100, 'there']); assert.deepStrictEqual(run({}, {}), ['dark'], 'nothing new, nothing moves');
  for (const o of [{ asked: true }, { gliding: 3 }, { held: { moves: true } }, { seen: false }]) assert.ok(!run({}, { barSize: 60 }, o).some(Array.isArray), JSON.stringify(o));
  assert.match(part('function onSettings(', '\n}'), /dress\(s\);/); assert.match(app('main.js'), /if \(op === 'tryLook'\) \{ dress\(store\.check\(/); assert.match(app('main.js'), /worn = looks\.lookOf\(store\.settings\(\)\);[^\n]*makeWindow\(\); makeBox\(\); makeCard\(fake\);/, 'right from the start');
});

test('look: the opacity is the page’s, so what turns the window see-through for a moment comes back to it; a question, an error and “Are you OK?” are always there whole', () => {
  const css = app('ui/style.css'); assert.match(css, /#box \{ opacity: calc\(var\(--own, 1\) \* var\(--seen, 1\)\);/); const rule = /\n?[^\n]*(#box:is\(\.ask, \.bad, \.asking\)[^{]*)\{ --own: 1; \}/.exec(css); assert.ok(rule); for (const x of ['#told.bad:not([hidden])', '#answer:not([hidden])', '#plan:not([hidden])', '#watch:not([hidden])']) assert.ok(rule[1].includes(x), x);
  assert.match(css, /body\.box:has\(#box\.asking\) \{ zoom: 1; \}/, 'never small'); assert.match(css, /:root\[data-theme="contrast"\], \[data-theme="contrast"\], :root #box\.asking \{/, 'always in the strongest colours');
  const said = {}; const h = { dataset: {}, style: { setProperty: (k, v) => { said[k] = v; } } }; const x = vm.createContext({ document: { documentElement: h }, location: { search: '?os=mac&barSize=80&barSeen=30&theme=night&design=solid' }, URLSearchParams }); vm.runInContext(app('ui/wear.js'), x); assert.deepStrictEqual([said, h.dataset.theme, h.dataset.design, h.dataset.shows], [{ '--size': 0.8, '--own': 0.3 }, 'night', 'solid', 'all']);
  for (const f of ['ui/index.html', 'ui/box.html']) assert.ok(app(f).indexOf('src="wear.js"') < app(f).indexOf('<body'), `${f}: before anything is drawn`);
});

test('look: the card stands by itself, has everything once, and knows the same standard as the store', () => {
  const page = app('ui/index.html'); const card = page.slice(page.indexOf('<section id="bar-card"'), page.indexOf('</section>', page.indexOf('<section id="bar-card"'))); assert.ok(card.length > 500);
  for (const id of ['barSize', 'barSeen', 'boxWide', 'boxShows', 'asksAt', 'design', 'floats', 'beside', 'boxSide', 'shrinkAfter', 'look-back']) { assert.strictEqual(page.split(`id="${id}"`).length, 2, `${id} once`); assert.ok(card.includes(`id="${id}"`), id); assert.ok(!app('ui/app.js').includes(`$('${id}')`), `${id}: look.js looks after it`); }
  for (const [k, list] of Object.entries(looks.CHOICES)) assert.deepStrictEqual([...(k === 'theme' ? card.slice(card.indexOf('id="themes"')).split('</fieldset>')[0] : card.slice(card.indexOf(`<select id="${k}"`)).split('</select>')[0]).matchAll(/value="(\w+)"/g)].map((m) => m[1]), list, k);
  for (const [k, [low, high]] of Object.entries(looks.RANGE)) assert.match(card, new RegExp(`id="${k}" min="${low}" max="${high}"`)); const standard = new Function(`return ${/const STANDARD = (\{[^}]*\})/.exec(app('ui/look.js'))[1]}`)(); for (const [k, v] of Object.entries(standard)) assert.strictEqual(v, DEFAULTS[k], k); for (const k of looks.KEYS) assert.ok(k in standard, k);
  const css = app('ui/style.css'); for (const [t, c] of Object.entries(looks.GROUND)) { const at = t === 'ocean' ? css.indexOf(':root {') : css.indexOf(`:root[data-theme="${t}"]`); assert.strictEqual(/--ground: (#[0-9a-f]{6});/.exec(css.slice(at))[1], c, t); }
});

test('look: with only the current step the field comes when it is wanted: while somebody writes or talks, with words or a file in it; a list of checked claims is shown, and still nothing else of the job', () => {
  const js = app('ui/box.js'); const line = js.split('\n').find((l) => l.startsWith('const slim = ')); const run = (o = {}) => { const on = new Set(); const x = { shows: 'step', checking: false, facts: true, files: true, writing: false, talking: false, value: '', ...o }; vm.runInNewContext(`${line} slim();`, { drafts() {}, document: { documentElement: { dataset: { shows: x.shows } } }, checking: x.checking, writing: x.writing, talking: x.talking, $: (id) => ({ box: { classList: { toggle: (k, v) => (v ? on.add(k) : on.delete(k)) } }, facts: { hidden: x.facts }, files: { hidden: x.files }, t: { value: x.value } }[id]) }); return [...on].join(' '); };
  assert.strictEqual(run(), 'slim'); assert.strictEqual(run({ shows: 'all', writing: true }), ''); for (const o of [{ writing: true }, { talking: true }, { value: 'a word' }, { files: false }]) assert.strictEqual(run(o), 'slim open', JSON.stringify(o)); assert.strictEqual(run({ checking: true }), 'slim lists'); assert.strictEqual(run({ facts: false }), 'slim lists'); assert.strictEqual(run({ facts: false, value: 'a word' }), 'slim lists open'); assert.strictEqual(run({ shows: 'all', facts: false }), '');
  const css = app('ui/style.css'); const hides = /#box\.work\.slim :is\(([^)]*)\), #box\.work\.slim:not\(\.lists\) :is\(([^)]*)\)/.exec(css); for (const id of ['#done', '#job', '#next', '#thought']) assert.ok(hides[1].includes(id), id); assert.ok(hides[2].includes('#facts'));
});

test('look: a question of the job is over with the next step, so the box gets its opacity back; not while the user has paused it', () => {
  const js = app('ui/box.js'); const lines = js.split('\n'); const part1 = lines.find((l) => l.includes('const state = (')); const cases = ["(e.kind === 'step' && e.now)", "(e.kind === 'step' && e.did)", "(e.kind === 'confirm')"].map((c) => lines.find((l) => l.includes(`else if ${c}`)).trim()); const at = { state: '', mood: '' };
  const go = vm.runInNewContext(`${part1} let rests = false; let n = 0; let working = true; const say = () => {}; const add = () => {}; const count = () => {}; const next = () => {}; const on = (e) => { if (e.kind === 'x') {} ${cases.join(' ')} }; ({ on, rest: (v) => { rests = v; } })`, { $: () => ({ set textContent(v) { at.state = v; } }), mood: (m) => { at.mood = m; }, setTimeout });
  for (const e of [{ kind: 'step', did: 'Clicks Send', ok: true }, { kind: 'step', did: 'Clicks Send', ok: false, why: 'you said no' }, { kind: 'step', now: 'Reads it' }]) { go.on({ kind: 'confirm', reason: 'Send it?' }); assert.deepStrictEqual({ ...at }, { state: 'Asks you', mood: 'ask' }); go.on(e); assert.deepStrictEqual({ ...at }, { state: 'Working', mood: '' }, JSON.stringify(e)); }
  go.on({ kind: 'confirm', reason: 'Send it?' }); go.rest(true); go.on({ kind: 'step', now: 'Reads it' }); assert.strictEqual(at.state, 'Asks you');
});

test('look: a web view without currentCSSZoom works out how large the bar is drawn, so its window is not too low', () => {
  const vm = require('vm'); const h = { dataset: {}, style: { setProperty() {} } }; const x = { document: { documentElement: h }, location: { search: '' }, URLSearchParams, Object, Number, getComputedStyle: (n) => ({ zoom: n.zoom }) }; vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'app', 'ui', 'wear.js'), 'utf8'), x);
  const root = { zoom: '1', parentElement: null }; const body = { zoom: '1.5', parentElement: root }; const box = { zoom: 'normal', parentElement: body }; assert.strictEqual(x.zoomOf(box), 1.5); assert.strictEqual(x.zoomOf({ zoom: '0.5', parentElement: body }), 0.75); assert.strictEqual(x.zoomOf({ ...box, currentCSSZoom: 1.25 }), 1.25, 'what the web view says itself counts');
  for (const f of ['box.js', 'card.js', 'ai-menu.js']) assert.ok(!/currentCSSZoom/.test(fs.readFileSync(path.join(__dirname, '..', 'app', 'ui', f), 'utf8')), `${f} asks zoomOf`);
});

test('look: “Are you OK?” has large letters also in a web view that does not know cqi', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'app', 'ui', 'style.css'), 'utf8'); const all = css.match(/[^;{]*;?\s*font-size: clamp\([^)]*cqi[^)]*\)/g) || []; assert.strictEqual(all.length, 4);
  for (const x of all) assert.match(x, /font-size: clamp\([\d.]+rem, [\d.]+vw, [\d.]+rem\);\s*font-size: clamp\([^)]*cqi/, 'the size without cqi comes first');
});
