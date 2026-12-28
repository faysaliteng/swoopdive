'use strict';
require('./helpers/by-hand');
/**
 * The live eyes on a real screen of a Mac, a Windows PC or Linux: a page with things that move, the whole engine, and a made-up AI that answers 2.5 s after the picture with the place the thing had in it.
 * It takes over the mouse, so it belongs on a machine of its own (CI): node test/live-eyes.js [old]. With "old" the eyes do not follow anything: that is how it was before, and must miss.
 */
const http = require('http'); const path = require('path'); const fs = require('fs'); const os = require('os'); const { spawn, execFileSync } = require('child_process');
if (!process.env.CI) { console.error('This check needs a machine of its own (CI): it uses the mouse.'); process.exit(2); }
const OLD = process.argv[2] === 'old'; const LATE = 2500; const T = { moving: [], eyes: [], most: 0 }; let live = null;
const things = require('../src/live-things'); const make = things.createLiveThings; const timed = (n, f) => async (q) => { const t = process.hrtime.bigint(); const r = await f(q); T[n].push(Number(process.hrtime.bigint() - t) / 1e6); if (n === 'moving') T.most = Math.max(T.most, (r || []).length); return r; };
things.createLiveThings = OLD ? () => ({ start() {}, where: () => null, looks: 0, following: 0 }) : (o) => { live = make({ ...o, moving: timed('moving', o.moving), eyes: timed('eyes', o.eyes) }); return live; };
const { createAgent } = require('..');
const PAGE = `<!doctype html><meta charset=utf-8><title>Live eyes</title><style>html,body{margin:0;height:100%;overflow:hidden;background:#fff}canvas{display:block}</style><canvas id=c></canvas><script>
const c=document.getElementById('c'),g=c.getContext('2d'),R=devicePixelRatio;const size=()=>{c.width=innerWidth*R;c.height=innerHeight*R;c.style.width=innerWidth+'px';c.style.height=innerHeight+'px'};size();onresize=size;
const T0=${Date.now()};const fold=(v,L)=>{const m=((v%(2*L))+2*L)%(2*L);return m<L?m:2*L-m};const things={red:{c:'#dc2828',s:52,vx:120,vy:0,x:40,y:90},blue:{c:'#285adc',s:56,vx:-95,vy:62,x:500,y:200},green:{c:'#28aa46',s:60,vx:0,vy:0,x:620,y:430}};
const at=(k,t)=>{const o=things[k],s=(t-T0)/1000;return{x:fold(o.x+o.vx*s,innerWidth-o.s)+o.s/2,y:(o.vy?fold(o.y+o.vy*s,innerHeight-o.s):o.y)+o.s/2,s:o.s}};
const tell=(x)=>fetch('/~',{method:'POST',keepalive:true,body:JSON.stringify(x)});
const draw=()=>{const t=Date.now();g.setTransform(R,0,0,R,0,0);g.fillStyle='#fff';g.fillRect(0,0,innerWidth,innerHeight);for(const k in things){const p=at(k,t);g.fillStyle=things[k].c;g.fillRect(p.x-p.s/2,p.y-p.s/2,p.s,p.s)}if(held&&t-held.t>400){held.n++;let on=0;for(let d=0;d<=150&&!on;d+=10){const p=at('red',t-d);on=Math.max(Math.abs(ptr.x-p.x),Math.abs(ptr.y-p.y))<=p.s/2}held.on+=on?1:0}requestAnimationFrame(draw)};let held=null,ptr={x:0,y:0};draw();
onpointermove=(e)=>{ptr={x:e.clientX,y:e.clientY}};onpointerup=()=>{if(held)tell({k:'held',ms:Date.now()-held.t,n:held.n,on:held.on});held=null};
onpointerdown=(e)=>{ptr={x:e.clientX,y:e.clientY};held={t:Date.now(),n:0,on:0};const t=performance.timeOrigin+e.timeStamp;const near={};for(const k in things){let best=1e9;for(let d=0;d<=150;d+=10){const p=at(k,t-d);best=Math.min(best,Math.max(Math.abs(e.clientX-p.x),Math.abs(e.clientY-p.y))-p.s/2)}near[k]=Math.round(best)}tell({k:'down',x:Math.round(e.clientX),y:Math.round(e.clientY),near})};
setTimeout(()=>tell({k:'ready',w:innerWidth,h:innerHeight,R,T0,things,left:screenX+(outerWidth-innerWidth)/2,top:screenY+outerHeight-innerHeight-(outerWidth-innerWidth)/2}),1500);
</script>`;
const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); }); const must = (ok, why) => { if (!ok) throw new Error(why); };
const fold = (v, L) => { const m = ((v % (2 * L)) + 2 * L) % (2 * L); return m < L ? m : 2 * L - m; };

