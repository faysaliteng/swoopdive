'use strict';
/** A person goes through the whole window: every page, every form, real clicks and keys, then the app is started again and everything is still there. No screen, no internet, no real key or card (`walk-page.js`). */
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const os = require('os'); const path = require('path'); const { spawn } = require('child_process'); const root = path.join(__dirname, '..');
let electron = ''; try { electron = require(path.join(root, 'app', 'node_modules', 'electron')); } catch (_) {} const there = !!electron && fs.existsSync(electron) && process.platform === 'darwin'; const html = fs.readFileSync(path.join(root, 'app', 'ui', 'index.html'), 'utf8');

const walk = async (dir, more = {}) => {
  const env = { ...process.env, SWOOPDIVE_APP_TEST: path.join(__dirname, 'walk-page.js'), SWOOPDIVE_APP_DATA: dir, AUTOBOT_HOME: path.join(dir, 'autobot'), SWOOPDIVE_CLAUDE_CONFIG: path.join(dir, 'claude', 'claude_desktop_config.json'), ...more }; for (const k of ['ELECTRON_RUN_AS_NODE', 'NODE_OPTIONS', 'WALK_ONLY', 'SHOTS']) delete env[k];
  const p = spawn(electron, [path.join(root, 'app'), '--use-mock-keychain'], { env, stdio: ['ignore', 'pipe', 'pipe'] }); let out = ''; let err = ''; p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { err += d; }); const timer = setTimeout(() => p.kill(), 110000); const code = await new Promise((r) => p.on('close', r)); clearTimeout(timer);
  const line = out.split('\n').find((l) => l.startsWith('WALKED ')); assert.ok(line, `code ${code}: ${out.slice(-900)}${err.slice(-600)}`); return JSON.parse(line.slice(7));
};

test('the window: every page does what it says, and all of it is there after a restart; half a settings file is said', { skip: !there && 'needs Electron on a Mac', timeout: 230000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'swoopdive-walk-')); try { const a = await walk(dir); assert.deepStrictEqual(a.bad, []); assert.ok(a.controls.length > 140, `${a.controls.length} controls were pressed`); assert.deepStrictEqual((await walk(dir, { WALK: 'again' })).bad, []); fs.writeFileSync(path.join(dir, 'settings.json'), '{ "speed": "fast", "payLi'); assert.deepStrictEqual((await walk(dir, { WALK: 'broken' })).bad, []); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('the window: at most nine entries in the menu, no id twice, and the names of earlier versions still lead somewhere', () => {
  const menu = [...html.slice(html.indexOf('id="page-list"'), html.indexOf('</nav>')).matchAll(/<button\b[^>]*data-page="([\w-]+)"/g)].map((m) => m[1]); assert.ok(menu.length > 4 && menu.length <= 9, menu.join()); const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]); assert.deepStrictEqual(ids.filter((i, k) => ids.indexOf(i) !== k), []);
  const js = fs.readFileSync(path.join(root, 'app', 'ui', 'app.js'), 'utf8'); const also = new Function(`return ${/const ALSO = (\{[^}]*\})/.exec(js)[1]}`)(); for (const old of ['job', 'ai', 'claude', 'access', 'history', 'rawlog', 'memory', 'skills', 'schedule', 'wallet', 'standby', 'emergency', 'settings', 'updates', 'passwords']) assert.ok(ids.includes(also[old] || old), `${old} leads nowhere`); for (const m of html.matchAll(/data-(?:go|page)="([^"]+)"/g)) assert.ok(ids.includes(also[m[1]] || m[1]), `a link to ${m[1]}, which is not there`);
});
