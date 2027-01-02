'use strict';
/**
 * Makes phones/rules.js: the computer's rules for sending, unchanged, in one file for the script engines of both phones, and the phones' side of them (front.js) at its end.
 *   node phones/tools/rules.js           writes it, and its copy in the iPhone app where that is there
 *   node phones/tools/rules.js --check   says nothing and ends with 0 when it is up to date; ends with 1 when one of the computer's files has changed
 * `--src <folder>` takes the computer's files from somewhere else than src/.
 */
const fs = require('fs'); const path = require('path'); const { createHash } = require('crypto');
const at = process.argv.indexOf('--src'); const root = path.join(__dirname, '../..'); const src = at > 0 ? path.resolve(process.argv[at + 1]) : path.join(root, 'src');
const OUT = [path.join(root, 'phones/rules.js'), path.join(root, 'ios/SwoopCore/Sources/SwoopCore/Resources/rules.js')]; // the second only where the iPhone app is
const read = (name) => fs.readFileSync(path.join(src, `${name}.js`), 'utf8'); const mark = (t) => createHash('sha256').update(t).digest('hex').slice(0, 16);

/**
 * Of gate.js, which decides on a computer about every step, the sending rules need four things. Only their lines are taken, as they stand: the rest speaks of programs, shells and checks that no phone has to do with.
 */
const PARTS = { gate: ['LOCAL_FLOOR', 'isTerminal', 'isChatApp', 'isCheckoutPage'] };
function taken(name, text) {
  if (!PARTS[name]) return text; const blocks = new Map(); let now = null;
  for (const line of text.split('\n')) { const m = /^(?:const|function) (\w+)/.exec(line); if (m) { now = [line]; blocks.set(m[1], now); } else if (now && /^(?:[ \t)}\]]|$)/.test(line)) { if (/^\s+\S|^[)}\]]/.test(line)) now.push(line); } else now = null; }
  const wanted = new Set(); const take = (n) => { if (wanted.has(n)) return; const b = blocks.get(n); if (!b) throw new Error(`${name}.js has no ${n} any more`); wanted.add(n); for (const w of b.join('\n').replace(/\/(?:[^/\\\n[]|\\.|\[(?:[^\]\\]|\\.)*\])+\/[a-z]*/g, ' ').replace(/'(?:[^'\\\n]|\\.)*'/g, ' ').match(/[A-Za-z_]\w*/g) || []) if (blocks.has(w)) take(w); };
  PARTS[name].forEach(take); return [...blocks].filter(([n]) => wanted.has(n)).map(([, b]) => b.join('\n')).concat(`module.exports = { ${PARTS[name].join(', ')} };`).join('\n');
}

function build() {
  const files = new Map(); const add = (name) => { if (files.has(name)) return; const text = read(name); const t = taken(name, text); files.set(name, { text, t }); for (const m of t.matchAll(/require\('([^']+)'\)/g)) { if (!/^\.\/[\w-]+$/.test(m[1])) throw new Error(`${name}.js needs ${m[1]}, which is not on a phone`); add(m[1].slice(2)); } };
  ['sending', 'keeps', 'doubt', 'unsent'].forEach(add); const orders = fs.readFileSync(path.join(root, 'phones/orders.js'), 'utf8'); const front = fs.readFileSync(path.join(__dirname, 'front.js'), 'utf8'); const store = fs.readFileSync(path.join(__dirname, 'store.js'), 'utf8');
  const head = ['/* Made by phones/tools/rules.js from the files of the computer version. Not to be changed by hand.', ...[...files].map(([n, f]) => `   src/${n}.js ${mark(f.text)}${PARTS[n] ? `, of it ${PARTS[n].join(', ')}` : ''}`), `   phones/orders.js ${mark(orders)}`, `   phones/tools/store.js ${mark(store)}`, `   phones/tools/front.js ${mark(front)} */`].join('\n');
  files.set('store', { t: store }); files.set('orders', { t: orders }); const part = ([n, f]) => `MADE[${JSON.stringify(n)}] = function (module, exports, require) {\n${f.t.trimEnd()}\n};\n`;
  return `${head}\nvar swoopRules = (function () {\n'use strict';\nvar MADE = {}; var HAD = {};\nfunction need(name) { var n = name.replace('./', ''); if (HAD[n]) return HAD[n].exports; var m = HAD[n] = { exports: {} }; MADE[n](m, m.exports, need); return m.exports; }\n${[...files].map(part).join('')}var module = { exports: null };\n${front.trimEnd()}\nreturn module.exports;\n})();\n`;
}

if (require.main === module) {
  const made = build(); const out = OUT.filter((f, i) => !i || fs.existsSync(path.dirname(f)));
  if (!process.argv.includes('--check')) { for (const f of out) fs.writeFileSync(f, made); console.log(`rules.js: ${made.length} signs`); } else {
    const old = out.filter((f) => !fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== made); const was = old.length && fs.existsSync(old[0]) ? fs.readFileSync(old[0], 'utf8').split('*/')[0].split('\n') : []; const news = made.split('*/')[0].split('\n').filter((l) => !was.includes(l)).map((l) => l.trim().split(' ')[0]);
    if (old.length) { console.error(`${old.map((f) => path.relative(root, f)).join(', ')}: older than ${news.join(', ') || 'what it is made from'}. Run node phones/tools/rules.js`); process.exit(1); }
  }
}
module.exports = { build };
