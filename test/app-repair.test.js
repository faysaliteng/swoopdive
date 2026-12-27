'use strict';
/** "Shows on, but does not work?": macOS's own tool, only for SwoopDive's own entry, only for one permission, only after a click. No test here runs tccutil: the runner is made up. */
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const os = require('os'); const path = require('path'); const { createRepair, SERVICES, SAYS } = require('../app/lib/repair'); const { OWN } = require('../app/lib/mac-app'); const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

function world(o = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'swoopdive-re-')); const x = { dir, ran: [], opened: [], notes: [], busy: false, id: OWN, answer: { ok: true, out: '', err: '' } };
  const run = async (file, args) => { x.ran.push([file, ...args]); return file === '/usr/bin/plutil' ? { ok: true, out: `${args[1] === 'CFBundleIdentifier' ? x.id : '1.0.0'}\n`, err: '' } : x.answer; };
  x.make = (more = {}) => createRepair({ mac: true, packed: true, version: '0.13.0', file: path.join(dir, 'permissions.json'), exec: '/Applications/SwoopDive.app/Contents/MacOS/SwoopDive', open: (id) => x.opened.push(id), busy: () => x.busy, note: (n) => x.notes.push(n), run, ...o, ...more }); x.re = x.make(); return x;
}
const tcc = (x) => x.ran.filter((r) => /tccutil/.test(r[0])); const over = (x) => fs.rmSync(x.dir, { recursive: true, force: true }); const line = (id, on) => ({ id, name: id, on });

