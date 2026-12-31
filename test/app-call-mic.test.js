'use strict';
require('./helpers/seal');
const { test } = require('node:test'); const assert = require('node:assert'); const { execFileSync } = require('node:child_process'); const { createCallMic, install, script } = require('../app/lib/call-mic');
const make = (o = {}) => { const did = []; let there = !!o.there; const mic = createCallMic({ root: "/Apps/It's SwoopDive.app", platform: 'darwin', fs: { existsSync: () => o.can !== false }, sleep: async () => {}, line: () => ({ state: async () => ({ there }) }), run: async (f, a) => { did.push([f, ...a]); if (o.fails) return { ok: false, err: o.fails }; there = !o.shy; return { ok: true, err: '' }; }, ...o.more }); return { mic, did }; };

test('microphone for calls: installed once, by macOS and its own question for the password', async () => {
  const { mic, did } = make(); assert.deepStrictEqual(await mic.state(), { ok: true, can: true, there: false, old: false, busy: false }); const [a, b] = await Promise.all([mic.install(), mic.install()]); assert.ok(a.ok && b.ok && a.there); assert.strictEqual(did.length, 1, 'asked once, however often the button is pressed');
  assert.strictEqual(did[0][0], '/usr/bin/osascript'); assert.match(did[0][2], /with administrator privileges$/); assert.ok((await mic.install()).ok); assert.strictEqual(did.length, 1, 'what is there is not installed again');
});
test('microphone for calls: a no, a damaged one, one that does not show, and a computer without it', async () => {
  assert.strictEqual((await make({ fails: 'execution error: User canceled. (-128)' }).mic.install()).error, 'Nothing was installed.'); assert.match((await make({ fails: 'execution error: not ours (3)' }).mic.install()).error, /damaged/); assert.match((await make({ shy: true }).mic.install()).error, /Restart the Mac once/);
  assert.match((await make({ can: false }).mic.install()).error, /no microphone/); assert.deepStrictEqual(await make({ more: { platform: 'linux' } }).mic.state(), { ok: true, can: false });
});
test('microphone for calls: what runs as administrator is whole, checks the copy that it uses, and takes any folder name', { skip: process.platform === 'win32' && 'it is a line for the shell of a Mac' }, () => {
  const cmd = install("/Apps/It's \"mine\" $(x)/SwoopDive Voice.driver"); execFileSync('/bin/bash', ['-n', '-c', cmd]); assert.ok(cmd.indexOf('cp -R') < cmd.indexOf('codesign') && cmd.indexOf('codesign') < cmd.indexOf('mv "$t/new.driver"'), 'copied, looked at, then used'); assert.match(cmd, /codesign --verify --strict -R='anchor apple generic and certificate leaf\[subject\.OU\] = "ZRCQ5Y6HF7" and identifier "com\.swoopdive\.voice"' "\$t\/new\.driver"/);
  const inner = /^do shell script "((?:[^"\\]|\\.)*)" with prompt "((?:[^"\\]|\\.)*)" with administrator privileges$/s.exec(script(cmd, 'A "b"')); assert.ok(inner); assert.strictEqual(inner[1].replace(/\\(.)/gs, '$1'), cmd);
});

test('microphone for calls on Windows: nothing is installed, it says whether the sound cable is there, and gives the user their own loudspeaker back', async () => {
  const { createCallLine } = require('../app/lib/call-line'); let deaf = true; const did = []; const native = () => ({ line: async (a) => { did.push(a.do); if (a.do === 'own') deaf = false; return { ok: true, there: true, on: false, mic: 'Microphone', deaf }; } });
  const mic = createCallMic({ root: '/x', platform: 'win32', line: () => createCallLine({ native }), run: async () => { throw new Error('nothing runs as administrator'); } });
  assert.deepStrictEqual(await mic.state(), { ok: true, can: false, cable: true, there: true, deaf: true }); assert.strictEqual((await mic.install()).ok, false); assert.deepStrictEqual(await mic.own(), { ok: true, can: false, cable: true, there: true, deaf: false }); assert.deepStrictEqual(did, ['state', 'state', 'own']);
  const none = createCallMic({ root: '/x', platform: 'win32', line: () => null }); assert.deepStrictEqual(await none.state(), { ok: true, can: false, cable: true, there: false, deaf: false });
});
