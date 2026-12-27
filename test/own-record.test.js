'use strict';
/** "Show me once": what the helper has heard becomes steps in plain words, and what must not be kept is thrown away before it is a step. The events are made up; nothing listens here. */
const test = require('node:test'); const assert = require('node:assert'); const { EventEmitter } = require('node:events'); const { asLines, safe, createRecorder, ear, recordHelper } = require('../src/own/record'); const { read } = require('../src/own/steps');
const lines = (ev, o = {}) => { const l = asLines(ev.map(safe), { platform: 'darwin', home: '/Users/x', browser: 'Safari', ...o }); const r = read(l, { platform: o.platform || 'darwin' }); assert.ok(r.ok, `every line is understood: ${JSON.stringify(r.lines.filter((x) => !x.ok))}`); return l; };
const click = (name, role = 'AXButton', more = {}) => ({ evt: 'click', button: 'left', count: 1, name, role, x: 10, y: 10, ...more }); const text = (whole, name, role = 'AXTextField', more = {}) => ({ evt: 'text', whole, keys: whole, put: whole, cut: 0, name, role, ...more }); const key = (combo) => ({ evt: 'key', combo });

test('own record: an app, a menu and a text', () => {
  assert.deepStrictEqual(lines([{ evt: 'start', app: 'TextEdit' }, click('File', 'AXMenuBarItem'), click('New', 'AXMenuItem', { path: ['File', 'New'] }), text('Hello', '', 'AXTextArea'), key('return'), text('\nyou', '', 'AXTextArea'), key('cmd+s')]), ['Open TextEdit', 'Click "New" in the menu "File"', 'Type "Hello" and press Return', 'Type "you"', 'Press Cmd+S']);
  assert.deepStrictEqual(lines([{ evt: 'start', app: 'TextEdit' }]), [], 'only looking at a window is no step');
});
test('own record: the way to an app is one step, however it was gone', () => {
  const calc = [{ evt: 'app', app: 'Calculator' }, click('5')]; const want = ['Open Calculator', 'Click "5"'];
  assert.deepStrictEqual(lines([key('cmd+space'), text('calc', 'Spotlight Search', 'AXTextField', { app: 'Spotlight' }), key('return'), ...calc]), want); assert.deepStrictEqual(lines([key('cmd+tab'), ...calc]), want); assert.deepStrictEqual(lines([click('Calculator', 'AXDockItem', { file: '/System/Applications/Calculator.app/' }), ...calc]), want);
  assert.deepStrictEqual(lines([{ evt: 'start', app: 'Notes' }, click('New Note'), { evt: 'app', app: 'Mail' }, { evt: 'app', app: 'Notes' }, click('Share')]), ['Open Notes', 'Click "New Note"', 'Click "Share"'], 'passing by another app is none');
});
test('own record: pages, with the address as it was typed or as it opened, without what a shop has hung on', () => {
  assert.deepStrictEqual(lines([{ evt: 'start', app: 'Safari', url: 'https://shop.example/a?id=7&utm_source=mail' }, click('Cart', 'AXLink')]), ['Open https://shop.example/a?id=7', 'Click "Cart"']);
  assert.deepStrictEqual(lines([{ evt: 'start', app: 'Safari', url: 'https://old.example/' }, key('cmd+t'), text('shop.example/form', 'smart search field', 'AXTextField', { app: 'Safari' }), key('return'), { evt: 'page', url: 'https://www.shop.example/form' }]), ['Open shop.example/form']);
  assert.deepStrictEqual(lines([{ evt: 'start', app: 'Google Chrome', url: '' }, key('cmd+l'), text('red shoes', 'Address and search bar', 'AXTextField', { app: 'Google Chrome' }), key('return'), { evt: 'page', url: 'https://search.example/?q=red+shoes&sourceid=chrome' }]), ['Open https://search.example/?q=red+shoes in "Google Chrome"']);
});
test('own record: fields, ticks, lists, and which of several', () => {
  assert.deepStrictEqual(lines([{ evt: 'start', app: 'Forms' }, click('Name', 'AXTextField'), text('Mina', 'Name'), key('tab'), text('Lima', 'City'), click('I agree', 'AXCheckBox', { on: false }), click('News', 'AXCheckBox', { on: true }), click('Country', 'AXPopUpButton'), click('Peru', 'AXMenuItem', { path: ['Peru'], of: 'Country' }), click('Save', 'AXButton', { nth: 2 })]),
    ['Open Forms', 'Type "Mina" into "Name"', 'Type "Lima" into "City"', 'Tick "I agree"', 'Untick "News"', 'Choose "Peru" in "Country"', 'Click the second "Save"']);
  assert.deepStrictEqual(lines([{ evt: 'start', app: 'Forms' }, text('a "b" {c}', 'Name'), key('return')]).length, 2, 'quotation marks and braces in a text do no harm');
});
test('own record: double and right click, files, scrolling, keys pressed again', () => {
  const at = { x: 5, y: 5 }; assert.deepStrictEqual(lines([{ evt: 'start', app: 'Finder' }, click('a.txt', 'AXTextField', at), click('a.txt', 'AXTextField', { ...at, count: 2, file: '/Users/x/Desktop/a.txt' })]), ['Open Finder', 'Open the file "~/Desktop/a.txt"']);
  assert.deepStrictEqual(lines([{ evt: 'start', app: 'Notes' }, click('Idea', 'AXStaticText', at), click('Idea', 'AXStaticText', { ...at, count: 2 }), click('Idea', 'AXStaticText', { button: 'right' })]), ['Open Notes', 'Double-click "Idea"', 'Right-click "Idea"']);
  assert.deepStrictEqual(lines([{ evt: 'start', app: 'Notes' }, { evt: 'scroll', dy: -300 }, { evt: 'scroll', dy: -300 }, key('down'), key('down'), key('down')]), ['Open Notes', 'Scroll down 4 times', 'Press Down 3 times']);
});
test('own record: something without a name is clicked by its place, and the list says that this is not sure', () => {
  const l = lines([{ evt: 'start', app: 'Paint' }, click('', 'AXImage', { x: 44, y: 71 })]); assert.match(l[1], /44, 71/); assert.ok(read(l).lines[1].unsure || read(l).lines[1].note, 'marked as not sure');
});
test('own record: copying in the recording stays copying; what was copied before is typed', () => {
  assert.deepStrictEqual(lines([{ evt: 'start', app: 'Notes' }, key('cmd+c'), { evt: 'app', app: 'Mail' }, { evt: 'key', combo: 'cmd+v', put: 'the text', role: 'AXTextArea' }]), ['Open Notes', 'Copy', 'Open Mail', 'Paste']);
  assert.deepStrictEqual(lines([{ evt: 'start', app: 'Mail' }, { evt: 'key', combo: 'cmd+v', put: 'Lima', role: 'AXTextField', name: 'City' }]), ['Open Mail', 'Type "Lima" into "City"']);
});
test('own record: letters whose field nobody could see are asked for, never written down', () => {
  assert.deepEqual(lines([{ evt: 'start', app: 'Sign in' }, { evt: 'secret', name: '', by: 'key', unseen: true }, key('return')]).slice(-1), ['Wait for me "Type what belongs here, a text or a password, and press Return"']);
});