test('repair: one press removes exactly the one entry of SwoopDive and opens the settings page; the second press does not run it again', async () => {
  for (const [id, service] of [['screen', 'ScreenCapture'], ['control', 'Accessibility']]) {
    const x = world(); x.re.mark(line(id, true)); x.re.refused(id); assert.deepStrictEqual([x.ran, x.opened], [[], []], 'nothing by itself'); assert.deepStrictEqual(await x.re.mend(id), { ok: true }); assert.deepStrictEqual(tcc(x), [['/usr/bin/tccutil', 'reset', service, OWN]]); assert.deepStrictEqual(x.opened, [id]); assert.strictEqual(x.notes.length, 1); assert.strictEqual(x.re.mark(line(id, false)).mend, 'done');
    assert.deepStrictEqual(await x.re.mend(id), { ok: false, error: SAYS.once }); assert.strictEqual(tcc(x).length, 1); await x.re.mend(id === 'screen' ? 'control' : 'screen'); assert.strictEqual(tcc(x).length, 2, 'the other one is still free'); over(x);
  }
});
test('repair: two presses at the same moment run it once', async () => { const x = world(); const r = await Promise.all([x.re.mend('screen'), x.re.mend('screen')]); assert.deepStrictEqual([r.filter((a) => a.ok).length, tcc(x).length], [1, 1]); over(x); });
test('repair: nothing but the two permissions, and no word from outside gets into the command', async () => {
  const x = world(); for (const id of ['', 'All', 'ScreenCapture', 'microphone', 'camera', 'constructor', '__proto__', 'screen com.other.app', 'screen; id', null, undefined, ['screen', 'x'], {}]) assert.deepStrictEqual(await x.re.mend(id), { ok: false, error: SAYS.none }, String(id)); assert.deepStrictEqual([x.ran, x.opened], [[], []]); assert.deepStrictEqual(Object.values(SERVICES).sort(), ['Accessibility', 'ScreenCapture']); over(x);
});
test('repair: when the running app is not SwoopDive by its own name, nothing is removed', async () => {
  const x = world(); for (const id of ['com.github.Electron', 'com.akronbot.app', '', `${OWN}.x`]) { x.id = id; assert.deepStrictEqual(await x.re.mend('screen'), { ok: false, error: SAYS.other }); } assert.deepStrictEqual([tcc(x), x.opened], [[], []]); over(x); const y = world({ exec: '/usr/local/bin/node' }); assert.strictEqual((await y.re.mend('screen')).error, SAYS.other); assert.strictEqual(y.ran.length, 0); over(y);
});
test('repair: not from the source code, not in the Store edition, not on Windows or Linux, not while a job runs', async () => {
  let x = world({ packed: false }); assert.deepStrictEqual(await x.re.mend('screen'), { ok: false, error: SAYS.source }); assert.deepStrictEqual(x.ran, []); over(x);
  for (const o of [{ shop: true }, { mac: false }]) { x = world(o); assert.deepStrictEqual(x.re.mark(line('screen', true)), line('screen', true)); assert.deepStrictEqual(await x.re.mend('screen'), { ok: false, error: SAYS.none }); assert.deepStrictEqual([x.ran, x.opened, fs.readdirSync(x.dir)], [[], [], []]); over(x); }
  x = world(); x.busy = true; assert.deepStrictEqual(await x.re.mend('screen'), { ok: false, error: SAYS.busy }); assert.deepStrictEqual(x.ran, []); x.busy = false; assert.ok((await x.re.mend('screen')).ok); over(x);
});
test('repair: it stands out only when it looks like that fault: on with the version before and off now, or on without a picture', () => {
  const x = world(); assert.strictEqual(x.re.mark(line('screen', false)).mend, 'small', 'never turned on'); assert.strictEqual(x.re.mark(line('screen', true)).mend, 'small'); assert.strictEqual(x.re.mark(line('screen', false)).mend, 'small', 'turned off by the user in this version'); assert.strictEqual(x.re.mark(line('microphone', true)).mend, undefined);
  const y = x.make({ version: '0.14.0' }); assert.deepStrictEqual(y.mark(line('screen', false)), { id: 'screen', name: 'screen', on: false, mend: 'big', before: '0.13.0' }); assert.strictEqual(y.mark(line('control', false)).mend, 'small'); y.mark(line('screen', true)); assert.strictEqual(y.mark(line('screen', false)).mend, 'small'); y.refused('screen'); assert.strictEqual(y.mark(line('screen', true)).mend, 'big'); y.refused('camera'); assert.strictEqual(y.mark(line('control', true)).mend, 'small'); over(x);
});
test('repair: when macOS refuses, it says so with the way by hand', async () => { const x = world(); x.answer = { ok: false, out: '', err: 'tccutil: Failed to reset\n' }; const r = await x.re.mend('control'); assert.strictEqual(r.ok, false); assert.match(r.error, /did not remove the entry: tccutil: Failed to reset\. .*minus button/); assert.deepStrictEqual([x.opened, x.notes[0].ok], [['control'], false]); over(x); });
test('repair: in the whole app tccutil stands in one place, and only the window can press it, after a second button', () => {
  const lib = path.join(__dirname, '../app/lib'); const all = ['main.js', ...fs.readdirSync(lib).filter((f) => f.endsWith('.js')).map((f) => `lib/${f}`)]; assert.deepStrictEqual(all.filter((f) => /\/tccutil'/.test(read(`app/${f}`))), ['lib/repair.js']); assert.strictEqual((read('app/lib/repair.js').match(/'\/usr\/bin\/tccutil'/g) || []).length, 1); assert.match(read('app/lib/repair.js'), /run\('\/usr\/bin\/tccutil', \['reset', SERVICES\[id\], OWN\], 15000\)/);
  assert.deepStrictEqual(all.filter((f) => /\.mend\(/.test(read(`app/${f}`))), ['lib/upkeep.js']); const ui = read('app/ui/updates.js'); assert.strictEqual((ui.match(/api\.call\('repair'/g) || []).length, 1); assert.match(ui, /button\('Remove the old entry', \(e\) => go\(a, e\.target\)/);
});
test('repair: after an update from a version that had the permission, the button that helps is the only one on that line, and it says first what it does', () => {
  const x = world(); fs.writeFileSync(path.join(x.dir, 'permissions.json'), '{"screen":"0.12.4"}'); const a = x.make().mark(line('screen', false)); over(x); assert.deepStrictEqual([a.before, a.mend], ['0.12.4', 'big']);
  const ui = read('app/ui/updates.js'); const at = ui.indexOf('if (!a.on && a.before)'); assert.ok(at > 0); const row = ui.slice(at, ui.indexOf('\n', at)); assert.ok(row.indexOf('removes SwoopDive’s own old entry') > 0 && row.indexOf('removes SwoopDive’s own old entry') < row.indexOf("button('Remove the old entry', (e) => go(a, e.target), 'main')"));
  assert.match(read('app/ui/app.js'), /a\.before && a\.mend === 'big' \? '' : button\('Turn on'/);
});
