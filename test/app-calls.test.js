'use strict';
/** What the main program asks of its parts has to be there: a name that nobody has stops the app at its start, and no other test starts it without a stand-in. */
require('./helpers/seal'); const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const path = require('path'); const os = require('os');
const { createStore } = require('../app/lib/store'); const { createService } = require('../app/lib/service'); const { createVoice } = require('../app/lib/voice'); const { createModels } = require('../app/lib/models');
const main = fs.readFileSync(path.join(__dirname, '..', 'app', 'main.js'), 'utf8'); const asked = (name) => [...new Set([...main.matchAll(new RegExp(`(?<![\\w.'"\`$])${name}\\.(\\w+)\\(`, 'g'))].map((m) => m[1]))];
test('main program: every call to the service and to the voice has somebody who answers', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'calls-')); try {
    const store = createStore({ dir }); const service = createService({ core: require('..'), tools: { createBadge: () => ({ start() {}, stop() {}, show() {}, hide() {}, close() {} }), ...require('../src/dialog') }, store, dir, emit: () => {}, access: { list: () => [] }, entry: { command: 'x', args: [] } });
    const names = asked('service'); assert.ok(names.length > 10, names.join()); for (const n of names) assert.strictEqual(typeof service[n], 'function', `service.${n} is asked for in app/main.js`);
    const ops = [...new Set([...main.matchAll(/service\.call\('(\w+)'/g)].map((m) => m[1]))]; const text = fs.readFileSync(path.join(__dirname, '..', 'app', 'lib', 'service.js'), 'utf8'); for (const n of ops) assert.match(text, new RegExp(`[\\s{,]${n}(?::|\\(|,)`), `service.call('${n}')`);
    const voice = createVoice({ store, service, models: createModels({ dir, fetch: async () => { throw new Error('no network here'); } }), emit: () => {}, spawn: () => { throw new Error('nobody listens here'); } }); const said = asked('voice'); assert.ok(said.length > 5, said.join()); for (const n of said) assert.strictEqual(typeof voice[n], 'function', `voice.${n} is asked for in app/main.js`);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
