'use strict';
require('./helpers/by-hand');
/**
 * A picture and a film for the user on a real Mac, put into a page of Safari with cmd+v. It uses the mouse, the keyboard and the clipboard, so it is no unit test and
 * belongs on a machine of its own: node test/mac-shoot-live.js [folder]. The helper needs the permissions for the screen and for control.
 */
const path = require('path'); const fs = require('fs'); const { execFileSync, execFile } = require('child_process');
if (process.platform !== 'darwin' || !process.env.CI) { console.error('This check needs a Mac of its own (CI): it empties the clipboard.'); process.exit(2); }
const { createMacNative } = require('../src/native-mac'); const out = path.resolve(process.argv[2] || 'mac-pictures'); fs.mkdirSync(out, { recursive: true });
const must = (ok, why) => { if (!ok) throw new Error(why); }; const native = createMacNative();
(async () => {
  try { console.log(`ok   it scrolls by itself, writes what is said, and knows own commands: ${await require('./helpers/by-itself')({ must, front: async () => { execFileSync('open', ['-a', 'Safari']); await new Promise((r) => { setTimeout(r, 800); }); }, browse: async (url) => { execFileSync('open', ['-a', 'Safari', url]); return async () => { try { execFileSync('osascript', ['-e', 'tell application "Safari" to close front window'], { stdio: 'ignore', timeout: 8000 }); } catch (_) { /* tidying up is not what is tested; the machine is thrown away afterwards */ } }; } })}`); }
  catch (e) { console.log(`FAIL ${e.message}`); try { execFileSync('screencapture', ['-x', path.join(out, 'failed-itself.png')]); } catch (_) {} process.exitCode = 1; }
  try { console.log(`ok   a picture and a film for the user: ${await require('./helpers/shoots')({ native, must, out, front: async () => { execFileSync('open', ['-a', 'Safari']); await new Promise((r) => { setTimeout(r, 800); }); }, browse: async (url) => { execFileSync('open', ['-a', 'Safari', url]); return async () => { execFile('osascript', ['-e', 'quit app "Safari"'], () => {}); }; } })}`); native.restart(); process.exit(process.exitCode || 0); }
  catch (e) { console.log(`FAIL ${e.message}`); try { execFileSync('screencapture', ['-x', path.join(out, 'failed.png')]); } catch (_) {} native.restart(); process.exit(1); }
})();
