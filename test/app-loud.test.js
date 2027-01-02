'use strict';
/** The emergency mode may turn the sound of the computer up, and gives it back: on a Mac, on Windows and on Linux alike. */
const { test } = require('node:test'); const assert = require('node:assert'); const fs = require('node:fs'); const path = require('node:path'); const { execFileSync } = require('node:child_process');
const { createAbsentHost } = require('../app/lib/absent-host'); const at = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');
const host = (platform, more) => createAbsentHost({ electron: { powerSaveBlocker: {}, shell: {} }, platform, ear: null, mouth: () => null, voice: () => null, service: () => null, ...more }).options.loud;

/** A computer of each kind with one loudspeaker: what the program does to it is seen in `s`. */
function computer(platform, all, muted) {
  const s = { all: [...all], muted, puts: 0 };
  const exec = async (file, a) => {
    if (platform === 'darwin') { assert.strictEqual(file, '/usr/bin/osascript'); const t = a.join('\n'); if (/get volume settings/.test(t)) return `${s.all[0]} ${s.muted}`; s.puts++; s.all = [Number(/output volume (\d+)/.exec(t)[1])]; s.muted = /with output muted/.test(t); return ''; }
    assert.strictEqual(file, 'pactl'); if (a[0] === 'get-default-sink') return 'speakers'; assert.strictEqual(a[1], 'speakers');
    if (a[0] === 'get-sink-volume') return `Volume: ${s.all.map((v, i) => `ch${i}: ${v * 655} /  ${v}% / -3.00 dB`).join(',   ')}\n        balance 0.00`; if (a[0] === 'get-sink-mute') return `Mute: ${s.muted ? 'yes' : 'no'}`;
    if (a[0] === 'set-sink-volume') { s.puts++; s.all = a.slice(2).map((v) => parseInt(v, 10)); return ''; } if (a[0] === 'set-sink-mute') { s.muted = a[2] === '1'; return ''; } throw new Error(a.join(' '));
  };
  const native = async (x) => { assert.strictEqual(platform, 'win32'); assert.strictEqual(x.do, 'loud'); if (x.to !== undefined) { assert.strictEqual(x.out, 'speakers'); s.puts++; s.all = [x.to]; s.muted = x.mute === 1; } return { ok: true, out: 'speakers', loud: s.all[0], muted: s.muted }; };
  return { s, loud: host(platform, { exec, native }) };
}
for (const platform of ['darwin', 'win32', 'linux']) {
  test(`loud: ${platform}: a quiet, muted loudspeaker is turned up for the call and is afterwards as it was`, async () => {
    const c = computer(platform, [30], true); await c.loud(true); assert.deepStrictEqual([c.s.all, c.s.muted], [[80], false]); await c.loud(true); assert.strictEqual(c.s.puts, 1, 'once'); await c.loud(false); assert.deepStrictEqual([c.s.all, c.s.muted], [[30], true]); await c.loud(false); assert.strictEqual(c.s.puts, 2);
  });
  test(`loud: ${platform}: one that is loud already is left alone`, async () => { const c = computer(platform, [95], false); await c.loud(true); assert.deepStrictEqual([c.s.all, c.s.muted, c.s.puts], [[95], false, 0]); await c.loud(false); assert.deepStrictEqual([c.s.all, c.s.muted], [[95], false]); });
  test(`loud: ${platform}: where nobody says how loud it is, nothing is set and nothing breaks`, async () => { const ran = []; const l = host(platform, { exec: async (f, a) => { ran.push(a[0]); return null; }, native: async (x) => { ran.push(x.to === undefined ? 'get' : 'set'); return { ok: false }; } }); await l(true); await l(false); assert.ok(ran.length && !ran.some((a) => /^set/.test(a)), ran.join()); });
}
test('loud: “I am fine” while it is still being turned up: the sound goes back all the same', async () => { const c = computer('win32', [30], true); const a = c.loud(true); const d = c.loud(false); await a; await d; assert.deepStrictEqual([c.s.all, c.s.muted], [[30], true]); });
test('loud: Linux: two channels that are not alike are not alike afterwards either', async () => { const c = computer('linux', [20, 90], false); await c.loud(true); assert.deepStrictEqual(c.s.all, [80, 90]); await c.loud(false); assert.deepStrictEqual(c.s.all, [20, 90]); });
test('loud: the choice stands in the window on every system, and the helper of Windows knows what it is asked', () => {
  assert.match(at('app', 'ui', 'index.html'), /id="em-up"> Turn the sound of this computer up for the last question and the calls/); assert.doesNotMatch(at('app', 'ui', 'absent.js'), /em-up-row/); assert.match(at('native', 'computer-helper-win', 'AkronWinHelper.cs'), /case "loud": return Room\(/); assert.match(at('app', 'main.js'), /createAbsentHost\(\{[^\n]*native: \(x\) => [^\n]*line\.mics\(x\)/);
});
test('loud: a real Linux with a sound server', { skip: process.platform !== 'linux' || process.env.SWOOPDIVE_REAL_SOUND !== '1' }, async () => {
  const p = (...a) => execFileSync('pactl', a, { env: { ...process.env, LC_ALL: 'C' } }).toString(); const now = () => [/(\d+)%/.exec(p('get-sink-volume', '@DEFAULT_SINK@'))[1], /yes/.test(p('get-sink-mute', '@DEFAULT_SINK@'))];
  p('set-sink-volume', '@DEFAULT_SINK@', '25%'); p('set-sink-mute', '@DEFAULT_SINK@', '1'); const l = host('linux'); await l(true); assert.deepStrictEqual(now(), ['80', false]); await l(false); assert.deepStrictEqual(now(), ['25', true]);
});
