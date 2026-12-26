'use strict';
require('./helpers/seal');
/** The Rust app gives its pages their line to SwoopDive in a file of its own (tiny/js/page.js) instead of app/preload.js: what a page may ask for about the user's own jobs is the same in both. */
const { test } = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const path = require('path');
const names = (f) => { const m = /const OWN = \[([^\]]+)\];/.exec(fs.readFileSync(path.join(__dirname, '..', f), 'utf8')); assert.ok(m, `${f} names what can be asked`); return m[1].match(/'(\w+)'/g); };
test('own jobs: the pages of the Rust app can ask for the same things as before', () => {
  assert.deepStrictEqual(names('tiny/js/page.js'), names('app/preload.js')); const ui = fs.readFileSync(path.join(__dirname, '..', 'app', 'ui', 'own.js'), 'utf8'); const used = [...new Set([...ui.matchAll(/\bcall\.(\w+)\(/g)].map((m) => `'${m[1]}'`))]; assert.ok(used.length > 10); for (const u of used) assert.ok(names('tiny/js/page.js').includes(u), `the page asks for ${u}`);
});