test('own record: passwords, codes and cards are never a step; the user is asked instead', () => {
  const all = lines([{ evt: 'start', app: 'Shop' }, click('Password', 'AXTextField', { secure: true }), { evt: 'secret', name: 'Password', by: 'key' }, key('return'), text('4242 4242 4242 4242', 'Card number'), key('tab'), text('12/34', 'Card expiry date'), text('987', 'CVC'), text('551204', 'One-time code'), text('4242424242424242', 'Reference'), { evt: 'key', combo: 'cmd+v', put: '4242 4242 4242 4242', name: 'Note', role: 'AXTextArea' }, text('4242424242424242', '', 'AXTextArea')]);
  assert.ok(!/4242|987|551204|12\/34/.test(all.join('\n')), all.join('\n')); assert.strictEqual(all[1], 'Wait for me "Type your password and press Return"'); assert.ok(all.slice(1).every((l) => /^Wait for me/.test(l)), all.join('\n'));
  for (const e of [text('4242 4242 4242 4242', 'Card number'), text('987', 'CVC'), text('551204', 'Verification code'), { evt: 'key', combo: 'cmd+v', put: '4242424242424242' }]) assert.ok(!/4242|987|551204/.test(JSON.stringify(safe(e))), 'nothing of it is kept in memory either');
  assert.deepStrictEqual(lines([{ evt: 'start', app: 'Shop' }, text('Library', 'Name'), text('1234', 'Room number')]), ['Open Shop', 'Type "Library" into "Name"', 'Type "1234" into "Room number"'], 'ordinary fields are');
});
test('own record: a check whether somebody is a person is left to the person', () => { assert.deepStrictEqual(lines([{ evt: 'start', app: 'Shop' }, click('I\'m not a robot', 'AXCheckBox', { on: false })]), ['Open Shop', 'Wait for me "Show that you are a person"']); });
test('own record: a long pause before a click waits for what is clicked, and dragging is left to the user', () => {
  assert.deepStrictEqual(lines([{ evt: 'start', app: 'Shop', at: 1 }, click('Export', 'AXButton', { at: 1000 }), click('Close', 'AXButton', { at: 31000 })]), ['Open Shop', 'Click "Export"', 'Wait until "Close" shows, at most 2 minutes', 'Click "Close"']);
  assert.deepStrictEqual(lines([{ evt: 'start', app: 'Finder' }, click('a.txt', 'AXImage'), { evt: 'drag', from: 'a.txt', to: 'Bin', role: 'AXImage' }]), ['Open Finder', 'Wait for me "Drag “a.txt” to “Bin”"']);
});
test('own record: on Windows with its own keys and places', () => {
  assert.deepStrictEqual(lines([key('win'), text('notepad', 'Search box', 'AXTextField'), key('return'), { evt: 'app', app: 'Notepad' }, text('Hello', '', 'AXTextArea'), key('ctrl+s')], { platform: 'win32', home: 'C:\\Users\\x' }), ['Open Notepad', 'Type "Hello"', 'Press Ctrl+S']);
});
test('own record: on Linux and Windows a menu, a table that opens, and a page in the browser read as on the Mac', () => {
  const linux = { platform: 'linux', home: '/home/x', browser: 'Firefox', isBrowser: (a) => /firefox/i.test(a) };
  assert.deepStrictEqual(lines([{ evt: 'start', app: 'Text Editor' }, { evt: 'click', app: 'Text Editor', role: 'AXMenuBarItem', name: 'File', button: 'left', count: 1, x: 20, y: 40 }, { evt: 'click', app: 'Text Editor', role: 'AXMenuItem', name: 'Save as…', path: ['File', 'Save as…'], button: 'left', count: 1, x: 30, y: 120 }, { evt: 'text', app: 'Text Editor', role: 'AXTextField', name: 'Name', put: 'note.txt', whole: 'note.txt', keys: 'note.txt', by: 'key' }, key('return')], linux), ['Open Text Editor', 'Click "Save as…" in the menu "File"', 'Type "note.txt" into "Name" and press Return']);
  assert.deepStrictEqual(lines([{ evt: 'start', app: 'Files' }, key('win'), text('fire', 'Search', 'AXTextField'), key('return'), { evt: 'app', app: 'Firefox', url: 'https://shop.example/list?utm_source=x' }, { evt: 'click', app: 'Firefox', role: 'AXCheckBox', name: 'In stock', on: false, button: 'left', count: 1, x: 5, y: 5 }], linux), ['Open https://shop.example/list', 'Tick "In stock"']);
  assert.deepStrictEqual(lines([{ evt: 'start', app: 'Notepad' }, { evt: 'click', role: 'taskbar', name: 'Calculator', button: 'left', count: 1 }, { evt: 'app', app: 'Calculator' }, { evt: 'click', app: 'Calculator', role: 'AXButton', name: 'Seven', button: 'left', count: 1, x: 9, y: 9 }], { platform: 'win32', home: 'C:\\Users\\x' }), ['Open Calculator', 'Click "Seven"']);
});
test('own record: every system has a helper that listens', () => { for (const p of ['darwin', 'win32', 'linux']) assert.strictEqual(typeof recordHelper(p).bin, 'function'); assert.strictEqual(recordHelper('sunos'), null); });
test('own record: hundreds of clicks and an unknown event', () => { const l = lines([{ evt: 'start', app: 'A' }, ...Array.from({ length: 900 }, (_, i) => click(`B${i}`)), { evt: 'moon' }]); assert.strictEqual(l.length, 901); });

