'use strict';
/**
 * One job with a made-up AI that answers at once, without the app's windows: where does its time go? The same file runs in Node and in the engine (`swoopdive tiny/test/steps.js`), so the two can be compared step by step.
 * It only looks at the screen; no sign is shown. RUNS=<n>. It prints for each run: all of it, the helper program at work, the AI, and the engine itself.
 */
process.env.SWOOPDIVE_LEAVES_CLIPBOARD = '1'; const cp = require('child_process'); const http = require('http'); const os = require('os'); const path = require('path'); const fs = require('fs'); const now = () => performance.now();
const log = []; const spawn = cp.spawn; cp.spawn = (...a) => { const c = spawn(...a); const w = c.stdin && c.stdin.write.bind(c.stdin); const who = c.pid; if (w && !a[1]?.length) { c.stdin.write = (d, ...r) => { log.push([now(), 'ask', who, (/"cmd":"(\w+)"/.exec(String(d)) || [])[1] || '-']); return w(d, ...r); }; let buf = ''; c.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { buf = buf.slice(i + 1); log.push([now(), 'say', who]); } }); } return c; };
const core = require('../../index.js'); const { createSwoopDiveTools } = require('../../src/mcp'); const quiet = new Proxy({}, { get: (_t, k) => (k === 'pid' ? async () => 0 : k === 'then' ? undefined : () => {}) });
const LINES = (process.env.LINES || 'done Hello | I looked at the screen.').split('\\n'); let asked = 0; const ai = [];
const answer = (r) => { ai.push(now()); r(new Response(`${(asked++ % 2 ? LINES.slice(-1) : LINES).map((x) => `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: `${x}\n` }, finish_reason: null }] })}\n\n`).join('')}data: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] })}\n\ndata: [DONE]\n\n`, { status: 200, headers: { 'content-type': 'text/event-stream' } })); };
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'swoopdive-steps-')); process.env.AUTOBOT_HOME = dir; const agents = []; const all = [];
  for (let n = 0; n < Number(process.env.RUNS || 5); n++) {
    const tools = createSwoopDiveTools({ createAgent: (x) => { const a = core.createAgent({ ...x, journalDir: path.join(dir, 'journal') }); agents.push(a); return a; }, confirm: async () => true, badge: quiet, approvals: 'task', inWords: true });
    const chat = core.createChatDriver({ baseUrl: 'http://127.0.0.1:9/v1', apiKey: 'none', model: 'demo', format: 'openai', sees: false, hands: 'lines', tools: () => tools, fetchFn: () => new Promise(answer) });
    log.length = 0; ai.length = 0; const t0 = now(); const events = []; const r = await chat.run({ task: 'Say hello and look at what is on the screen', onEvent: (e) => events.push([now() - t0, e.kind]) }).catch((e) => ({ status: 'broke', message: e.message })); const t1 = now();
    let busy = 0; let from = null; const by = {}; let what = ''; let open = 0; for (const [t, k, who, c] of log.filter((x) => x[0] <= t1)) { if (k === 'ask') { if (!open++) from = t; what = c; } else if (open) { by[what] = (by[what] || 0) + t - from; if (!--open) busy += t - from; else { busy += t - from; from = t; } } }
    all.push({ all: t1 - t0, helper: busy, engine: t1 - t0 - busy }); console.log(`RUN ${r && r.status} all ${(t1 - t0).toFixed(0)} helper ${busy.toFixed(0)} engine ${(t1 - t0 - busy).toFixed(0)} first answer asked at ${ai.length ? (ai[0] - t0).toFixed(0) : '-'} asks ${log.filter((x) => x[1] === 'ask').length} | ${Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k} ${v.toFixed(0)}`).join(', ')}`); if (process.env.TELL && !n) console.log(JSON.stringify(events.map(([t, k]) => `${t.toFixed(0)} ${k}`)));
    try { if (tools.close) await tools.close(); } catch (_) { /* nothing open */ } for (const a of agents.splice(0)) try { if (a.close) await a.close(); } catch (_) { /* gone */ }
  }
  const mid = (k) => { const l = all.slice(1).map((x) => x[k]).sort((a, b) => a - b); return `${k} ${l[l.length >> 1].toFixed(0)} (slowest ${l[l.length - 1].toFixed(0)})`; }; console.log(`STEPS without the first: ${['all', 'helper', 'engine'].map(mid).join(', ')} ms`); fs.rmSync(dir, { recursive: true, force: true }); process.exit(0);
})().catch((e) => { console.log('BROKE', e.stack); process.exit(1); });
