'use strict'; require('./helpers/seal');
// "Look at me": one picture through the camera when the user asks for it, and only then.
const test = require('node:test'); const assert = require('node:assert'); const { createCamera } = require('../app/lib/camera'); const words = require('../src/camera-words'); const { readLine } = require('../src/hand-lines');
const JPEG = `data:image/jpeg;base64,${'A'.repeat(400)}`; const tick = () => new Promise((r) => { setImmediate(r); });
function room(o = {}) { const page = []; const box = []; const c = createCamera({ page: (e) => page.push(e), show: (e) => box.push(e), lateMs: 60, idleMs: 40, ...o }); return { c, page, box, last: () => page[page.length - 1] }; }

test('the camera goes on for one picture and off again; the box shows it meanwhile, and nobody else hears of the picture', async () => {
  const { c, page, box, last } = room(); const is = c.look(); await tick(); assert.deepStrictEqual(page.map((e) => [e.on, e.take]), [[true, undefined], [undefined, true]]); const { id } = last(); assert.ok(c.on());
  c.sees({ id, frame: JPEG }); c.sees({ id: id + 1, frame: JPEG }); c.sees({ id, frame: 'https://x.example/a.jpg' }); assert.strictEqual(box.filter((e) => e.frame).length, 1, 'only small pictures of this look');
  c.took({ id: id + 1, data: JPEG }); assert.ok(c.on(), 'another look is not this one'); c.took({ id, data: JPEG, width: 640, height: 480 }); const r = await is; assert.deepStrictEqual([r.ok, r.mimeType, r.width, r.data.length], [true, 'image/jpeg', 640, 400]);
  assert.ok(!c.on()); assert.strictEqual(last().on, false); assert.deepStrictEqual(box[box.length - 1], { kind: 'camera', on: false, took: true });
});
test('woken up early it is on once only, and goes off when nobody takes a picture', async () => {
  const { c, page, last } = room(); c.warm(); c.warm(); await tick(); assert.strictEqual(page.length, 1); const is = c.look(); await tick(); assert.strictEqual(page.length, 2, 'it is not opened a second time'); c.took({ id: last().id, data: JPEG }); assert.ok((await is).ok);
  c.warm(); await tick(); assert.ok(c.on()); await new Promise((r) => { setTimeout(r, 70); }); assert.ok(!c.on()); assert.strictEqual(last().on, false);
});
test('turned off, not allowed, no camera, no answer, a job that ends: said in words, and never left on', async () => {
  const off = room({ on: () => false }); assert.match((await off.c.look()).error, /turned off/); off.c.warm(); await tick(); assert.strictEqual(off.page.length, 0);
  const no = room({ may: async () => 'macOS does not let me.' }); assert.strictEqual((await no.c.look()).error, 'macOS does not let me.'); assert.strictEqual(no.page.length, 0);
  const none = room(); const a = none.c.look(); await tick(); none.c.failed({ id: none.last().id, error: 'This computer has no camera that I can use.' }); assert.match((await a).error, /no camera/); assert.ok(!none.c.on());
  const late = room(); assert.match((await late.c.look()).error, /did not answer/); assert.strictEqual(late.last().on, false); const over = room(); const b = over.c.look(); await tick(); over.c.close(); assert.strictEqual((await b).ok, false); assert.strictEqual(over.last().on, false);
  const again = room(); const d = again.c.look(); await tick(); again.c.took({ id: again.last().id, data: 'x' }); assert.strictEqual((await d).ok, false, 'no picture is no picture');
});
test('the words that open it at once are clear ones; the line of the AI is camera, by itself', () => {
  for (const t of ['look at me', 'Can you see me?', 'what am I holding', 'use the camera', 'schau mich mal an', 'আমাকে দেখো', 'আমার হাতে এটা কী', 'मुझे देखो', 'mírame', 'カメラで見て']) assert.ok(words.clear(t), t);
  for (const t of ['buy a camera on ebay', 'open the camera settings', 'look at this page', 'read this recipe', 'see me in the list', 'find a webcam under 50 euro', 'rename the photo of my camera']) assert.ok(!words.clear(t), t);
  assert.ok(words.asks('is my camera broken?')); assert.ok(!words.asks('read this')); assert.deepStrictEqual(readLine('camera').skill, { op: 'camera' }); assert.deepStrictEqual(readLine('camera once more').skill, { op: 'camera' }); assert.ok(!(readLine('camera settings') || {}).skill); assert.match(words.HOW, /^- camera$/m);
});
