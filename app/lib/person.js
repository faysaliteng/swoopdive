'use strict';
/**
 * The name of the person at this computer, as its account has it: for a call that SwoopDive makes for them, when they keep no address in the wallet. It is read when the first call needs it, stays in memory
 * only, and nobody is asked for it. An account named "admin" or "user" says nothing about a person: then there is no name.
 */
const { execFile } = require('child_process'); const os = require('os');
const NOBODY = /^(?:user\d*|users?|owner|admin\w*|administrator|guest|gast|default\w*|test\w*|root|system|local|home|office|pc|laptop|desktop|computer|mac|macbook|windows|ubuntu|debian|kali|fedora|runner\w*|vagrant|docker|benutzer|besitzer|utilisateur|usuario|usuário|utente|пользователь)$/iu;
/** A name that can be said, or ''. "nora weber" is said as Nora Weber. */
function nameOf(text) { const t = String(text || '').normalize('NFC').replace(/\s+/g, ' ').trim(); if (!/^\p{L}[\p{L}\p{M}'’ .-]{1,48}$/u.test(t) || NOBODY.test(t) || NOBODY.test(t.split(' ')[0])) return ''; return t === t.toLowerCase() ? t.replace(/(?<![\p{L}\p{M}'’])\p{Ll}/gu, (c) => c.toUpperCase()) : t; }
const ask = (exec, cmd, args) => new Promise((r) => { try { exec(cmd, args, { timeout: 3000, windowsHide: true, encoding: 'utf8' }, (e, out) => r(e ? '' : String(out || ''))); } catch (_) { r(''); } });
/** What each system knows: macOS and Linux keep the full name of the account, Windows the one it shows at the sign-in. */
async function read({ platform = process.platform, exec = execFile, login = () => os.userInfo().username, uid = () => String(process.getuid()) } = {}) {
  if (platform === 'darwin') return nameOf(await ask(exec, '/usr/bin/id', ['-F']));
  if (platform === 'win32') { const key = 'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Authentication\\LogonUI'; const out = await ask(exec, `${process.env.SystemRoot || 'C:\\Windows'}\\System32\\reg.exe`, ['query', key]); const of = (k) => ((new RegExp(`^\\s*${k}\\s+REG_SZ\\s+(.+?)\\s*$`, 'im').exec(out)) || [])[1] || ''; return of('LastLoggedOnSAMUser').split('\\').pop().toLowerCase() === String(login()).toLowerCase() ? nameOf(of('LastLoggedOnDisplayName')) : ''; }
  return nameOf(((await ask(exec, 'getent', ['passwd', uid()])).split(':')[4] || '').split(',')[0]);
}
let known = null; const person = () => known || (known = read().catch(() => ''));
module.exports = { person, read, nameOf };
