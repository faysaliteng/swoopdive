#!/usr/bin/env node
'use strict';
/**
 * The hands of a person on the test desktop. What xdotool presses goes through XTEST, and SwoopDive leaves that out on purpose, since it presses keys that way itself. So this desktop's X server is one with
 * a VNC door (Xvnc): what comes in there is from a keyboard and a mouse of their own, like those of a computer. Speaks RFB 3.8 through a socket in the test's own folder.
 *   node tiny/test/lin/person.js <socket> move:100,200 click:100,200 key:Escape key:ctrl+a type:Hello wait:300 down:10,10 up:50,50
 */
const net = require('net'); const [,, where, ...todo] = process.argv; const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });
const KEYS = { Escape: 0xff1b, Return: 0xff0d, Tab: 0xff09, BackSpace: 0xff08, Delete: 0xffff, space: 0x20, shift: 0xffe1, ctrl: 0xffe3, alt: 0xffe9, super: 0xffeb, Home: 0xff50, End: 0xff57, Up: 0xff52, Down: 0xff54, Left: 0xff51, Right: 0xff53, VolumeUp: 0x1008ff13, VolumeDown: 0x1008ff11, F9: 0xffc6 }; const sym = (k) => { if (KEYS[k]) return KEYS[k]; if ([...k].length === 1) return k.codePointAt(0) < 256 ? k.codePointAt(0) : 0x1000000 + k.codePointAt(0); throw new Error(`no key ${k}`); };
const log = (t) => { if (process.env.SHOTS) require('fs').appendFileSync(require('path').join(process.env.SHOTS, 'person.txt'), `${Date.now()} ${t}\n`); };
const c = net.connect(where); let have = Buffer.alloc(0); let wake = () => {}; c.on('data', (d) => { have = Buffer.concat([have, d]); wake(); }); c.on('error', (e) => { console.error(String(e.message)); process.exit(1); });
const take = async (n) => { while (have.length < n) await new Promise((r) => { wake = r; }); const b = have.subarray(0, n); have = have.subarray(n); return b; };
const key = (k, down) => { const b = Buffer.alloc(8); b[0] = 4; b[1] = down ? 1 : 0; b.writeUInt32BE(sym(k), 4); c.write(b); }; let at = [0, 0]; const mouse = (p, buttons) => { at = p; const b = Buffer.alloc(6); b[0] = 5; b[1] = buttons; b.writeUInt16BE(p[0], 2); b.writeUInt16BE(p[1], 4); c.write(b); }; const point = (v) => v.split(',').map((n) => Math.max(0, Math.round(Number(n))));
(async () => {
  await take(12); c.write('RFB 003.008\n'); const n = (await take(1))[0]; if (!(await take(n)).includes(1)) throw new Error('the server wants a password'); c.write(Buffer.from([1])); if ((await take(4)).readUInt32BE(0)) throw new Error('the server said no'); c.write(Buffer.from([1])); const init = await take(24); await take(init.readUInt32BE(20));
  for (const t of todo) {
    const i = t.indexOf(':'); const [what, v] = [t.slice(0, i), t.slice(i + 1)];
    if (what !== 'wait' && what !== 'click') log(t); if (what === 'wait') await sleep(Number(v)); else if (what === 'key') { const all = v === '+' ? ['+'] : v.split('+'); for (const k of all) { key(k, true); await sleep(15); } for (const k of all.reverse()) { key(k, false); await sleep(15); } } else if (what === 'type') for (const ch of v) { key(ch, true); await sleep(12); key(ch, false); await sleep(12); }
    else if (what === 'move') { const to = point(v); const from = at; for (let s = 1; s <= 8; s++) { mouse([Math.round(from[0] + (to[0] - from[0]) * s / 8), Math.round(from[1] + (to[1] - from[1]) * s / 8)], 0); await sleep(12); } } else if (what === 'click') { mouse(point(v), 0); await sleep(140); /* nobody presses sooner after arriving */ mouse(at, 1); await sleep(60); log(t); mouse(at, 0); await sleep(30); }
    else if (what === 'down') { mouse(point(v), 0); await sleep(40); mouse(at, 1); await sleep(40); } else if (what === 'drag') { const to = point(v); const from = at; for (let s = 1; s <= 12; s++) { mouse([Math.round(from[0] + (to[0] - from[0]) * s / 12), Math.round(from[1] + (to[1] - from[1]) * s / 12)], 1); await sleep(25); } } else if (what === 'up') { mouse(v ? point(v) : at, 0); await sleep(30); } else throw new Error(`what is ${t}?`);
  }
  await sleep(120); c.end(); process.exit(0);
})().catch((e) => { console.error(String(e.message || e)); process.exit(1); });
