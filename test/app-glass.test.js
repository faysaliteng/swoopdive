'use strict';
const test = require('node:test'); const assert = require('assert'); const fs = require('fs'); const path = require('path'); const vm = require('vm');
const ui = (f) => fs.readFileSync(path.join(__dirname, '..', 'app', 'ui', f), 'utf8'); const css = ui('style.css'); const THEMES = require('../app/lib/look').CHOICES.theme.slice(1); // the first is what stands at the top

const color = (s) => { const h = /^#([0-9a-f]{3,8})$/i.exec(s.trim()); if (h) { const x = h[1].length < 6 ? [...h[1]].map((c) => c + c).join('') : h[1]; return [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16)).concat(x.length > 6 ? parseInt(x.slice(6), 16) / 255 : 1); } if (s.trim() === 'transparent') return [0, 0, 0, 0]; const m = /rgba?\(([^)]+)\)/.exec(s)[1].split(',').map(Number); return m.length > 3 ? m : [...m, 1]; };
const vars = (block) => Object.fromEntries([...block.matchAll(/--([a-z-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2]])); const block = (start) => { const i = css.indexOf(start); assert.ok(i >= 0, start); return css.slice(i, css.indexOf('}', i)); };
const over = (ground, layer) => ground.map((v, i) => layer[i] * layer[3] + v * (1 - layer[3])); const pile = (ground, ...layers) => layers.reduce(over, ground);
const light = (c) => { const [r, g, b] = c.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

test('blue glass: every text keeps 4.5 to 1 whatever is behind the window or the bar, a white page included', () => {
  const root = vars(block(':root {')); const looks = { clear: root, solid: { ...root, ...vars(block('html.solid {')) }, 'less see-through': { ...root, ...vars(block('@media (prefers-reduced-transparency')) }, 'more contrast': { ...root, ...vars(block('@media (prefers-contrast')) } };
  for (const t of THEMES) looks[t] = { ...root, ...vars(block(`:root[data-theme="${t}"], `)) }; looks['light, more contrast'] = { ...looks.light, ...vars(css.slice(css.lastIndexOf(':root[data-theme="light"] {'))) };
  const behind = { white: [255, 255, 255], black: [0, 0, 0], yellow: [255, 235, 60], grey: [128, 128, 128], red: [220, 40, 30] };
  for (const [look, v] of Object.entries(looks)) for (const [name, ground] of Object.entries(behind)) for (const low of [false, true]) {
    const c = (k) => color(v[k]); const page = pile(ground, c(low ? 'pane-low' : 'pane'), c('glow'), c('gleam')); const bar = pile(ground, c(low ? 'bar-low' : 'bar'));
    const places = { page, card: pile(page, c('card')), field: pile(page, c('card'), c('field')), rail: pile(page, c('rail')), 'the page chosen in the rail': pile(page, c('rail'), c('pick')), bar, 'field in the bar': pile(bar, c('bar-field')), 'Auto in the bar': pile(bar, c('bar-pick')) };
    assert.ok(contrast(color(v.ink).slice(0, 3), pile(places.card, c('button-lit'))) >= 4.5, `a button on a card, ${look}, over ${name}`);
    for (const [place, g] of Object.entries(places)) for (const text of ['ink', 'soft', 'sea', 'good', 'bad', 'ask']) { const n = contrast(color(v[text]).slice(0, 3), g); assert.ok(n >= 4.5, `${text} on ${place}, ${look}, over ${name}: ${n.toFixed(2)}`); }
  }
  for (const [look, v] of Object.entries(looks)) for (const stop of ['go', 'go-low', 'go-lit', 'go-lit-low', 'sea']) assert.ok(contrast(color(v['on-sea']).slice(0, 3), color(v[stop]).slice(0, 3)) >= 4.5, `${look}, ${stop}`); for (const [look, v] of Object.entries(looks)) assert.ok(contrast([255, 255, 255], color(v.note).slice(0, 3)) >= 4.5, `a note, ${look}`);
});

test('blue glass: what the user has set in the system counts, and nothing moves at rest', () => {
  for (const m of ['prefers-reduced-motion: reduce', 'prefers-reduced-transparency: reduce', 'prefers-contrast: more', 'forced-colors: active']) assert.ok(css.includes(`@media (${m})`), m);
  const moves = [...css.matchAll(/([^{}]+)\{[^{}]*animation: (?!none)[^{}]*\}/g)].map((m) => m[1].trim()); assert.ok(moves.length >= 4); for (const s of moves) assert.match(s, /\.busy|\.listens|\.hears|\.talks|#box\.ask|#top\.runs|#top$|\.red-card|#box\.rec/, s);
  for (const k of css.matchAll(/@keyframes \w+ \{(.*?)\} \}/g)) assert.ok(!/(?:width|height|top|left|shadow|background|filter)/.test(k[1]), 'only what the graphics card does by itself');
  assert.match(css, /:focus-visible \{ outline: 2px solid/);
});

test('blue glass: on Windows it goes up to the edge, and the page leaves a strip for the three buttons of the window', () => {
  const read = (f) => require('fs').readFileSync(require('path').join(__dirname, '..', 'app', f), 'utf8'); const high = /titleBarOverlay: \{ color: '#00000000', symbolColor: '#[0-9a-f]{6}', height: (\d+) \}/.exec(read('main.js')); assert.ok(high, 'the buttons lie on the glass');
  const css = read('ui/style.css'); assert.ok(css.includes(`html.win32 body { grid-template-rows: ${high[1]}px minmax(0, 1fr); }`), 'the strip is as high as the buttons'); assert.match(css, /html\.win32 body::before \{[^}]*app-region: drag/);
  assert.ok(!/html\.win32 [^{]*body\.box/.test(css)); assert.match(read('ui/box.html'), /<body class="box/);
});

test('the ring on the bar: talking, hearing, listening, working, waiting for its name', () => {
  const js = ui('box.js'); const line = js.split('\n').find((l) => l.startsWith('const ring = ')); assert.ok(line);
  const show = (s) => { const on = new Set(); vm.runInNewContext(`${line}\nring();`, { $: () => ({ classList: { toggle: (k, v) => (v ? on.add(k) : on.delete(k)) } }), aloud: false, talking: false, mic: {}, working: false, checking: false, rests: false, ears: false, calm: false, air: { rest() {}, buttons() {} }, ...s }); return [...on].join(' '); };
  assert.strictEqual(show({}), ''); assert.strictEqual(show({ ears: true }), 'ears'); assert.strictEqual(show({ ears: true, calm: true }), '', 'quiet looks quiet'); assert.strictEqual(show({ working: true }), 'busy'); assert.strictEqual(show({ working: true, rests: true }), ''); assert.strictEqual(show({ checking: true }), 'busy', 'it checks what somebody says');
  assert.strictEqual(show({ talking: true }), 'listens'); assert.strictEqual(show({ talking: true, mic: { hearing: true } }), 'hears'); assert.strictEqual(show({ aloud: true, talking: true, working: true }), 'talks');
  const main = fs.readFileSync(path.join(__dirname, '..', 'app', 'main.js'), 'utf8'); assert.match(main, /kind: 'talks', on: true/); assert.match(main, /kind: 'talks', on: false/);
});

test('which speech model fits: the first language of this computer that "Quick" does not know decides', () => {
  const js = ui('app.js'); const at = js.indexOf('function suits('); const code = js.slice(at, js.indexOf('\n}', at) + 2); const { MODELS } = require('../app/lib/models'); const models = Object.entries(MODELS).map(([id, m]) => ({ id, languages: m.languages }));
  const suits = (...tongues) => { const r = vm.runInNewContext(`${code}\nsuits(models, tongues)`, { models, tongues }); return r && `${r.language} ${r.id}`; };
  assert.strictEqual(suits('en-US', 'de-DE'), null); assert.strictEqual(suits('en-US', 'hi-IN'), 'hi precise'); assert.strictEqual(suits('bn-BD', 'en-GB'), 'bn precise'); assert.strictEqual(suits('en', 'ta-IN'), 'ta world'); assert.strictEqual(suits('he-IL'), 'he world'); assert.strictEqual(suits('no'), 'nb precise'); assert.strictEqual(suits(), null);
});

test('a job that ends with a question shows that it asks: with a yes button only when a yes would send or pay', () => {
  const js = ui('box.js'); const line = js.split('\n').find((l) => l.includes('if (e.waits || e.question)')); assert.ok(line);
  assert.match(line, /if \(e\.waits \|\| e\.question\) state\('It asks you', 'ask'\); if \(e\.waits && !e\.card\) \{ \$\('yes'\)\.textContent = [^}]*\$\('answer'\)\.hidden = false; \}/);
});

test('the download of the voices shows in their own card, that of a speech model below the models', () => {
  const js = ui('app.js'); const at = js.indexOf('function getting('); const code = js.slice(at, js.indexOf('\n}', at)); assert.match(code, /'talk'/); assert.match(code, /talk-get/); assert.match(code, /voice-get-home/); assert.match(ui('index.html'), /id="voice-get-home"><div id="voice-get" hidden>/); assert.match(ui('index.html'), /id="talk-credit"/);
});
