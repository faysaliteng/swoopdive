#!/usr/bin/env node
'use strict';
/** Was it understood? node heard.js <what was said> <what the made-up AI was asked, one request a line>: the order as SwoopDive wrote it down, against the one that was spoken. */
const fs = require('fs'); const [,, said, book] = process.argv; const words = (t) => t.toLowerCase().replace(/[^a-z ]/g, ' ').split(/\s+/).filter(Boolean); let all = []; try { all = fs.readFileSync(book, 'utf8').trim().split('\n').map((l) => JSON.parse(l)); } catch (_) { /* it was not asked */ }
const texts = all.flatMap((b) => b.messages.filter((m) => m.role === 'user').map((m) => (typeof m.content === 'string' ? m.content : m.content.map((c) => c.text || '').join('\n')))); const want = words(said); const score = (l) => { const w = words(l); return want.filter((x) => w.includes(x)).length; };
const line = texts.join('\n').split('\n').filter((l) => l.length < 200).map((l) => [score(l), l]).sort((a, b) => b[0] - a[0] || a[1].length - b[1].length)[0] || [0, '']; // the long lines are the app's own words to the AI, and most of these small words stand in them
const same = words(line[1]).join(' ').includes(want.join(' '));
console.log(`said:    ${said}\nwritten: ${line[1].slice(0, 300)}\n${same ? 'word for word' : `${line[0]} of ${want.length} words`}`); if (!all.length) console.log('the AI was asked nothing'); process.exit(same ? 0 : 1);
