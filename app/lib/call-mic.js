'use strict';
/**
 * On Windows only a driver can be a microphone, and SwoopDive brings none along: when VB-CABLE is on the PC it is used (AkronWinHelper.cs, `Line`), and here it is told whether it is there.
 * "SwoopDive Voice" on the Mac: is the microphone for calls there, and putting it there. It lies in the app, signed like the app; a sound driver can only be installed by an administrator, so macOS asks
 * for the password itself, in its own window, and SwoopDive never sees it. What runs with those rights stands here and not in a file that another program could change first: the driver is copied to a
 * place that only the administrator can write to, looked at there, and used only when it is SwoopDive's own.
 */
const path = require('path');
const HOME = '/Library/Audio/Plug-Ins/HAL'; const NAME = 'SwoopDive Voice.driver'; const OURS = 'anchor apple generic and certificate leaf[subject.OU] = "ZRCQ5Y6HF7" and identifier "com.swoopdive.voice"';
const quote = (t) => `'${String(t).replace(/'/g, "'\\''")}'`;
/** The commands for the administrator. `from` is only read. */
const install = (from) => [
  'set -e', 'umask 022', `mkdir -p ${quote(HOME)}`, `t=$(mktemp -d ${quote(path.posix.dirname(HOME) + '/swoopdive.XXXXXX')})`, `trap 'rm -rf "$t"' EXIT`, `cp -R ${quote(from)} "$t/new.driver"`, 'chown -R root:wheel "$t"', 'chmod -R go-w "$t"',
  `codesign --verify --strict -R=${quote(OURS)} "$t/new.driver" || { echo "not ours" >&2; exit 3; }`, `rm -rf ${quote(`${HOME}/${NAME}`)}`, `mv "$t/new.driver" ${quote(`${HOME}/${NAME}`)}`, 'killall coreaudiod || true',
].join('\n');
/** As text inside AppleScript. */
const script = (cmd, prompt) => `do shell script "${cmd.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}" with prompt "${prompt.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}" with administrator privileges`;

/**
 * @param {object} o
 * @param {string} o.root       the folder of the app
 * @param {Function} o.line     () → the line of a call (call-line.js)
 */
function createCallMic({ root, line, platform = process.platform, fs = require('fs'), run = null, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  const from = path.join(root, 'build', 'voice-mac', NAME); let going = null;
  const exec = run || ((file, args) => new Promise((yes) => require('child_process').execFile(file, args, { timeout: 15 * 60000 }, (e, out, err) => yes({ ok: !e, err: String(err || (e && e.message) || '') }))));
  const cable = async (own = false) => { const l = line(); const s = l ? await (own && l.own ? l.own() : l.state(0)) : {}; return { ok: s.ok === true, can: false, cable: true, there: s.there === true, deaf: s.deaf === true, ...(s.error ? { error: s.error } : {}) }; };
  const state = async () => { if (platform === 'win32') return { ...(await cable()), ok: true }; if (platform !== 'darwin') return { ok: true, can: false }; const l = line(); const s = l ? await l.state(0) : {}; return { ok: true, can: fs.existsSync(from), there: s.there === true, old: s.old === true, busy: !!going }; };
  const put = async () => {
    const s = await state(); if (!s.can) return { ok: false, error: 'This copy of SwoopDive has no microphone for calls in it.' }; if (s.there) return { ...s, text: 'SwoopDive Voice is installed already.' };
    const r = await exec('/usr/bin/osascript', ['-e', script(install(from), 'SwoopDive installs its own microphone “SwoopDive Voice”, so that people hear it in calls.')]);
    if (!r.ok) return { ok: false, error: /-128|cancel/i.test(r.err) ? 'Nothing was installed.' : /not ours/.test(r.err) ? 'The microphone in this copy of SwoopDive is damaged, so it was not installed. Download SwoopDive again.' : `It could not be installed: ${r.err.replace(/^.*?execution error: /s, '').trim().slice(0, 200)}` };
    for (let i = 0; i < 30; i++) { const now = await state(); if (now.there) return { ...now, text: 'SwoopDive Voice is installed.' }; await sleep(500); } return { ok: false, error: 'It was installed, but the Mac does not show it yet. Restart the Mac once.' };
  };
  return { state, own: () => (platform === 'win32' ? cable(true) : Promise.resolve({ ok: false })), install: () => { going = going || put().finally(() => { going = null; }); return going; } };
}
module.exports = { createCallMic, install, script, NAME };
