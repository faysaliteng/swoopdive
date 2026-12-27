'use strict';
/** "Keep it, without an AI" (src/own/keep.js): what an AI did becomes steps of the user's own list. The actions are those the engine tells (`onDid`), with made-up names. */
const test = require('node:test'); const assert = require('node:assert'); const { createTrail, keepOf, decide, fix, perRow, worth } = require('../src/own/keep'); const { read } = require('../src/own/steps');
const isBrowser = (a) => /safari|firefox|chrome/i.test(typeof a === 'string' ? a : (a && a.name) || '');
/** A computer as the engine sees it: `at(app, window, page, names)` is what is in front, then the actions. */
function work() {
  const t = createTrail(); let view = null; let app = { name: '' }; let at = 1000; let n = 0; const el = (label, kind, role, more = {}) => ({ id: `e${++n}`, label, kind, role, value: '', frame: { x: 100, y: 40 * n, w: 80, h: 20 }, center: { x: 140, y: 40 * n + 10 }, ...more });
  const say = (name, args, met = {}, res = { ok: true }, secret = '') => t.note({ name, args, res, met: { view, app, ...met }, app, at: at += 900, secret });
  return { trail: t, list: () => t.list(), front(a, window = '', page = '', labels = []) { app = { name: a }; view = { focusedWindow: window, page, windowFrame: { x: 100, y: 0, w: 900, h: 700 }, elements: labels.map((l) => (typeof l === 'string' ? el(l, 'button', 'AXButton') : l)) }; }, el,
    click(label, kind = 'button', args = {}, more = {}) { const e = el(label, kind, more.role || { 'menu item': 'AXMenuItem', 'menu bar item': 'AXMenuBarItem', link: 'AXLink', row: 'AXRow', checkbox: 'AXCheckBox', 'pop up button': 'AXPopUpButton', 'text field': 'AXTextField' }[kind] || 'AXButton', more); say('click', args.byPlace ? {} : { name: label, ...args }, { el: e, of: null, pt: e.center }, more.res || { ok: true }); },
    type(text, into = '', kind = 'text field', more = {}) { const f = into || kind ? el(into, kind, kind === 'text area' ? 'AXTextArea' : 'AXTextField', { secure: more.secure, value: more.value || '' }) : null; if (view && f) view.elements = [...view.elements, f]; say('type', { text, ...(more.args || {}) }, { focused: f }, more.res || { ok: true, typed: text.length }, more.secret || ''); },
    key: (combo, res) => say('key', { combo }, {}, res || { ok: true }), open: (a, res) => say('open', { app: a }, {}, res || { ok: true }), say };
}
const keep = (w, order, o = {}) => { const r = keepOf(w.list(), { order, platform: 'darwin', home: '/Users/x', browser: 'Safari', isBrowser, ...o }); if (r.ok) { const q = read(r.lines, { platform: 'darwin' }); assert.ok(q.ok, `every line is understood: ${JSON.stringify(q.lines.filter((x) => !x.ok))}`); } return r; };
const byKind = (r, k) => r.notes.filter((n) => n.kind === k);

