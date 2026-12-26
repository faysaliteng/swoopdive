'use strict';
/**
 * The update as a version with Electron does it: its own app/lib/updates.js and swap.js, given a made-up GitHub that has the new packages. Started as a program of its own, because the update
 * waits until the program that asked for it has ended:
 *   node old-code.js '{"lib": …/app/lib, "dir": …/SwoopDive/update, "version": "0.12.4", "packages": <folder>, "to": "0.13.0", …}'
 * With ELECTRON_RUN_AS_NODE=1 the old SwoopDive itself can be that "node". More: exec, id, opener, wait, image, args, pid (all as createSwap takes them), log (a file for what it said).
 */
const fs = require('fs'); const path = require('path'); const crypto = require('crypto'); const { spawn } = require('child_process');
delete process.env.ELECTRON_RUN_AS_NODE; // that is only for this program: what the update starts must not find it
const o = JSON.parse(process.argv[2]); const { createUpdates, FILES, LATEST, fileFor } = require(path.join(o.lib, 'updates.js')); const { createSwap } = require(path.join(o.lib, 'swap.js'));
const log = []; const say = (x) => { log.push(x); if (o.log) fs.writeFileSync(o.log, JSON.stringify(log, null, 1)); };
const tag = `v${o.to}`; const names = fs.readdirSync(o.packages).filter((f) => f.startsWith(`SwoopDive-${o.to}-`)); const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(path.join(o.packages, f))).digest('hex'); const sums = `${names.map((n) => `${sha(n)}  ${n}`).join('\n')}\n`;
const assets = [...names.map((n) => ({ name: n, size: fs.statSync(path.join(o.packages, n)).size, digest: `sha256:${sha(n)}` })), { name: 'SHA256SUMS.txt', size: Buffer.byteLength(sums) }].map((a) => ({ ...a, browser_download_url: `${FILES}${tag}/${a.name}` }));
const text = (s) => (async function* one() { yield Buffer.from(s); })(); const asked = [];
/** GitHub: the newest release, and its files behind the usual redirect. */
async function ask(url) {
  asked.push(url); const no = { status: 404, header: () => '', body: text('') }; if (url === LATEST) return { status: 200, header: () => '', body: text(JSON.stringify({ tag_name: tag, published_at: '2027-01-02T10:00:00Z', draft: false, prerelease: false, body: '- SwoopDive is small now', assets })) };
  const a = assets.find((x) => x.browser_download_url === url); if (a) return { status: 302, to: `https://release-assets.githubusercontent.com/${a.name}?key=1`, header: () => '', body: text('') }; const m = /^https:\/\/release-assets\.githubusercontent\.com\/([\w.-]+)\?/.exec(url); if (!m) return no;
  const size = assets.find((x) => x.name === m[1]).size; return { status: 200, header: (k) => (k === 'content-length' ? String(size) : ''), body: m[1] === 'SHA256SUMS.txt' ? text(sums) : fs.createReadStream(path.join(o.packages, m[1])) };
}
(async () => {
  const swap = createSwap({ dir: o.dir, version: o.version, quit: () => { say('quits'); process.exit(0); }, downloads: () => path.join(o.dir, 'Downloads'), show: (f) => say({ shown: f }), relaunch: (x) => spawn(x.execPath, x.args, { detached: true, stdio: 'ignore' }).unref(), ...Object.fromEntries(['exec', 'id', 'opener', 'wait', 'image', 'args', 'pid', 'system'].filter((k) => k in o).map((k) => [k, o[k]])) });
  const u = createUpdates({ dir: o.dir, version: o.version, ask, swap, ...(o.arch ? { arch: o.arch } : {}), pause: 50, emit: (s) => { if (s.phase !== (log.at(-1) || {}).phase) say({ phase: s.phase }); } }); const l = await u.look(true); say({ look: l, newest: u.state().newest, file: fileFor({ platform: process.platform, arch: o.arch || process.arch, version: o.to, image: !!swap.image }) });
  const r = await u.install({ version: o.to }); say({ install: r, hand: u.state().hand, asked }); if (!r.ok) process.exitCode = 1;
})().catch((e) => { say({ thrown: e.stack }); process.exit(2); });
