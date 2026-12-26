'use strict';
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const path = require('path');
const TINY = path.join(__dirname, '..', '..'); const read = (f) => fs.readFileSync(path.join(TINY, f), 'utf8');

test('what the engine asks for at the start is told by the side of the system: what is missing there is silently "no"', () => {
  const asked = new Set(); for (const f of fs.readdirSync(path.join(TINY, 'js')).filter((n) => n.endsWith('.js'))) for (const m of read(`js/${f}`).matchAll(/\bhello\.([a-z]\w*)/gi)) asked.add(m[1]);
  const main = read('src/main.rs'); const from = main.indexOf('fn hello()'); assert.ok(from > 0 && asked.size > 30); const told = main.slice(from, main.indexOf('\nfn version()', from));
  assert.deepStrictEqual([...asked].filter((k) => !told.includes(`"${k}":`) && !told.includes(`v["${k}"] =`)), []);
});

test('the copy from the Microsoft Store knows that it is one', () => {
  assert.match(read('src/main.rs'), /"store": swoopdive_update::setup::from_store\(\)/); assert.match(read('js/node.js'), /windowsStore: hello\.store \|\| undefined/); assert.match(read('../app/main.js'), /const SHOP = !!process\.windowsStore/);
});
