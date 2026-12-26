'use strict';
require('./helpers/by-hand');
/**
 * The eyes and hands of a small program (src/plays.js) on a real Windows desktop: a page in Edge with a red square that goes by, a blue one that can be dragged, and what mouse and keys it really got.
 * node test/windows-eyes.js: ends with 0 when all is right.
 */
const http = require('http'); const path = require('path'); const fs = require('fs'); const { spawn } = require('child_process');
if (process.platform !== 'win32') { console.error('This check needs Windows.'); process.exit(2); }
const { createWinNative } = require('../src/native'); const { createPlay } = require('../src/plays');
const PAGE = `<!doctype html><meta charset=utf-8><title>Eyes</title><style>html,body{margin:0;height:100%;overflow:hidden;background:#fff}canvas{display:block}</style><canvas id=c></canvas><script>
const c=document.getElementById('c'),g=c.getContext('2d'),R=devicePixelRatio;const size=()=>{c.width=innerWidth*R;c.height=innerHeight*R;c.style.width=innerWidth+'px';c.style.height=innerHeight+'px'};size();onresize=size;
const V=180,S=40;let blue={x:200,y:300},drag=null,moves=0,lamp=0;const t0=performance.now();const span=()=>innerWidth+S;const red=(t)=>((t-t0)/1000*V)%span()-S;
const tell=(x)=>fetch('/~',{method:'POST',keepalive:true,body:JSON.stringify({at:Date.now(),...x})});
const draw=(t)=>{g.setTransform(R,0,0,R,0,0);g.fillStyle='#fff';g.fillRect(0,0,innerWidth,innerHeight);g.fillStyle='#e02020';g.fillRect(red(t),120,S,S);g.fillStyle='#2050e0';g.fillRect(blue.x-20,blue.y-20,40,40);g.fillStyle=t<lamp?'#10b010':'#777';g.fillRect(innerWidth-80,20,50,50);requestAnimationFrame(draw)};requestAnimationFrame(draw);
onpointerdown=(e)=>{const x=red(performance.now());const on=e.clientX>=x&&e.clientX<=x+S&&e.clientY>=120&&e.clientY<=120+S;if(on)lamp=performance.now()+300;if(Math.abs(e.clientX-blue.x)<20&&Math.abs(e.clientY-blue.y)<20){drag=1;moves=0}tell({k:'down',x:e.clientX,y:e.clientY,on,off:e.clientX-x-S/2})};
onpointermove=(e)=>{if(drag){blue={x:e.clientX,y:e.clientY};moves++}};onpointerup=(e)=>{tell({k:'up',x:e.clientX,y:e.clientY,moves:drag?moves:0,drag:!!drag});drag=null};
onkeydown=(e)=>{if(!e.repeat)tell({k:'keydown',key:e.key})};onkeyup=(e)=>tell({k:'keyup',key:e.key});oncontextmenu=()=>false;tell({k:'ready',w:innerWidth,h:innerHeight,R});
</script>`;
const got = []; const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const results = []; const say = (t) => console.log(t);
const check = async (name, f) => { const t = Date.now(); got.length = 0; try { const m = await f(); results.push(true); say(`ok   ${name} (${Date.now() - t} ms)${m ? `: ${m}` : ''}`); } catch (e) { results.push(false); say(`FAIL ${name} (${Date.now() - t} ms): ${(e && e.message) || e}`); } };
const must = (ok, why) => { if (!ok) throw new Error(typeof why === 'string' ? why : JSON.stringify(why)); };
(async () => {
  let ready = null; const srv = http.createServer((q, a) => { if (q.method !== 'POST') { a.setHeader('content-type', 'text/html; charset=utf-8'); return a.end(PAGE); } let b = ''; q.on('data', (d) => { b += d; }); q.on('end', () => { const x = JSON.parse(b); if (x.k === 'ready') ready = x; else got.push(x); a.end('ok'); }); return undefined; }); await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const edge = ['ProgramFiles(x86)', 'ProgramFiles'].map((k) => path.join(process.env[k] || '', 'Microsoft', 'Edge', 'Application', 'msedge.exe')).find((f) => fs.existsSync(f)); must(edge, 'no Edge'); const profile = fs.mkdtempSync(path.join(require('os').tmpdir(), 'eyes-'));
  const p = spawn(edge, [`--app=http://127.0.0.1:${srv.address().port}/`, `--user-data-dir=${profile}`, '--no-first-run', '--window-position=60,60', '--window-size=900,600'], { stdio: 'ignore' }); for (let i = 0; i < 150 && !ready; i++) await sleep(200); must(ready, 'the page did not open'); await sleep(2500);
  const native = createWinNative(); const R = ready.R; const st = await native.watchStart({ fps: 4 }); say(`the screen: ${JSON.stringify({ w: st.width, h: st.height })}, the page ${ready.w}×${ready.h} at ${R}`); await sleep(1200);
  const play = (source, ms = 30000) => { const x = createPlay({ source, ms, eyes: native.eyes, hand: native.hand, moving: async () => { const m = await native.moving(); return (m && m.moves) || []; }, toPoint: (a, b) => ({ x: a, y: b }), toSeen: (a) => a }); return x.run.then((r) => ({ ...r, report: x.report() })); };
  const front = async () => { const l = await native.eyes({ ask: [{ color: [32, 80, 224] }] }); return (l.saw[0] || []).some((a) => Math.abs((a[4] - a[2]) - 40 * R) <= 3 && Math.abs((a[5] - a[3]) - 40 * R) <= 3); };
  const shot = async (name) => { const out = process.env.SHOTS; if (!out) return; fs.mkdirSync(out, { recursive: true }); const f = await native.frame({ quality: 0.7 }); if (f && f.jpeg) fs.writeFileSync(path.join(out, `${name}.jpg`), Buffer.from(f.jpeg, 'base64')); };
  await shot('before'); if (!(await front())) { say('another window lies over the page: the page is called to the front'); try { await native.open('Eyes'); } catch (e) { say(`open: ${e.message}`); } await sleep(1500); await shot('after'); }
  const red = [224, 32, 32]; const blue = [32, 80, 224]; const page = {};
  await check('the eyes find both squares where they are, and quickly', async () => {
    const took = []; let e = null; for (let i = 0; i < 30; i++) { const t = process.hrtime.bigint(); e = await native.eyes({ ask: [{ color: blue }] }); took.push(Number(process.hrtime.bigint() - t) / 1e6); } took.sort((a, b) => a - b); must(e.saw[0].length >= 1, e); const b = e.saw[0].filter((a) => Math.abs((a[4] - a[2]) - 40 * R) <= 3)[0]; must(b, e.saw[0]); page.x = b[0] - 200 * R; page.y = b[1] - 300 * R;
    const part = []; const within = { x: Math.round(b[0] - 60), y: Math.round(b[1] - 60), w: 120, h: 120 }; for (let i = 0; i < 30; i++) { const t = process.hrtime.bigint(); e = await native.eyes({ ask: [{ color: blue, within }] }); part.push(Number(process.hrtime.bigint() - t) / 1e6); } part.sort((a, x) => a - x); must(e.saw[0].length === 1 && Math.abs(e.saw[0][0][0] - b[0]) <= 1, e.saw[0]);
    const f = await native.eyes({ ask: [{ x: Math.round(b[0]), y: Math.round(b[1]) }] }); must(f.saw[0].every((v, i) => Math.abs(v - blue[i]) < 8), f.saw); return `whole screen ${took[15].toFixed(1)} ms, a part ${part[15].toFixed(1)} ms`;
  });
  await check('next() keeps the time of the screen', async () => { const r = await play('let n = 0\nconst t = now()\nwhile (now() - t < 1000) { next(); n++ }\nreturn "pictures " + n'); const n = Number((/pictures (\d+)/.exec(r.why || r.report) || [])[1]); must(n >= 25 && n <= 130, r); return `${n} pictures in a second`; });
  await check('what moves is told with its speed', async () => { let m = null; for (let i = 0; i < 12 && !(m && m.moves.length); i++) { await sleep(400); m = await native.moving(); } const a = (m.moves || []).find((x) => x.color[0] > 180 && x.color[1] < 90); must(a, m); must(Math.abs(a.vx - 180 * R) <= 25 * R && Math.abs(a.vy) <= 10, a); return JSON.stringify(a); });
  await check('a program clicks the square that goes by when it is at one place, six times', async () => {
    const x = Math.round(page.x + 420 * R); const y = Math.round(page.y + 140 * R); const r = await play(`for (let i = 0; i < 6; i++) {\n const a = until(() => { const b = area([224,32,32]); return b && b.vx > 20 && b.x < ${x - 60} && b.x > ${Math.round(page.x + 60 * R)} ? b : null }, 9000)\n if (!a) return "none came"\n wait(msTo(a, ${x}))\n click(${x}, ${y})\n wait(600)\n}\nreturn "all"`, 60000);
    await sleep(300); const l = got.filter((e) => e.k === 'down'); must(l.length === 6, r); must(l.every((e) => e.on), l.map((e) => e.off)); return `off by ${l.map((e) => Math.round(e.off)).join(', ')} points`;
  });
  await check('it drags with the button held, and the way is even', async () => {
    const from = { x: Math.round(page.x + 200 * R), y: Math.round(page.y + 300 * R) }; const to = { x: Math.round(page.x + 500 * R), y: Math.round(page.y + 380 * R) }; const r = await play(`down(${from.x}, ${from.y})\nmove(${to.x}, ${to.y}, 500)\nwait(100)\nup()\nreturn "there"`); await sleep(300);
    const u = got.find((e) => e.k === 'up'); must(u && u.drag && Math.abs(u.x - 500) <= 2 && Math.abs(u.y - 380) <= 2 && u.moves >= 15, { u, r }); return `${u.moves} moves`;
  });
  await check('a key stays down as long as it is held', async () => { await play('hold("d")\nwait(500)\nrelease("d")\npress("space", 60)\nreturn "done"'); await sleep(300); const d = got.find((e) => e.k === 'keydown' && e.key === 'd'); const u = got.find((e) => e.k === 'keyup' && e.key === 'd'); must(d && u && u.at - d.at > 440 && u.at - d.at < 640, got); must(got.some((e) => e.k === 'keyup' && e.key === ' '), got); return `${u.at - d.at} ms`; });
  await check('nothing stays pressed when a program is over in the middle', async () => { const r = await play(`down(${Math.round(page.x + 300 * R)}, ${Math.round(page.y + 450 * R)})\nhold("k")\nwait(200)\nreturn "left"`); await sleep(400); must(got.some((e) => e.k === 'up') && got.some((e) => e.k === 'keyup' && e.key === 'k'), { got, r }); });
  await check('and when the helper goes, it lets go as well', async () => { const second = createWinNative(); await second.watchStart({ fps: 4 }); await sleep(600); await second.hand({ do: 'down', x: Math.round(page.x + 300 * R), y: Math.round(page.y + 450 * R) }); await second.hand({ do: 'keydown', key: 'm' }); second.stop(); await sleep(1200); must(got.some((e) => e.k === 'up') && got.some((e) => e.k === 'keyup' && e.key === 'm'), got); });
  await native.watchStop(); native.stop(); p.kill(); srv.close(); const bad = results.filter((x) => !x).length; say(bad ? `${bad} of ${results.length} wrong` : `all ${results.length} right`); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