/** A helper that is not there: what it says is given in. */
function helper() { const x = { said: null, own: null, stopped: 0 }; x.listen = (own, onLine, onEnd) => { x.own = own; x.say = onLine; x.gone = onEnd; return { stop: () => { x.stopped++; onLine({ evt: 'text', whole: 'last', keys: 'last', name: 'Name', role: 'AXTextField' }); onLine({ evt: 'end' }); onEnd(); } }; }; return x; }
test('own record: starting, stopping, and the last word that was still being typed', async () => {
  const h = helper(); const r = createRecorder({ listen: h.listen, own: () => [7], platform: 'darwin' }); const seen = []; const p = r.start((t, all) => seen.push([t, all.length])); h.say({ evt: 'ready', browser: 'Safari' }); assert.ok((await p).ok); assert.deepStrictEqual(h.own, [7]); assert.ok(r.on()); assert.strictEqual((await r.start()).ok, false, 'not twice');
  h.say({ evt: 'start', app: 'Notes' }); h.say(click('New Note')); assert.deepStrictEqual(seen.at(-1), ['Click "New Note"', 2]); const s = await r.stop(); assert.deepStrictEqual(s.lines, ['Open Notes', 'Click "New Note"', 'Type "last" into "Name"']); assert.strictEqual(r.on(), false); assert.strictEqual(h.stopped, 1); assert.strictEqual((await r.stop()).ok, false);
});
test('own record: without the permission it says so, and a helper that dies gives what it has', async () => {
  const h = helper(); const r = createRecorder({ listen: h.listen, platform: 'darwin' }); const p = r.start(); h.say({ evt: 'error', code: 'no_access', error: 'Accessibility is not turned on' }); const a = await p; assert.ok(!a.ok && a.access); assert.strictEqual(r.on(), false);
  let over = null; const q = r.start(() => {}, (l) => { over = l; }); h.say({ evt: 'ready' }); await q; h.say({ evt: 'start', app: 'Notes' }); h.say(click('A')); h.gone(); assert.deepStrictEqual(over, ['Open Notes', 'Click "A"']); assert.strictEqual(r.on(), false);
  const none = createRecorder({ listen: () => { throw new Error('The helper of SwoopDive is missing.'); } }); assert.match((await none.start()).error, /missing/);
});
test('own record: the ear takes lines that come in pieces, and closes the input to end', async () => {
  const c = new EventEmitter(); c.stdout = new EventEmitter(); c.stdout.setEncoding = () => {}; c.stdin = new EventEmitter(); let ended = 0; c.stdin.end = () => { ended++; }; let args = null; const got = []; let over = 0; const e = ear({ bin: () => 'h', args: ['x'], spawn: (b, a) => { args = [b, ...a]; return c; } })([1, 2], (x) => got.push(x), () => { over++; });
  c.stdout.emit('data', '{"evt":"rea'); c.stdout.emit('data', 'dy"}\nnonsense\n{"evt":"end"}\n'); assert.deepStrictEqual(got, [{ evt: 'ready' }, { evt: 'end' }]); assert.deepStrictEqual(args, ['h', 'x', '--record', '1,2']); e.stop(); assert.strictEqual(ended, 1); c.emit('error', new Error('x')); c.emit('close', 0); assert.strictEqual(over, 1);
});
