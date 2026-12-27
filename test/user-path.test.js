'use strict';
/** The folders of a new terminal, for an app that was not started from one. No shell and no registry of this computer is asked, except in the last test, which only reads. */
const test = require('node:test'); const assert = require('node:assert'); const { userPath, freshPath } = require('../src/user-path');
const says = (answers, seen = []) => (file, args, o, back) => { seen.push([file, args, o]); setImmediate(() => back(null, answers(file, args))); return { stdin: { end() {} } }; };
test('user path: Windows keeps it in two places of its registry, with names in percent signs, and only what is new is added, behind the rest', async () => {
  const seen = []; const run = says((_f, a) => (a[1].startsWith('HKCU') ? '\r\nHKEY_CURRENT_USER\\Environment\r\n    Path    REG_EXPAND_SZ    %USERPROFILE%\\.local\\bin;C:\\npm\\prefix;%Nothing%\\x;"C:\\My tools"\r\n\r\n' : '\r\nHKEY_LOCAL_MACHINE\\…\r\n    Path    REG_SZ    C:\\Windows;C:\\Program Files\\nodejs\\\r\n'), seen);
  const env = { Path: 'C:\\Windows\\;C:\\Old', USERPROFILE: 'C:\\Users\\kim', SystemRoot: 'C:\\Windows' }; assert.strictEqual(await freshPath({ platform: 'win32', env, run }), true); assert.strictEqual(env.Path, 'C:\\Windows\\;C:\\Old;C:\\Users\\kim\\.local\\bin;C:\\npm\\prefix;C:\\My tools;C:\\Program Files\\nodejs\\');
  assert.strictEqual(seen[0][0], 'C:\\Windows\\System32\\reg.exe'); assert.strictEqual(await freshPath({ platform: 'win32', env, run }), false, 'the second time nothing is new'); assert.deepStrictEqual(await userPath({ platform: 'win32', env, run: says(() => '') }), []);
});
test('user path: elsewhere the user’s own shell says it, whatever their profile prints besides', async () => {
  const seen = []; const run = says(() => 'Welcome back!\nswoopdive-path\n/Users/kim/.nvm/versions/node/v22.1.0/bin:/usr/bin:relative:/opt/homebrew/bin\nswoopdive-path\nbye\n', seen); const env = { PATH: '/usr/bin:/bin', SHELL: '/bin/zsh' };
  assert.strictEqual(await freshPath({ platform: 'darwin', env, run }), true); assert.strictEqual(env.PATH, '/usr/bin:/bin:/Users/kim/.nvm/versions/node/v22.1.0/bin:/opt/homebrew/bin'); assert.strictEqual(seen[0][0], '/bin/zsh'); assert.strictEqual(seen[0][1][0], '-ilc');
});
test('user path: a shell that hangs, breaks or says nothing changes nothing', async () => {
  for (const run of [() => ({}), () => { throw new Error('no such shell'); }, says(() => 'swoopdive-path'), says(() => null)]) { const env = { PATH: '/usr/bin' }; assert.strictEqual(await freshPath({ platform: 'linux', env, run, ms: 20 }), false); assert.strictEqual(env.PATH, '/usr/bin'); }
});
test('user path: this computer answers', async () => { const all = await userPath(); assert.ok(all.length > 1 && all.every((d) => require('path').isAbsolute(d)), JSON.stringify(all)); });
test('user path: the programs of nvm are found also when the shell that is asked does not know it, the newest Node first', { skip: process.platform === 'win32' && 'the folders of a Mac and of Linux' }, async () => {
  const fs = require('fs'); const path = require('path'); const home = fs.mkdtempSync(path.join(require('os').tmpdir(), 'home-')); for (const v of ['v9.1.0', 'v22.24.0', 'v22.3.0']) fs.mkdirSync(path.join(home, '.nvm/versions/node', v, 'bin'), { recursive: true });
  const all = await userPath({ platform: 'linux', env: { HOME: home, SHELL: '/bin/bash' }, run: says(() => '\nswoopdive-path\n/usr/bin\nswoopdive-path\n') }); assert.deepStrictEqual(all, ['/usr/bin', ...['v22.24.0', 'v22.3.0', 'v9.1.0'].map((v) => path.posix.join(home, '.nvm/versions/node', v, 'bin'))]);
  assert.deepStrictEqual(await userPath({ platform: 'win32', env: { HOME: home }, run: says(() => '') }), []); fs.rmSync(home, { recursive: true, force: true });
});
