'use strict';
/** "Make this one blue": the thing that the person's own mouse was on while they said it. */
require('./helpers/seal'); const test = require('node:test'); const assert = require('node:assert'); const { createPointing, points, called } = require('../app/lib/pointing');
const rest = (ms) => new Promise((r) => { setTimeout(r, ms); });

test('pointing: which sentences point at something, in many languages, and which do not', () => {
  for (const s of ['make this one blue', 'delete that one', 'put it over there', 'move it there', 'click here', 'das hier bitte', 'diese Zeile löschen', 'এটা নীল করো', 'এখানে লেখো', 'इसे खोलो', 'supprime celui-ci', '把这个删掉', 'これを消して', 'usuń ten plik', 'what is my mouse on']) assert.ok(points(s), s);
  for (const s of ['', 'open Notes', 'is there any mail?', 'I think that is all', 'write a mail to Heather', 'the thistle picture', 'order two more']) assert.ok(!points(s), s);
});
test('pointing: a thing is told by its kind and its name; what stands in a field is not told', () => {
  assert.strictEqual(called({ role: 'AXButton', title: 'Save' }), 'the button “Save”'); assert.strictEqual(called({ role: 'AXStaticText', value: 'Total  12 €' }), 'the text “Total 12 €”'); assert.strictEqual(called({ role: 'AXTextField', title: 'Name', value: 'my secret' }), 'the field “Name”'); assert.strictEqual(called({ role: 'AXTextField', value: 'my secret' }), 'a field without a name');
  assert.strictEqual(called({ role: 'AXTextField', subrole: 'AXSecureTextField', title: 'Password' }), ''); assert.strictEqual(called(null), '');
});
test('pointing: where the mouse rested while they spoke, looked up at that moment; a place it only passed is not told', async () => {
  let at = { x: 100, y: 100 }; let page = 'Red'; const asked = []; const p = createPointing({ every: 5, cursor: async () => at, under: async (x, y) => { asked.push([x, y]); return { node: { role: 'AXButton', title: x < 200 ? page : 'Trash' }, app: { name: 'Shop' } }; }, screen: async () => ({ x: 0, y: 0, w: 1000, h: 500 }) });
  p.start(); await rest(330); page = 'Green'; at = { x: 150, y: 300 }; await rest(20); at = { x: 600, y: 400 }; await rest(330); const t = await p.told('put this one there');
  assert.match(t, /the button “Red” in Shop \(10 % from the left and 20 % from the top/); assert.match(t, /the button “Trash” in Shop \(60 % from the left and 80 % from the top/); assert.doesNotMatch(t, /Green/); assert.strictEqual(asked.length, 2); const n = asked.length; at = { x: 5, y: 5 }; await rest(300); assert.strictEqual(asked.length, n, 'it looks only while they speak');
});
test('pointing: nothing is told where the words point at nothing, where the mouse never rested, and where it cannot be seen', async () => {
  const p = createPointing({ every: 5, cursor: async () => ({ x: 1, y: 1 }), under: async () => ({ node: { role: 'AXButton', title: 'A' } }) }); p.start(); await rest(300); assert.strictEqual(await p.told('open Notes'), ''); p.start(); await rest(30); assert.strictEqual(await p.told('this one'), ''); assert.strictEqual(await p.told('this one'), '');
  const q = createPointing({ every: 5, cursor: async () => { throw new Error('no'); }, under: async () => null }); q.start(); await rest(40); assert.strictEqual(await q.told('this one'), '');
});
