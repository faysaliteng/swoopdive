'use strict';
const test = require('node:test'); const assert = require('assert'); const fs = require('fs'); const path = require('path'); const vm = require('vm'); const old = require('./helpers/safari15.js');
const root = path.join(__dirname, '..'); const read = (f) => fs.readFileSync(path.join(root, f), 'utf8'); const kind = (f) => path.extname(f).slice(1);
const FILES = ['app/ui', 'app/call', 'site'].flatMap((d) => fs.readdirSync(path.join(root, d)).filter((f) => ['css', 'js', 'html'].includes(kind(f))).map((f) => `${d}/${f}`)).concat(['tiny/js/page.js'].filter((f) => fs.existsSync(path.join(root, f))));
const SHEETS = FILES.filter((f) => f.endsWith('.css')); const OLDER = read('app/ui/older.js'); const HAS = vm.runInNewContext(/const HAS = (\[[\s\S]*?\n {2}\]);/.exec(OLDER)[1]);

test('macOS 12: no page uses what the web view there does not know, without a way round it (test/helpers/safari15.js has the list)', () => {
  assert.ok(FILES.length > 25 && SHEETS.length >= 4, String(FILES)); assert.deepStrictEqual(FILES.flatMap((f) => old[kind(f)](read(f), f)), []);
});

test('macOS 12: the check finds each of these, and is content with the way round it', () => {
  const css = ['a:has(b) { top: 0 }', 'a:focus-visible { top: 0 }', '@container (min-width: 2rem) { a { top: 0 } }', '@layer x { a { top: 0 } }', '@media (width < 400px) { a { top: 0 } }', '@media (forced-colors: none) { a { top: 0 } }', 'a { color: color-mix(in srgb, red 20%, blue) }', 'a { font-size: 4cqi }', 'a { height: 100dvh }', 'a { top: 2lh }', 'a { overflow-wrap: anywhere }', 'a { user-select: none }', 'a { appearance: none }', 'a { mask-image: url(x) }', 'a { backdrop-filter: blur(2px) }', 'a { display: flex } @media print { a { align-items: start } }', 'a { align-self: end }', 'a { color: light-dark(red, blue) }', 'a { color: rgb(from red r g b) }', 'a { width: round(3px, 2px) }', 'a { overflow: clip }', 'a { & b { top: 0 } }', '@media print { a:has(b) { top: 0 } }'];
  for (const c of css) assert.strictEqual(old.css(c).length, 1, c);
  for (const c of ['a:has(b) { top: 0 } @supports not selector(:has(a)) { a.b { top: 0 } }', 'a:is(b, :focus-visible) { top: 0 }', 'a { color: color-mix(in srgb, red, blue) } @supports not (color: color-mix(in srgb, red, blue)) { a { color: red } }', 'a { font-size: 4vw; font-size: 4cqi }', 'a { overflow-wrap: break-word; overflow-wrap: anywhere }', 'a { -webkit-user-select: none; user-select: none }', 'a { display: grid; align-items: start }', 'a::before { content: "5lh :has(" }', '/* a:has(b) { } */ a { text-wrap: balance }']) assert.deepStrictEqual(old.css(c), [], c);
  for (const c of ['a { font-size: 4cqi; font-size: 4vw }', 'a { width: 4vw; font-size: 4cqi }', 'a { -webkit-user-select: text; user-select: none }', 'a:has(b) { top: 0 } c { top: 0 } @supports not selector(:has(a)) { a.b { top: 0 } }']) assert.strictEqual(old.css(c).length, 1, `wrong way round: ${c}`);
  for (const j of ['e.checkVisibility();', 'f.requestSubmit();', 'Object.hasOwn(a, b);', 'list.at(-1);', 'structuredClone(x);', 'const x = new BroadcastChannel("a");', 'e.inert = true;', 'x.replace(/(?<=a)b/, "");']) assert.strictEqual(old.js(j).length, 1, j);
  for (const j of ['e.checkVisibility ? e.checkVisibility() : 1;', 'if (f.requestSubmit) f.requestSubmit(); else g();', 'x.at = [1];', '/* list.at(-1) */ a();', 'a(); // list.at(-1)']) assert.deepStrictEqual(old.js(j), [], j); assert.strictEqual(old.html('<div inert>').length, 1);
});

