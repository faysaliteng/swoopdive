'use strict';
/** Nothing in the bar or the box is cut, broken, on top of something else or too near to it: measured in the real page, in every state. */
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const path = require('path'); const { states, STATES, LOOKS } = require('./helpers/box-measure'); const { PARTS } = require('./helpers/window-measure'); const { mine } = require('./helpers/measure');
states(1);

test('measuring: every share of the work has its file, and together they are the whole of it', () => {
  for (const [name, call, n] of [['app-box-measure', 'states', STATES], ['app-box-looks', 'looks', LOOKS], ['app-window-measure', 'pages', PARTS]]) for (let i = 1; i <= n; i++) assert.ok(fs.readFileSync(path.join(__dirname, `${name}${i > 1 ? `-${i}` : ''}.test.js`), 'utf8').includes(`${call}(${i});`), `${name}, ${i} of ${n}`);
  const all = Array.from({ length: 23 }, (_, i) => i); const got = []; const was = process.env.MEASURE_SHARE; for (const i of [1, 2, 3, 4]) { process.env.MEASURE_SHARE = `${i}/4`; got.push(...mine(all)); assert.ok(mine(all, (x) => x === 7).includes(7)); } delete process.env.MEASURE_SHARE; assert.deepStrictEqual(mine(all), all); if (was) process.env.MEASURE_SHARE = was; assert.deepStrictEqual(got.sort((a, b) => a - b), all);
});

test('measuring: a page takes what it uses from helpers/measure.js, so none breaks off without a word and waits for its limit', () => {
  for (const f of fs.readdirSync(__dirname).filter((n) => n.endsWith('-page.js'))) { const js = fs.readFileSync(path.join(__dirname, f), 'utf8'); const taken = (/const \{ ([\w, ]+) \} = require\('\.\/helpers\/measure'\)/.exec(js) || ['', ''])[1].split(', '); for (const x of ['tell', 'broke', 'mine', 'worn']) if (new RegExp(`(?<![\\w.$'"])${x}\\(`).test(js) && !new RegExp(`(?:function|const|let) ${x}\\b`).test(js)) assert.ok(taken.includes(x), `${f} uses ${x}()`); }
});
