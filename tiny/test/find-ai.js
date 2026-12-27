'use strict';
/** Does the engine find every AI program that the computer itself finds (EXPECT)? With the PATH an app has that was not started from a terminal. The programs are only asked for their version. */
const path = require('path'); const { execFileSync } = require('child_process'); const { findClaude } = require('../../src/claude-driver'); const { findAgent } = require('../../src/cli-lines'); const win = process.platform === 'win32';
const env = { ...process.env }; for (const k of Object.keys(env)) if (k.toLowerCase() === 'path') delete env[k]; env.PATH = win ? `${process.env.SystemRoot}\\System32;${process.env.SystemRoot}` : '/usr/bin:/bin:/usr/sbin:/sbin';
const { freshPath } = require('../../src/user-path');
(async () => { const t = Date.now(); console.log(`the PATH of a new terminal ${await freshPath({ env: win ? env : Object.assign(env, { SHELL: process.env.SHELL || '' }) }) ? 'has more folders' : 'has nothing new'} (${Date.now() - t} ms)`);
let bad = 0; for (const kind of (process.env.EXPECT || '').split(/\s+/).filter(Boolean)) {
  const f = kind === 'claude' ? findClaude({ env }) : findAgent(kind, { env }); let says = '';
  if (f) try { const cmd = /\.(cmd|bat)$/i.test(f); says = execFileSync(cmd ? `"${f}"` : f, ['--version'], { shell: cmd, encoding: 'utf8', timeout: 60000, windowsHide: true, env: { ...process.env, PATH: `${path.dirname(f)}${path.delimiter}${process.env.PATH || process.env.Path}` } }).trim().split('\n')[0]; } catch (e) { says = `does not start: ${String(e.message).split('\n')[0]}`; }
  if (!f) bad++; console.log(`${f ? 'ok  ' : 'FAIL'} ${kind}: ${f || 'not found'} ${says}`);
}
if (!process.env.EXPECT) { console.log('FAIL nothing was expected'); bad++; } process.exitCode = bad ? 1 : 0; })();