test('macOS 12: what stands in for :has() and @container is the same rule, weighs the same, and its class is one that older.js puts there', () => {
  const { names } = old; const flat = (what) => what.replace(/:scope /g, ''); let n = 0; const used = new Set();
  const go = (f, list) => list.forEach((r, i) => {
    if (r.inside && !/^@supports not/.test(r.at)) go(f, r.inside); const after = list[i + 1] || {};
    if (r.sel && /:has\(/.test(r.sel)) {
      assert.strictEqual(after.at, '@supports not selector(:has(a))', `${f}: ${r.sel}`); const [b, more] = after.inside; assert.ok(!more); assert.deepStrictEqual(b.decls, r.decls, r.sel); n++;
      let want = r.sel; for (const [, what, c] of HAS) if (want.includes(`:has(${flat(what)})`)) { used.add(c); want = want.split(`:has(${flat(what)})`).join(`.${c}`); } assert.strictEqual(b.sel.replace(/:is\(\.(has-[\w-]+), [#o.]+\)/g, '.$1'), want, 'the class for each :has()');
      const w = names(r.sel).map(old.weight); assert.deepStrictEqual(names(b.sel).map(old.weight), w, `${f}: ${b.sel} has another weight`);
    }
    if (r.at && /^@container/.test(r.at)) {
      assert.strictEqual(after.at, '@supports not (container-type: inline-size)', `${f}: ${r.at}`); const [, side, size] = /\((min|max)-width: ([\d.]+)rem\)/.exec(r.at); const c = `${side === 'max' ? 'most' : 'least'}-${size.replace('.5', 'h')}`; used.add(c); n++;
      assert.ok(OLDER.includes(`['${c}', (w) => w ${side === 'max' ? '<=' : '>='} ${size}]`), `${c} in older.js`); assert.deepStrictEqual(after.inside.map((x) => [names(x.sel), x.decls]), r.inside.map((x) => [names(x.sel).map((s) => `:where(.${c}) ${s}`), x.decls]), r.at);
    }
  });
  for (const f of SHEETS) go(f, old.parse(read(f))); assert.ok(n >= 25, String(n)); for (const [, , c] of HAS) assert.ok(used.has(c), `${c} is asked by nobody`);
  for (const c of OLDER.match(/'(?:most|least)-\w+'/g)) assert.ok(used.has(c.slice(1, -1)), c); for (const f of FILES.filter((x) => x.endsWith('.html'))) assert.ok(!/(?:id|class)="(?:[^"]* )?o(?: [^"]*)?"|<o[ >]/.test(read(f)), `${f}: nothing may be called o`);
});

test('macOS 12: older.js puts the classes there and keeps them right; where the web view knows it all, it does nothing', () => {
  const run = (knows, width = 340) => {
    const seen = { watch: 0, size: 0 }; const inside = new Set(); let again; let sized; const el = () => { const s = new Set(); return { classList: { contains: (c) => s.has(c), toggle: (c, on) => { if (on) s.add(c); else s.delete(c); } }, has: s, querySelector: (w) => (inside.has(w) ? {} : null) }; };
    const all = new Map(HAS.map(([where]) => [where, el()])); const body = all.get('body.box'); body.has.add('box'); body.clientWidth = width; const document = { body, documentElement: {}, querySelectorAll: (w) => [all.get(w)], addEventListener() {} };
    const x = { document, getComputedStyle: () => ({ paddingLeft: '10px', paddingRight: '10px' }), CSS: { supports: (t) => knows || !/:has|container/.test(t) }, MutationObserver: class { constructor(f) { again = f; } observe() { seen.watch++; } }, ResizeObserver: class { constructor(f) { sized = f; } observe() { seen.size++; } } }; x.window = x; vm.runInNewContext(OLDER, x);
    return { seen, all, body, put: (w, on) => { if (on) inside.add(w); else inside.delete(w); again(); }, wide: (w) => { body.clientWidth = w; sized(); }, sizes: () => [...body.has].filter((c) => /^(most|least)/.test(c)).sort().join(' ') };
  };
  const now = run(true); assert.deepStrictEqual(now.seen, { watch: 0, size: 0 }); assert.ok([...all(now)].every((s) => s.size === 0)); assert.strictEqual(now.sizes(), '');
  const x = run(false); assert.deepStrictEqual(x.seen, { watch: 1, size: 1 }); for (const [where, what, c] of HAS) { assert.ok(!x.all.get(where).has.has(c)); x.put(what, true); assert.ok(x.all.get(where).has.has(c), c); x.put(what, false); assert.ok(!x.all.get(where).has.has(c), c); }
  assert.strictEqual(x.sizes(), 'least-17h most-20 most-24 most-34'); x.wide(20 + 22 * 16); assert.strictEqual(x.sizes(), 'least-17h least-22 most-24 most-34'); x.wide(20 + 35 * 16); assert.strictEqual(x.sizes(), 'least-17h least-22'); x.wide(20 + 17 * 16); assert.strictEqual(x.sizes(), 'most-20 most-24 most-34');
  function all(r) { return [...r.all].filter(([w]) => w !== 'body.box').map(([, e]) => e.has); }
});

test('macOS 12: the field for writing grows by itself where the web view does not do it, and Enter sends there too', () => {
  const box = read('app/ui/box.js'); const line = box.split('\n').find((l) => l.startsWith('const grow = ')); const go = (knows) => { const t = { style: {}, scrollHeight: 63, value: '' }; const x = { $: () => t, CSS: { supports: (p, v) => { assert.strictEqual(`${p}: ${v}`, 'field-sizing: content'); return knows; } } }; x.window = x; vm.runInNewContext(`${line}; this.setText = setText;`, x); x.setText('three lines'); return t; };
  assert.deepStrictEqual(go(true), { style: {}, scrollHeight: 63, value: 'three lines' }); assert.deepStrictEqual(go(false), { style: { height: '63px' }, scrollHeight: 63, value: 'three lines' });
  assert.strictEqual(box.match(/\$\('t'\)\.value = /g).length, 1, 'only setText puts words into the field'); assert.match(box, /'input', \(\) => \{ typed = true; grow\(\);/); assert.match(box, /if \(\$\('f'\)\.requestSubmit\) \$\('f'\)\.requestSubmit\(\); else \$\('f'\)\.dispatchEvent\(new Event\('submit', \{ cancelable: true \}\)\)/);
});

test('the pages: every page with the style sheet loads older.js early, and no two scripts of a page use one name twice', () => {
  for (const page of fs.readdirSync(path.join(root, 'app/ui')).filter((f) => f.endsWith('.html'))) {
    const text = read(`app/ui/${page}`); const files = [...text.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]); if (text.includes('style.css') && page !== 'keyring.html') /* only Linux shows that one, and nothing in it needs a class */ assert.strictEqual(files.indexOf('older.js'), files.indexOf('wear.js') + 1, page);
    const x = vm.createContext({}); for (const f of files) assert.throws(() => vm.runInContext(`throw 'read';${read(`app/ui/${f}`)}`, x, { filename: f }), (e) => { assert.strictEqual(e, 'read', `${page}, ${f}: ${e && e.message}`); return true; });
  }
});
