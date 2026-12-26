'use strict';
/** `node --test` must never start a script that uses the real screen: it did, and one of them pressed "Start" in an installed SwoopDive. */
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const path = require('path'); const { spawnSync } = require('child_process');
const LOCK = "'use strict';\nrequire('./helpers/by-hand');\n";
const pages = ['box-page.js', 'card-page.js', 'small-page.js', 'updates-page.js', 'voice-page.js', 'walk-page.js', 'wallet-page.js', 'window-page.js']; // these need Electron and end by themselves without it

test('every script in this folder that is not a test is locked first of all', () => {
  const all = fs.readdirSync(__dirname).filter((f) => f.endsWith('.js') && !f.endsWith('.test.js') && !pages.includes(f)); assert.ok(all.length > 8);
  for (const f of all) assert.ok(fs.readFileSync(path.join(__dirname, f), 'utf8').startsWith(LOCK), f);
});
test('started by the test runner such a script ends before its first line; started by hand it runs', () => {
  const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'by-hand-'));
  try {
    const f = path.join(dir, 'live.js'); fs.writeFileSync(f, `require(${JSON.stringify(path.join(__dirname, 'helpers', 'by-hand.js'))}); console.log('at work');\n`);
    const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;
    assert.match(spawnSync(process.execPath, [f], { env, encoding: 'utf8' }).stdout, /at work/);
    const r = spawnSync(process.execPath, ['--test', '--test-reporter=tap', f], { env, encoding: 'utf8' }); assert.match(r.stdout, /# fail 0/); assert.doesNotMatch(r.stdout, /at work/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