(async () => {
  let ready = null; const got = []; const srv = http.createServer((q, a) => { if (q.method !== 'POST') { a.setHeader('content-type', 'text/html; charset=utf-8'); return a.end(PAGE); } let b = ''; q.on('data', (d) => { b += d; }); q.on('end', () => { const x = JSON.parse(b); if (x.k === 'ready') ready = x; else got.push(x); a.end('ok'); }); return undefined; });
  await new Promise((r) => { srv.listen(0, '127.0.0.1', r); }); const url = `http://127.0.0.1:${srv.address().port}/`; const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'live-eyes-')); const win = process.platform === 'win32';
  const sys = (f, ...a) => { try { execFileSync(f, a, { stdio: 'ignore', timeout: 60000 }); } catch (_) { /* not there */ } };
  if (win && process.env.GITHUB_ACTIONS === 'true') { sys('reg', 'add', 'HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows\\OOBE', '/v', 'DisablePrivacyExperience', '/t', 'REG_DWORD', '/d', '1', '/f'); for (const n of ['WWAHost', 'CloudExperienceHostBroker', 'UserOOBEBroker']) sys('taskkill', '/F', '/IM', `${n}.exe`); }
  const bin = win ? ['ProgramFiles(x86)', 'ProgramFiles'].map((k) => path.join(process.env[k] || '', 'Microsoft', 'Edge', 'Application', 'msedge.exe')).find((f) => fs.existsSync(f)) : process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome';
  const p = spawn(bin, [`--app=${url}`, `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--window-position=60,60', '--window-size=900,640'], { stdio: 'ignore' }); for (let i = 0; i < 200 && !ready; i++) await sleep(200); must(ready, 'the page did not open'); await sleep(1500);
  const P = ready; const where = (k, t) => { const o = P.things[k]; const s = (t - P.T0) / 1000; return { x: fold(o.x + o.vx * s, P.w - o.s) + o.s / 2, y: (o.vy ? fold(o.y + o.vy * s, P.h - o.s) : o.y) + o.s / 2 }; }; const Z = process.platform === 'darwin' ? 1 : P.R;
  console.log(`the page ${P.w}×${P.h} at ${P.left},${P.top}, ${P.R}`);

  let on = null; let last = null; const answers = new Map(); let n = 0;
  const session = { backend: 'made-up', closer: false, looked: true, patient: true, pictureFirst: true, isOpen: () => true, respond() {}, sendText() {}, close() {}, sendFrame: (_j, m) => { last = m; }, sendToolResult: (x) => { const f = answers.get(x.id); if (f) f(x.result); }, sendToolResults: (l) => l.forEach((x) => { const f = answers.get(x.id); if (f) f(x.result); }) };
  const agent = createAgent({ realtime: { backend: 'made-up', model: 'made-up', coords: 'px', available: () => true, open: async (o) => { on = o.onEvent; return session; } }, approvals: 'task', asksFirst: () => false, confirm: async () => true, requestGrant: async () => true, emit: (e) => { if (/refused|error|ended|followed/.test(e.kind || '')) console.log('  told:', JSON.stringify(e).slice(0, 300)); } });
  const run = agent.run({ task: 'Click the moving things in the window.', maxMs: 240000 }).catch((e) => ({ status: 'failed', message: e.message })); let over = null; run.then((r) => { over = r; });
  for (let i = 0; i < 300 && !last && !over; i++) await sleep(100); must(last && !over, `no picture came: ${JSON.stringify(over)}`); await sleep(3000);
  const call = (name, args) => new Promise((ok) => { const id = `c${++n}`; answers.set(id, ok); setTimeout(() => ok({ ok: false, reason: 'no answer in 15 s' }), 15000); on({ kind: 'toolCall', id, name, args }); });
  const lines = []; let hits = 0; let moved = 0; const order = ['red', 'blue', 'green', 'red', 'blue', 'red', 'blue', 'green', 'red', 'blue', 'red', 'blue'];
  for (const k of order) {
    if (over) break; const f = last; const t = f.capturedAt || Date.now(); const s = where(k, t - 60); await sleep(LATE); got.length = 0;
    const X = (P.left + s.x) * Z; const Y = (P.top + s.y) * Z; const a = await call('click', { frame_id: f.frameId, target: `the ${k} square`, x: Math.round((X - f.originX) * f.scale), y: Math.round((Y - f.originY) * f.scale) }); await sleep(400);
    const d = got.find((e) => e.k === 'down'); const ok = !!d && d.near[k] <= 0; if (ok) hits++; const now1 = where(k, Date.now() - 460); const way = Math.round(Math.hypot(now1.x - s.x, now1.y - s.y)); if (way > P.things[k].s / 2) moved++;
    lines.push(`${ok ? 'hit ' : 'MISS'} ${k.padEnd(5)} answered ${LATE} ms late, it had gone ${way} points; ${d ? `clicked ${d.x},${d.y}, ${d.near[k] <= 0 ? 'on it' : `${d.near[k]} beside it`}` : `no click: ${(a && a.reason) || JSON.stringify(a)}`}`); console.log(lines[lines.length - 1]);
  }
  let kept = OLD; if (!OLD && !over) { // the hand stays on it with the button held, from the same old picture
    const f = last; const s = where('red', (f.capturedAt || Date.now()) - 60); await sleep(LATE); got.length = 0; const a = await call('react', { frame_id: f.frameId, when: 'follow', x: Math.round(((P.left + s.x) * Z - f.originX) * f.scale), y: Math.round(((P.top + s.y) * Z - f.originY) * f.scale), press: true, ms: 20000 });
    await sleep(6000); await call('react', { when: 'follow', off: true }); await sleep(500); const h = got.filter((e) => e.k === 'held').pop(); kept = !!h && h.ms > 4000 && h.on / Math.max(1, h.n) >= 0.9; console.log(`${kept ? 'ok  ' : 'FAIL'} held on the moving red square: ${h ? `${(h.ms / 1000).toFixed(1)} s, on it in ${Math.round(100 * h.on / Math.max(1, h.n))} % of ${h.n} pictures` : `nothing was held (the page heard ${got.map((q) => q.k).join(' ') || 'nothing'}): ${JSON.stringify(a).slice(0, 200)}`}`);
  }
  try { agent.stop(); } catch (_) { /* over already */ } await Promise.race([run, sleep(4000)]); p.kill(); srv.close();
  const mid = (l) => { const a = l.slice().sort((x, y) => x - y); return a.length ? `${a.length} times, ${a[a.length >> 1].toFixed(1)} ms each` : 'never'; };
  if (live) console.log(`what moves was asked ${mid(T.moving)}, at most ${T.most} at once; the eyes looked ${mid(T.eyes)}`);
  console.log(`${hits} of ${order.length} hit, ${moved} of them had moved away${OLD ? ' (the old way, without live eyes)' : ''}`); process.exit(OLD ? 0 : hits >= order.length - 1 && kept ? 0 : 1);
})().catch((e) => { console.error('FAIL', e.message); try { if (process.platform === 'darwin') execFileSync('screencapture', ['-x', 'failed-live-eyes.png']); } catch (_) { /* no picture */ } process.exit(1); });