test('own keep: a form on a page, with what the order named as values', () => {
  const w = work(); w.front('Safari', 'Start'); w.key('cmd+t'); w.type('members.example/new\n', 'Address and search bar', 'text field', { role: 'AXTextField' }); w.front('Safari', 'Members', 'https://members.example', ['Members', 'Save']);
  w.click('Name', 'text field'); w.key('cmd+a'); w.type('Mia Berg', 'Name'); w.click('Town', 'text field'); w.type('Oakfield', 'Town'); w.click('Newsletter', 'checkbox', { on: true }, { value: '0' }); w.click('Save');
  const r = keep(w, 'Put Mia Berg from Oakfield into the form on members.example/new, with the newsletter'); assert.ok(r.ok && r.ready);
  assert.deepStrictEqual(r.lines, ['Ask me for {Name}, usually "Mia Berg"', 'Ask me for {Town}, usually "Oakfield"', 'Open members.example/new', 'Type "{Name}" into "Name"', 'Type "{Town}" into "Town"', 'Tick "Newsletter"', 'Click "Save"']);
  assert.deepStrictEqual(byKind(r, 'value').map((n) => [n.name, n.value]), [['Name', 'Mia Berg'], ['Town', 'Oakfield']]); assert.strictEqual(byKind(r, 'decided').length, 0); assert.strictEqual(r.name, 'Put Mia Berg from Oakfield into the form on…');
  const f = fix(r, 'Town'); assert.deepStrictEqual(f.lines.slice(0, 4), ['Ask me for {Name}, usually "Mia Berg"', 'Open members.example/new', 'Type "{Name}" into "Name"', 'Type "Oakfield" into "Town"']);
  const p = perRow(r, '~/Documents/members.csv', ['Name', 'City']); assert.ok(!p.why); assert.deepStrictEqual(p.lines.slice(0, 4), ['For each row of "~/Documents/members.csv"', 'Open members.example/new', 'Type "{Name}" into "Name"', 'Type "{City}" into "Town"']); assert.strictEqual(p.lines[p.lines.length - 1], 'End'); assert.ok(read(p.lines, { platform: 'darwin' }).ok);
  assert.ok(perRow(r, '~/x.csv', []).why);
});
test('own keep: a file and a menu; the file comes from the order', () => {
  const w = work(); w.open('/Users/x/Documents/report.txt'); w.front('TextEdit', 'report.txt', '', ['report.txt']); w.click('File', 'menu bar item'); w.click('Export as PDF…', 'menu item'); w.type('report june', 'Save As'); w.click('Save');
  const r = keep(w, 'Make a PDF of ~/Documents/report.txt and call it report june'); assert.deepStrictEqual(r.lines, ['Ask me for the file {File}, usually "/Users/x/Documents/report.txt"', 'Ask me for {Save As}, usually "report june"', 'Open the file "{File}"', 'Click "Export as PDF…" in the menu "File"', 'Type "{Save As}" into "Save As"', 'Click "Save"']);
});
test('own keep: two programs, a list that opens, and a shortcut', () => {
  const w = work(); w.open('Notes'); w.front('Notes', 'Notes', '', ['New Note']); w.key('cmd+a'); w.key('cmd+c'); w.open('TextEdit'); w.front('TextEdit', 'Untitled', '', ['Bold']); w.key('cmd+v'); w.click('Font', 'pop up button'); w.click('Helvetica', 'menu item'); w.key('cmd+s');
  assert.deepStrictEqual(keep(w, 'Copy my note into TextEdit in Helvetica and save it').lines, ['Open Notes', 'Press Cmd+A', 'Copy', 'Open TextEdit', 'Paste', 'Choose "Helvetica" in "Font"', 'Press Cmd+S']);
});
test('own keep: detours fall out: a wrong page and back, what was undone, what failed, a field filled twice, a menu put away', () => {
  const w = work(); w.front('Safari', 'Shop', 'https://shop.example', ['Shop', 'Help', 'Search']); w.click('Help', 'link'); w.front('Safari', 'Help', 'https://shop.example/help', ['Questions']); w.say('scroll', { dy: 12 }); w.key('cmd+['); w.front('Safari', 'Shop', 'https://shop.example', ['Shop', 'Help', 'Search']);
  w.click('Nowhere', 'button', {}, { res: { ok: false, reason: 'no control named' } }); w.click('Search', 'text field'); w.type('red shoes', 'Search'); w.click('Search', 'text field'); w.key('cmd+a'); w.type('blue lamp', 'Search'); w.click('View', 'menu bar item'); w.key('escape'); w.click('Go'); w.front('Safari', 'Results', 'https://shop.example/s', ['Results', 'Sort']); w.click('Remove filter'); w.key('cmd+z'); w.say('look', {}); w.say('scroll', { dy: 30 });
  const r = keep(w, 'Search the shop for a blue lamp'); assert.deepStrictEqual(r.lines, ['Ask me for {Search}, usually "blue lamp"', 'Open Safari', 'Type "{Search}" into "Search"', 'Click "Go"']); assert.ok(r.left >= 8, `${r.left} actions were not needed`);
});
test('own keep: what is written and emptied again, and letters that went in twice', () => {
  const w = work(); w.front('TextEdit', 'Untitled', '', ['Bold']); w.type('wrong words', '', 'text area'); w.key('cmd+a'); w.key('backspace'); w.type('Good mor', '', 'text area', { res: { ok: false, typed: 5, reason: 'another app came to the front' } }); w.type('morning', '', 'text area');
  assert.deepStrictEqual(keep(w, 'Write "Good morning"').lines, ['Ask me for {Text}, usually "Good morning"', 'Open TextEdit', 'Type "{Text}"']);
});
test('own keep: where the AI wrote or chose something itself it says so, with three ways on', () => {
  const w = work(); w.front('Mail', 'Inbox', '', ['Reply', 'Inbox']); w.click('Offer from Lindqvist, 1,240.00', 'row'); w.click('Reply'); w.front('Mail', 'Re: Offer', '', ['Send Later', 'Attach']); w.type('Thank you for your offer. We take it.', 'Message', 'text area');
  const r = keep(w, 'Choose the best offer and write a friendly answer'); const d = byKind(r, 'decided'); assert.strictEqual(d.length, 2); assert.match(d[0].said, /^Here the AI chose “Offer from Lindqvist, 1,240.00”\.$/); assert.match(d[1].said, /wrote “Thank you for your offer/);
  assert.deepStrictEqual(r.lines, ['Open Mail', 'Click "Offer from Lindqvist, 1,240.00"', 'Click "Reply"', 'Wait until "Send Later" shows', 'Type "Thank you for your offer. We take it."']);
  const a = decide(r, d[0].at, 'ask'); assert.deepStrictEqual(a.lines.slice(0, 3), ['Ask me for {Choice}, usually "Offer from Lindqvist, 1,240.00"', 'Open Mail', 'Click "{Choice}"']); const e = a.notes.filter((n) => n.kind === 'decided'); const b = decide(a, e[1].at, 'ai'); assert.match(b.lines[b.lines.length - 1], /^Let the AI do: "Fill in Message here as in: Choose the best offer/); assert.ok(read(b.lines, { platform: 'darwin' }).ok);
  const back = decide(b, b.notes.filter((n) => n.kind === 'decided')[0].at, 'always'); assert.deepStrictEqual(back.lines.slice(0, 2), ['Open Mail', 'Click "Offer from Lindqvist, 1,240.00"']);
  assert.deepStrictEqual(fix(a, 'Choice').lines, r.lines, 'and back, from the value'); assert.deepStrictEqual(perRow(a, 'x.csv', ['Choice']).lines.slice(0, 3), ['For each row of "x.csv"', 'Open Mail', 'Click "{Choice}"']);
  const s = keep(w, 'Choose the best offer and write a friendly answer', { sealed: true }); assert.ok(!/Lindqvist|Thank you/.test(JSON.stringify(s)), 'for the history nothing of what the AI wrote or read'); assert.deepStrictEqual(s.lines.slice(0, 2), ['Ask me for {Choice}', 'Ask me for {Message}']);
});
test('own keep: passwords and cards are not in it', () => {
  const w = work(); w.front('Safari', 'Sign in', 'https://bank.example', ['Sign in']); w.type('mia', 'User'); w.type('Sommer-77-Regen', 'Password', 'text field', { secure: true, secret: 'given' }); w.type('', 'Password', 'text field', { secure: true, args: { password: 'saved' }, secret: 'password' }); w.type('', 'Card number', 'text field', { args: { card: 'Company card', part: 'number' }, secret: 'card' }); w.click('Sign in');
  const all = JSON.stringify(w.list()); assert.ok(!/Sommer|Regen/.test(all), 'it is thrown away at once'); const r = keep(w, 'Sign in as mia with Sommer-77-Regen'); assert.ok(!/Sommer|Regen/.test(JSON.stringify({ ...r, name: '' }))); assert.ok(r.lines.includes('Wait for me "Type your password"')); assert.ok(r.lines.includes('Type my password for bank.example')); assert.ok(r.lines.includes('Type the number of my card "Company card"'));
});
test('own keep: no button after a job that failed, that asks something, or that only looked', () => {
  const w = work(); w.front('Safari', 'Shop', 'https://shop.example', ['Shop']); w.say('look', {}); w.say('scroll', { dy: 10 }); assert.strictEqual(worth({ status: 'done', message: 'It costs 12 euros.' }, w.list()), false); assert.strictEqual(keepOf(w.list(), { order: 'What does it cost?', isBrowser }).ok, false);
  w.click('Buy'); assert.strictEqual(worth({ status: 'done', message: 'Done.' }, w.list()), true); assert.strictEqual(worth({ status: 'failed', message: 'It did not open.' }, w.list()), false); assert.strictEqual(worth({ status: 'stopped', message: 'You stopped it.' }, w.list()), false); assert.strictEqual(worth({ status: 'done', message: 'Which of the two do you mean?' }, w.list()), false);
});
test('own keep: by place, by which of several, and what cannot be repeated', () => {
  const w = work(); const d1 = w.el('Delete', 'button', 'AXButton'); const d2 = w.el('Delete', 'button', 'AXButton'); w.front('Paint', 'Picture', '', [d1, d2]); w.say('click', { x: 1, y: 1 }, { el: d2, pt: d2.center }); w.say('click', { x: 400, y: 300 }, { el: null, pt: { x: 400, y: 300 } }); w.say('drag', { x: 1, y: 1, x2: 9, y2: 9 }, { el: w.el('Brush', 'image', 'AXImage') }); w.say('react', {});
  const r = keep(w, 'Paint a tree'); assert.deepStrictEqual(r.lines.slice(0, 3), ['Open Paint', 'Click the second "Delete"', 'Click at 300, 300 in the window']); assert.strictEqual(byKind(r, 'place').length, 1); assert.strictEqual(byKind(r, 'hand').length, 2);
});
test('own keep: a very long job is cut and stays quick', () => { const w = work(); w.front('Safari', 'A', 'https://a.example', ['A']); for (let i = 0; i < 900; i++) w.click(`Entry ${i}`); const t = Date.now(); const r = keep(w, 'Click them all'); assert.ok(r.ok && w.trail.cut()); assert.strictEqual(r.lines.length, 401); assert.ok(Date.now() - t < 2500, `${Date.now() - t} ms`); });
