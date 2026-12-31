'use strict';
/** The floating bar and box of the app: one thing, always on top, that gives and takes the keyboard at the right moment. */
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const path = require('path');

const app = (f) => fs.readFileSync(path.join(__dirname, '..', 'app', f), 'utf8'); const part = (from, to) => { const m = app('main.js'); return m.slice(m.indexOf(from), m.indexOf(to, m.indexOf(from))); };

test('box: one floating thing with a place to write, a microphone, the next move, a stop, settings and a cross, and it gets the keyboard only when that is wanted', () => {
  const page = app('ui/box.html'); for (const id of ['now', 'next', 'done', 't', 'talk', 'stop', 'set', 'hide']) assert.match(page, new RegExp(`id="${id}"`)); assert.ok(!fs.existsSync(path.join(__dirname, '..', 'app', 'ui', 'bar.html')), 'the bar and the box are one window');
  const js = app('ui/box.js'); assert.match(js, /api\.call\('write', \{ on: true \}\)/); assert.match(js, /api\.call\('listen', \{ from: 'bar' \}\)/); assert.match(js, /api\.call\('tell', \{ text \}\)/);
  const f = part('async function write(on', 'function toBox(e)'); assert.ok(f.indexOf('service.writing(true)') < f.indexOf('box.focus()'), 'the hands rest before the keyboard goes there'); assert.ok(f.indexOf('box.showInactive()') < f.indexOf('service.writing(false)'), 'and work again only when the app has it back'); assert.ok(f.indexOf('await handBack()') < f.indexOf('service.writing(false)') && f.indexOf('await handBack()') > 0, 'the app the user was in is in front again before anything else is done');
  assert.match(app('main.js'), /const w = new BrowserWindow\(\{[^;]*focusable: false, acceptFirstMouse: true/); const css = app('ui/style.css'); assert.ok(page.indexOf('id="t"') < page.indexOf('id="done"'), 'the field stands above the list, where it does not move'); assert.match(page, /<div id="field"><textarea id="t"[^>]*><\/textarea><button[^>]*id="plus"[^>]*>\+<\/button><button[^>]*id="talk"/, 'the microphone is in the field, beside it the + for files'); assert.match(css, /#box #field \{ grid-column: 1 \/ -1;/, 'over the whole width'); assert.ok(page.indexOf('id="sends"') > page.indexOf('id="field"'), 'the choice stands under it'); assert.match(css, /#box\.work #set \{ display: none/); assert.match(css, /#box\.work \{ min-height: 480px/, 'as tall from the first step as with a full list, so nothing jumps'); assert.match(css, /body\.box \{[^}]*position: fixed/, 'the page cannot scroll: a field that gets the keyboard would push its top out of the window'); assert.match(css, /#box\.bar :is\([^)]*#done[^)]*\) \{ display: none/);
});

test('box: under a new reply the answer of the job before does not stand any more, but a question that waits does', () => {
  const js = app('ui/box.js'); const line = js.split('\n').find((l) => l.startsWith('let open = false; const past')); assert.ok(line);
  const run = (o = {}) => { const did = []; const x = { working: false, checking: false, open: false, hidden: true, ...o }; new Function('say', '$', 'working', 'checking', 'was', `${line} open = was; past();`)((id, v) => did.push([id, v]), () => ({ hidden: x.hidden }), x.working, x.checking, x.open); return did; };
  assert.deepStrictEqual(run(), [['now', '']]); for (const o of [{ working: true }, { checking: true }, { open: true }, { hidden: false }]) assert.deepStrictEqual(run(o), [], JSON.stringify(o));
  assert.match(js, /open = !!\(e\.waits \|\| e\.question\);/); assert.match(js, /else if \(r\.why\) \{ past\(\);/); assert.match(js, /if \(e\.why && !e\.error\) past\(\);/);
});

test('box: it goes to the right when a job begins and back when it is over; it stays on the screen when the app steps aside, and does not bring the window back', () => {
  const t = part('function toBox(e)', '/** What floats over'); assert.match(t, /'started' && !e\.quick\) \|\| e\.kind === 'switched'\) become\(service\.facts\(\) \? due\(\) : floats\.works\(worn, free\(\)\)\)/); assert.match(t, /'ended'\).*become\(full \|\| shape === 'bar' \? 'bar' : [^;]*rest\(\), !!full\)/); assert.deepStrictEqual([require('../app/lib/floats').works({ beside: 'box' }), require('../app/lib/floats').rests({ floats: 'bar' })], ['box', 'bar']);
  const f = part('async function away()', 'function back()'); assert.ok(f.indexOf('win.hide()') > 0 && f.indexOf('win.hide()') < f.indexOf('await handBack()'), 'the window by itself first: showing the bar again would bring it back'); assert.match(part('async function handBack()', 'async function away()'), /app\.isActive\(\)[^\n]*app\.hide\(\);[^\n]*app\.isHidden\(\)[^\n]*box\.showInactive\(\)/, 'macOS hides the app a moment later: that is waited for');
  assert.match(part('function become(kind', 'async function write(on'), /if \(shape === 'box' && was !== shape && !\(was === 'small' && came === 'box'\)\) putAt\.box = null;[^/]* sayShape\(\);/, 'where it was dragged to counts for that job, and the page is told its new shape');
});

test('box: on Windows another window that comes to lie over it does not stay there; while the user writes, their letters are left alone', () => {
  const main = app('main.js'); assert.match(part('function makeBox()', 'function stayOnTop()'), /const beat = \(\) => \{ if \(box\.isDestroyed\(\)\) return; if \(!mac\) stayOnTop\(\);.*setTimeout\(beat, idle\.look\(\)\)/); const code = main.slice(main.indexOf('function stayOnTop()'), main.indexOf('\n', main.indexOf('function stayOnTop()'))); assert.ok(code.length > 60);
  const run = (o = {}) => { const did = []; const x = { gone: false, seen: true, writes: false, ...o }; const box = x.none ? null : { isDestroyed: () => x.gone, isVisible: () => x.seen, setAlwaysOnTop: (on, level) => did.push([on, level]), ...(x.keeps ? { keepOnTop: (on) => did.push(on) } : {}) }; new Function('box', 'writes', `${code} stayOnTop();`)(box, x.writes); return did; };
  assert.deepStrictEqual(run(), [[true, 'pop-up-menu']]); for (const o of [{ writes: true }, { seen: false }, { gone: true }, { none: true }]) assert.deepStrictEqual(run(o), [], JSON.stringify(o));
  assert.deepStrictEqual([run({ keeps: true }), run({ keeps: true, writes: true }), run({ keeps: true, gone: true })], [[true], [false], []], 'where the system\'s side sees to it itself it is told only whether');
});

test('box: it can be taken hold of anywhere but on a button, goes with the mouse, and stays where it was let go, whole on the screen', async () => {
  const css = app('ui/style.css'); const own = css.split('\n').filter((l) => /#box|body\.box/.test(l)).join('\n'); assert.ok(!/app-region/.test(own), 'the page itself takes hold: a drag region leaves out the text and the field, and hides the press from the page');
  let cursor = { x: 500, y: 800 }; let at = { x: 430, y: 782, width: 440, height: 160 }; const area = { x: 0, y: 33, width: 1440, height: 867 };
  const box = { isDestroyed: () => false, isVisible: () => true, getPosition: () => [at.x, at.y], getBounds: () => ({ ...at }), setBounds: (b) => { at = { ...b }; } };
  const screen = { getCursorScreenPoint: () => cursor, getDisplayMatching: () => ({ workArea: area }) }; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const make = new Function('box', 'screen', 'looks', `let hiding = null; const store = { settings: () => ({}), set() {} }; ${part('let worn =', 'const toBoxWindow')} tall = 160; ${part('function spotFor(kind)', '/** From the bar to the box')} return { grab, putAt };`);
  const w = make(box, screen, require('../app/lib/look')); w.grab({ on: true }); cursor = { x: 502, y: 801 }; await wait(30); assert.strictEqual(at.x, 430, 'a click does not move it'); w.grab({ on: false }); assert.strictEqual(w.putAt.bar, null, 'and is no new place');
  cursor = { x: 500, y: 800 }; w.grab({ on: true }); w.grab({ moves: true }); cursor = { x: 300, y: 400 }; await wait(30); assert.deepStrictEqual([at.x, at.y], [230, 382], 'it goes with the mouse'); w.grab({ on: false }); assert.deepStrictEqual(w.putAt.bar, [230, 382]);
  cursor = { x: 900, y: 900 }; await wait(30); assert.deepStrictEqual([at.x, at.y], [230, 382], 'let go, it stays');
  w.grab({ on: true }); w.grab({ moves: true }); cursor = { x: 1700, y: 1400 }; await wait(30); w.grab({ on: false }); await wait(300); assert.deepStrictEqual([at.x, at.y], [1000, 740], 'past the edge it comes back whole');
});

test('box: a click anywhere on the bar begins writing, so nothing typed lands in the window behind; beside a job, or while it listens, only one on the field does', () => {
  const js = app('ui/box.js'); const code = js.slice(js.indexOf('const letGo ='), js.indexOf('\n', js.indexOf('const letGo =')));
  const click = (o) => { const x = { hold: { field: false, moves: false }, working: false, talking: false, ...o }; const said = []; new Function('x', 'api', '$', 'write', `let { hold, working, talking } = x; ${code} letGo();`)(x, { call: (op) => said.push(op) }, () => ({ classList: { remove() {} } }), (on) => said.push(`write ${on}`)); return said.join(', '); };
  assert.strictEqual(click({}), 'grab, write true', 'on the line of words too'); assert.strictEqual(click({ hold: { field: true, moves: false } }), 'grab, write true');
  assert.strictEqual(click({ hold: { field: true, moves: true } }), 'grab', 'it was dragged'); assert.strictEqual(click({ working: true }), 'grab', 'the list beside a job'); assert.strictEqual(click({ working: true, hold: { field: true, moves: false } }), 'grab, write true');
  assert.strictEqual(click({ talking: true }), 'grab', 'it goes on listening'); assert.strictEqual(click({ talking: true, hold: { field: true, moves: false } }), 'grab, unlisten, write true');
});

test('box: Enter sends, Shift and Enter begin a new line; the two choices stand side by side and only the other one changes something', () => {
  const js = app('ui/box.js'); const line = js.split('\n').find((l) => l.startsWith("$('t').addEventListener('keydown'")); const said = []; let on = null; const f = { requestSubmit: () => said.push('sent') };
  new Function('$', 'lines', 'line', 'single', 'recall', line)((id) => (id === 'f' ? f : { addEventListener: (_k, fn) => { on = fn; } }), ['x'], -1, () => true, (by) => said.push(`recall ${by}`)); const key = (k, o = {}) => { let kept = false; on({ key: k, preventDefault: () => { kept = true; }, ...o }); return kept; };
  assert.ok(key('Enter')); assert.ok(!key('Enter', { shiftKey: true })); assert.ok(!key('Enter', { isComposing: true }), 'it only chose a word of the input method'); assert.ok(key('Enter', { repeat: true })); assert.ok(key('ArrowUp')); assert.deepStrictEqual(said, ['sent', 'recall 1']);
  const page = app('ui/box.html'); assert.match(page, /id="sends" role="group"[^>]*><button[^>]*id="ask"[^>]*>Ask first<\/button><button[^>]*id="auto"[^>]*>Auto<\/button>/); assert.match(js, /if \(auto === \(how === 'auto'\)\) return;/); assert.ok(!/id="(?:ask|auto)"[^>]*aria-pressed="true"/.test(page), 'until the setting is known neither is lit'); assert.match(js, /let auto = null;/);
});

test('box: a press on “Pause” pauses, though the press itself is a use of the mouse and has made “Go on” of the button before the finger is up', () => {
  const js = app('ui/box.js'); const wired = js.slice(js.indexOf("$('rest').addEventListener('pointerdown'"), js.indexOf("\n", js.indexOf("$('rest').addEventListener('pointerdown'"))); const state = /let yours = false;.*?const handed = \(on\) => \{.*?\};/s.exec(js)[0];
  const run = (steps, rests = false) => { let at = 10000; const on = {}; const said = []; const el = { textContent: 'Pause', addEventListener: (k, f) => { on[k] = f; } }; const handed = new Function('$', 'api', 'performance', 'rests', `${state} ${wired}; return handed;`)((id) => (id === 'rest' ? el : { addEventListener() {} }), { call: (_n, a) => said.push(a.on) }, { now: () => at }, rests); for (const s of steps) { if (typeof s === 'number') at += s; else if (typeof s === 'boolean') handed(s); else on[s](); } return said; };
  assert.deepStrictEqual(run(['pointerdown', 20, true, 90, 'click']), [true], 'told while it is held down'); assert.deepStrictEqual(run([true, 15, 'pointerdown', 700, 'click']), [true], 'told a moment before, and a slow finger'); assert.deepStrictEqual(run(['pointerdown', 20, true, 650, false, 10, 'click']), [true]); assert.deepStrictEqual(run([true, 30, 'click']), [true], 'by the keyboard');
  assert.deepStrictEqual(run([true, 3000, 'pointerdown', 100, 'click']), [false], 'it has said “Go on” for a while'); assert.deepStrictEqual(run(['pointerdown', 100, 'click'], true), [false], 'it was paused'); assert.deepStrictEqual(run(['pointerdown', 100, 'click']), [true]);
  // The click on Stop is a use of the mouse too, and its job never goes on: what is known of the person's hand ends with the job, or the next one's “Pause” means “Go on”.
  const begins = js.split('\n').find((l) => l.includes('working = true; reins(true)')); const ends = js.split('\n').find((l) => l.includes('working = false; reins(false)')); assert.ok(begins.indexOf('handed(false)') > 0 && begins.indexOf('handed(false)') < begins.indexOf('resting(false)')); assert.ok(ends.indexOf('handed(false)') > ends.indexOf('rests = false'));
});

test('box: how long it took stands in figures, also over an hour, and a long path is shortened in its middle', () => {
  const js = app('ui/box.js'); const { took, short } = new Function(`${js.split('\n').filter((l) => /^const (two|LONG) = /.test(l)).join('\n')} return { took, short };`)();
  assert.deepStrictEqual([0, 9960, 59990, 60000, 75000, 3599000, 3735400].map((ms) => took(ms)), ['0.0 s', '9.9 s', '59 s', '1:00 min', '1:15 min', '59:59 min', '1:02:15 h']); assert.strictEqual(took(9960, true), '9 s');
  assert.strictEqual(short('/private/tmp/holiday-2026/pictures/drafts/work/trip-to-the-sea.odg'), '/private/…/trip-to-the-sea.odg'); assert.strictEqual(short('https://www.example.com/orders/2026/12/25/confirmation-4242.html'), 'example.com/…/confirmation-4242.html'); assert.strictEqual(short('C:\\Users\\Sam\\Documents\\Holiday\\2026\\list.xlsx'), 'C:\\Users\\…\\list.xlsx');
});

test('box: an order written while simple commands still run gives the keyboard back first, so they end and it is the next one; one to a job of the AI is told before its hands go on', async () => {
  const js = app('ui/box.js'); const from = js.indexOf('async function write(on) {'); const code = js.slice(from, js.indexOf('\n}\n', js.indexOf('async function send() {', from)) + 2); assert.ok(code.includes('async function send() {') && !/disabled = working/.test(js), 'the field takes letters at any time');
  const play = async (steers) => {
    const did = []; const t = { value: 'click B', focus() {}, blur() {} }; let held = true; let ends; const first = new Promise((r) => { ends = r; }); const goes = () => { if (!held) ends(); }; // the hands rest while the user writes; the first job ends only when they do not
    const call = async (what, o) => { did.push(what === 'write' ? `write ${o.on}` : `${what} ${o.text}`); if (what === 'write') { held = o.on; goes(); } if (what === 'tell' && !steers) await first; return { ok: true, did: steers ? 'steer' : 'run' }; };
    const send = new Function('t', 'api', 'steers', `let rest = 0, writing = true, typed = true, working = true; const QUIET = 1e6; const $ = (id) => (id === 't' ? t : { hidden: true }); const slim = () => {}, keep = () => {}, agreed = () => {}, told = () => {}, setText = (x) => { t.value = x; }; ${code} return send;`)(t, { call }, steers);
    const over = await Promise.race([send().then(() => true), new Promise((r) => setTimeout(() => r(false), 1000))]); return { over, did, left: t.value };
  };
  assert.deepStrictEqual(await play(false), { over: true, did: ['write false', 'tell click B'], left: '' }); assert.deepStrictEqual(await play(true), { over: true, did: ['tell click B', 'write false'], left: '' });
});
test('a late word about a step of its own way is no place where the user put it', () => {
  const code = part("box.on('moved', ", ' // where the user put it'); const run = (gliding, ago, shape = 'box') => { const putAt = { bar: null, box: null }; let f; new Function('box', 'putAt', 'ROUND', 'gliding', 'stepped', 'shape', `let seat = 1; ${code}`)({ on: (_, g) => { f = g; }, getPosition: () => [165, 450] }, putAt, ['voice', 'small'], gliding, Date.now() - ago, shape); f(); return putAt[shape] || null; };
  assert.deepStrictEqual(run(0, 500), [165, 450], 'the user moved it'); assert.strictEqual(run(0, 0), null, 'its own step'); assert.strictEqual(run(7, 900), null, 'its own step, told late: the box would stay in the middle of the screen'); assert.strictEqual(run(0, 500, 'small'), null);
});

test('window and bar: "I heard" stands only where something was heard', () => {
  for (const f of ['app.js', 'box.js']) { const t = fs.readFileSync(path.join(__dirname, '..', 'app', 'ui', f), 'utf8'); const line = t.split('\n').find((l) => /voice_did/.test(l) && /I heard|iHeard/.test(l)); assert.ok(line, f); assert.match(line, /e\.text \? (?:`I heard|iHeard)/, f); }
});
