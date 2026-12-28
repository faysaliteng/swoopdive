'use strict';
require('./helpers/seal');
const test = require('node:test'); const assert = require('node:assert'); const { createHeard } = require('../app/lib/heard');
const LONG = 'The bread costs three euros and the shop closes at six, and there is a second shop in the station that is open until ten.';
test('heard: what somebody spoke over is told once, with the part that they have not heard', () => {
  let t = 0; const h = createHeard({ now: () => t }); h.begins(LONG); t = 3000; h.breaks(); const s = h.told(); assert.match(s, /as far as “…The bread costs three euros/); assert.match(s, /not heard: “[^”]*station that is open until ten/); assert.strictEqual(h.told(), '');
});
test('heard: a sentence said to its end, a short one and one nearly over tell nothing', () => {
  let t = 0; const h = createHeard({ now: () => t }); h.begins(LONG); t = 8000; h.ends(); assert.strictEqual(h.told(), ''); h.begins('Yes, done.'); t += 100; h.breaks(); assert.strictEqual(h.told(), ''); h.begins(LONG); t += 7600; h.breaks(); assert.strictEqual(h.told(), '');
});
test('heard: the pace is learned from sentences said to their end, for each language', () => {
  let t = 0; const h = createHeard({ now: () => t }); h.begins(LONG, 'bn'); t += 24000; h.ends(); const at = (lang) => { h.begins(LONG, lang); t += 4000; h.breaks(); return h.told().match(/as far as “…([^”]*)”/)[1].length; }; assert.ok(at('bn') < at('en'), 'a slower voice has said less in the same time');
});
