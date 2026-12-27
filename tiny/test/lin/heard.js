#!/usr/bin/env node
'use strict';
/**
 * Was it understood? node heard.js <what was said> <what the made-up AI was asked, one request a line>: the order as SwoopDive wrote it down, against the one that was spoken.
 * The order is the first line of what the user says. Nothing else is looked at: further down stand the app's own words and the jobs of before, and most of these small words are in them.
 */
const fs = require('fs'); const [,, said, book] = process.argv; const words = (t) => t.toLowerCase().replace(/[^a-z ]/g, ' ').split(/\s+/).filter(Boolean); let first = null; try { first = JSON.parse(fs.readFileSync(book, 'utf8').trim().split('\n')[0]); } catch (_) { /* it was not asked */ }
const user = first && first.messages.find((m) => m.role === 'user'); const text = !user ? '' : typeof user.content === 'string' ? user.content : user.content.map((c) => c.text || '').join('\n'); const line = text.split('\n')[0]; const want = words(said); const got = words(line); const same = got.join(' ') === want.join(' ');
console.log(`said:    ${said}\nwritten: ${line.slice(0, 300)}\n${same ? 'word for word' : `${want.filter((w) => got.includes(w)).length} of ${want.length} words`}`); if (!first) console.log('the AI was asked nothing'); process.exit(same ? 0 : 1);
