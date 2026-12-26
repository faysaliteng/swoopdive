'use strict';
/** The bar and the box, measured in their real page (`box-page.js`). The work is shared out over the files app-box-measure*.test.js and app-box-looks*.test.js, one line each: together they measure every state. */
const test = require('node:test'); const assert = require('node:assert'); const { measured, skip, LIMIT } = require('./measure'); const looks = require('../../app/lib/look'); const STATES = 4; const LOOKS = 4; const options = { skip, timeout: LIMIT + 10000 };
const wrong = (list) => list.filter((x) => x.bad.length).map((x) => `${x.kind} “${x.name}”, ${x.lang}, ${x.wide} wide, ${x.look ? JSON.stringify(x.look) : `${x.letters * 100} %`}: ${x.bad.join('; ')}`);

const states = (n) => test(`bar and box: every state, usual and small, English, German, Hindi, Bengali and Arabic, letters of 100 % and 150 %: nothing outside, on each other, cut or crowded, and every line runs the way it is written (${n} of ${STATES})`, options, async () => {
  const { letters, list } = await measured('box-page.js', { share: `${n}/${STATES}` }); assert.strictEqual(letters, 1.5, 'the letters really are larger'); assert.ok(list.length >= 1400 / STATES, `${list.length} measured`);
  assert.deepStrictEqual(wrong(list), []);
  assert.ok(list.some((x) => x.time === '1:02:15 h') && list.some((x) => x.time === '1:15 min')); assert.ok(list.some((x) => x.kind === 'box' && x.wide === 400 && x.letters === 1 && x.invites === 'Tell it something while it works'), 'the whole sentence where it fits');
});

const inLooks = (n) => test(`bar and box in every size, width, theme and design of the settings, with everything in it and with the current step only: nothing cut, on each other or pale, never taller than its window, and a question never shines through (${n} of ${LOOKS})`, options, async () => {
  const { list } = await measured('box-page.js', { share: `${n}/${LOOKS}`, env: { LOOKS: '1' } }); assert.deepStrictEqual(wrong(list), []); assert.ok(list.length >= 7500 / LOOKS, `${list.length} measured`);
  const elsewhere = { floats: ['voice', 'none'], beside: ['text', 'none'], boxSide: ['left'], asksAt: ['box'] }; /* the voice button and the words beside it are measured in voice-page.js; the side is only a place; a question in the box is one of the states above; nothing at all is nothing to measure */
  for (const [k, all] of Object.entries(looks.CHOICES)) for (const v of all) assert.ok((elsewhere[k] || []).includes(v) || list.some((x) => x.look[k] === v), `${k}: ${v}`); for (const size of looks.RANGE.barSize) assert.ok(list.some((x) => x.look.barSize === size), String(size));
  const tall = (o) => list.find((x) => x.lang === 'en' && x.kind === 'box' && x.name === 'works' && Object.entries({ barSize: 100, boxWide: 'normal', theme: 'ocean', design: 'glass', ...o }).every(([k, v]) => x.look[k] === v)).height; assert.ok(tall({ boxShows: 'step' }) < tall({ boxShows: 'all' }) / 3, 'the small box is small');
});
module.exports = { states, looks: inLooks, STATES, LOOKS };
