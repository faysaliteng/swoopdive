'use strict';
/** The stop words and the other words with a meaning of their own are the same as on the computer (app/lib/words.js). This writes them where the app for iPhone finds them: node ios/tools/words.js */
const fs = require('fs'); const path = require('path'); const src = fs.readFileSync(path.join(__dirname, '../../app/lib/words.js'), 'utf8');
const list = (name) => { const m = new RegExp(`^const ${name} = (\\[[\\s\\S]*?\\])(?:;|\\.map)`, 'm').exec(src); if (!m) throw new Error(`no list ${name} in words.js`); return new Function(`return ${m[1]}`)(); };
const out = { stop: list('STOP'), pause: list('PAUSE'), goOn: list('ON'), please: list('PLEASE'), hurry: (() => { const m = /^const HURRY = (\[[\s\S]*?\])\.map/m.exec(src); return new Function('PAUSE', `return ${m[1]}`)(list('PAUSE')); })(), atOnce: list('AT_ONCE') };
const file = path.join(__dirname, '../SwoopCore/Sources/SwoopCore/Resources/words.json'); const text = `${JSON.stringify(out, null, 1)}\n`;
if (process.argv.includes('--check')) { if (fs.readFileSync(file, 'utf8') !== text) { console.error('words.json is older than app/lib/words.js: run node ios/tools/words.js'); process.exit(1); } } else fs.writeFileSync(file, text);
console.log(Object.entries(out).map(([k, v]) => `${k} ${v.length}`).join(', '));
