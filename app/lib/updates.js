'use strict';
/**
 * Is there a newer SwoopDive? GitHub is asked once a day while the switch in the window is on, and when the user presses "Check now". The question says nothing about the user or the
 * computer. Nothing is downloaded or installed before the user presses "Install"; then the file for this computer comes from the page of that release, is held against its size and its
 * SHA-256, and swap.js puts it in. A file that is not the right one is deleted. The copy from the Microsoft Store does none of this: there the Store does it.
 */
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');

const REPO = 'faysaliteng/swoopdive'; const LATEST = `https://api.github.com/repos/${REPO}/releases/latest`; const FILES = `https://github.com/${REPO}/releases/download/`; const PAGE = `https://github.com/${REPO}/releases/tag/`;
const STORES = ['release-assets.githubusercontent.com', 'objects.githubusercontent.com']; // where github.com sends a download on to
const SUMS = 'SHA256SUMS.txt'; const HOUR = 3600000; const DAY = 24 * HOUR; const NAME = 'SwoopDive'; const LARGEST = 1.5e9;
const SAYS = {
  store: 'This copy comes from the Microsoft Store, and the Store keeps it up to date.', source: 'This copy runs from its source code, so there is nothing to install. “git pull” brings the newest state.',
  off: 'GitHub could not be reached. Is this computer online?', many: 'GitHub gets too many questions from this connection just now. Try again in an hour.', odd: 'GitHub gave an answer that SwoopDive does not understand. Try again later.',
  strange: 'The way to the file leads to a place that is not GitHub’s, so nothing was downloaded.', none: 'This version has no file for this computer.', windows: 'There is no installer for this Windows in the new version. Get SwoopDive from the Microsoft Store: apps.microsoft.com/detail/9PF7ZT6XZHSL. The Store keeps it up to date.', sums: 'The file cannot be checked, because its SHA-256 is not beside it or does not agree. So it was not downloaded.',
  wrong: 'What was downloaded is not the file it should be, so it was deleted. Your SwoopDive is as it was.', broke: 'The download broke off. Try again.', newest: 'You have the newest version.', busy: 'That is under way already.',
};
const fault = (text, more = {}) => Object.assign(new Error(text), { said: true, ...more });

const parts = (v) => { const m = /^v?(\d{1,6})\.(\d{1,6})\.(\d{1,6})$/.exec(String(v || '')); return m ? m.slice(1).map(Number) : null; };
/** Is `a` a later version than `b`? The same one is not, and neither is anything that is no version. */
function newer(a, b) { const x = parts(a); const y = parts(b); if (!x || !y) return false; for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; }

/** The file of a release for this computer, or ''. `image`: SwoopDive runs as an AppImage. */
function fileFor({ platform, arch, version, image = false }) {
  const arm = arch === 'arm64'; if (!arm && arch !== 'x64') return '';
  const end = { darwin: `mac-${arm ? 'arm64' : 'x64'}.dmg`, win32: 'win-x64.exe', linux: image ? `linux-${arm ? 'arm64' : 'x86_64'}.AppImage` : `linux-${arm ? 'arm64' : 'amd64'}.deb` }[platform]; return end ? `${NAME}-${version}-${end}` : '';
}

/** The first lines of the release notes in plain words: the signs of Markdown and everything that is HTML are taken out. The page shows them as text besides, so nothing in them can do anything. */
function plain(notes, { lines = 9, letters = 900 } = {}) {
  const text = String(notes || '').slice(0, 40000).replace(/\r/g, '').replace(/<!--[\s\S]*?(?:-->|$)/g, '').replace(/<(script|style)\b[\s\S]*?(?:<\/\1\s*>|$)/gi, '').replace(/<\/?[a-z][^<>]*>/gi, '')
    .replace(/!\[[^\]]*\]\((?:[^()]|\([^()]*\))*\)/g, '').replace(/\[([^\]]*)\]\((?:[^()]|\([^()]*\))*\)/g, '$1').replace(/\*\*|`/g, '').replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, ' '); // eslint-disable-line no-control-regex
  const all = text.split('\n').map((l) => l.replace(/^\s*#{1,6}\s+/, '').replace(/^\s*[-*+]\s+/, '• ').replace(/\s+/g, ' ').trim()).filter((l) => l && !/^[|:\s-]+$/.test(l) && !/^\|/.test(l)); const out = []; let n = 0;
  for (const l of all) { if (out.length === lines || n >= letters) break; const left = letters - n; out.push(l.length <= left ? l : `${l.slice(0, left).replace(/\s+\S*$/, '')}…`); n += l.length; }
  return { notes: out, more: out.length < all.length || n > letters };
}

const https = (url, hosts) => { try { const u = new URL(url); return u.protocol === 'https:' && !u.port && !u.username && !u.password && hosts.includes(u.hostname); } catch (_) { return false; } };

/** What GitHub says about the newest release: { version, tag, at, notes, more, files }, or null when that is no version of the app. A file whose address is not the one it has to have is left out. */
function release(j) {
  if (!j || typeof j !== 'object' || j.draft || j.prerelease || !parts(j.tag_name)) return null; const tag = String(j.tag_name); const version = parts(tag).join('.'); const at = Date.parse(j.published_at) || 0;
  const files = (Array.isArray(j.assets) ? j.assets : []).filter((a) => a && /^[\w.-]{1,120}$/.test(a.name) && Number.isInteger(a.size) && a.size > 0 && a.size < LARGEST && a.browser_download_url === `${FILES}${tag}/${a.name}`).map((a) => ({ name: a.name, size: a.size, url: a.browser_download_url, digest: /^sha256:[0-9a-f]{64}$/i.test(a.digest || '') ? a.digest.slice(7).toLowerCase() : '' }));
  return { version, tag, at, ...plain(j.body), files };
}

/** The SHA-256 of one file out of SHA256SUMS.txt; '' when it is not there or stands there twice with different numbers. */
function sumOf(text, name) { const found = new Set(String(text).split('\n').map((l) => /^([0-9a-f]{64}) [ *](.+?)\s*$/i.exec(l)).filter((m) => m && m[2] === name).map((m) => m[1].toLowerCase())); return found.size === 1 ? [...found][0] : ''; }

const sha = (file) => new Promise((done, fail) => { const h = crypto.createHash('sha256'); fs.createReadStream(file).on('error', fail).on('data', (d) => h.update(d)).on('end', () => done(h.digest('hex'))); });

/**
 * @param {object} o
 * @param {string} o.dir        a folder of its own in the app's data
 * @param {string} o.version    the version that runs
 * @param {function} o.ask      (url, { headers, signal }) → { status, to, header(name), body, drop() }: one connection that follows no redirect by itself
 * @param {object} o.swap       createSwap() of swap.js: { image, prepare(file, { version, name, sha256 }), go(made), drop(made) }
 * @param {function} o.on       is the daily look switched on?
 * @param {function} o.busy     does a job run?
 * @param {function} o.holds    why the app must not be closed now, in a sentence, or ''; may take a moment
 * @param {object} [o.came]     what became of the last update, from swap.settle()
 */
function createUpdates({ dir, version, ask, swap, platform = process.platform, arch = process.arch, packed = true, shop = false, on = () => true, busy = () => false, holds = () => '', online = () => true, emit = () => {}, note = () => {}, came = null, now = Date.now, waits = [1000, 4000, 10000], silent = 45000, pause = 1200, room = fs.statfsSync }) {
  const file = path.join(dir, 'state.json'); let kept = { at: 0, newest: null }; let found = null; let looking = null; let phase = ''; let part = 0; let error = ''; let hand = null; let ready = null; let stop = null; let at = false; const timers = []; // at: Install was pressed and is not done with
  if (!shop) { try { const k = JSON.parse(fs.readFileSync(file, 'utf8')); const n = k.newest; if (Number.isFinite(k.at)) kept = { at: k.at, newest: n && parts(n.version) ? { version: String(n.version), at: Number(n.at) || 0, notes: (Array.isArray(n.notes) ? n.notes : []).map(String).slice(0, 12), more: !!n.more } : null }; } catch (_) {} }
  const keep = () => { try { fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); fs.writeFileSync(`${file}.new`, JSON.stringify(kept), { mode: 0o600 }); fs.renameSync(`${file}.new`, file); } catch (_) {} };
  const state = () => {
    if (shop) return { ok: true, store: true, version }; const n = kept.newest && newer(kept.newest.version, version) ? { ...kept.newest, page: `${PAGE}v${kept.newest.version}` } : null;
    return { ok: true, store: false, version, on: !!on(), at: kept.at, newest: n, phase, part, error, hand, came, system: platform, source: !packed };
  };
  const tell = () => emit({ kind: 'updates', ...state() }); const step = (p, x = {}) => { phase = p; if ('part' in x) part = x.part; tell(); };

  /** `what`, or an error when nothing comes for too long. */
  const inTime = async (what) => { let t = null; const late = new Promise((_, no) => { t = setTimeout(() => no(fault(SAYS.broke, { again: true })), silent); }); try { return await Promise.race([what, late]); } finally { clearTimeout(t); } };
  /** One answer. Every address on the way there has to pass `may`: a redirect to any other place ends it. */
  async function open(url, may, { signal, headers = {} } = {}) {
    let to = url;
    for (let hops = 0; hops < 4; hops++) {
      if (!may(to)) throw fault(SAYS.strange); const line = new AbortController(); const off = () => line.abort(); if (signal) signal.addEventListener('abort', off, { once: true });
      let r; try { r = await inTime(ask(to, { headers, signal: line.signal })); } catch (e) { line.abort(); if (signal && signal.aborted) throw e; throw e.said ? e : fault(SAYS.off, { again: true, offline: true }); }
      const drop = () => { if (signal) signal.removeEventListener('abort', off); line.abort(); if (r.drop) r.drop(); };
      if (r.status < 300 || r.status > 399) return { ...r, drop }; drop(); try { to = new URL(String(r.to || ''), to).href; } catch (_) { throw fault(SAYS.strange); }
    }
    throw fault(SAYS.strange);
  }
  /** A small answer as text. */
  async function text(url, may, most, headers) {
    const r = await open(url, may, { headers });
    try { if (r.status !== 200) throw fault(r.status === 403 || r.status === 429 ? SAYS.many : r.status === 404 ? SAYS.odd : r.status >= 500 ? SAYS.off : SAYS.odd); const all = []; let n = 0; const it = r.body[Symbol.asyncIterator]();
      for (;;) { let x; try { x = await inTime(it.next()); } catch (e) { throw e.said ? e : fault(SAYS.off); } if (x.done) break; const c = Buffer.from(x.value); n += c.length; if (n > most) throw fault(SAYS.odd); all.push(c); } return Buffer.concat(all).toString('utf8');
    } finally { r.drop(); }
  }

  /** Asks for the newest version. `asked`: the user pressed the button, so they also hear when it did not work. */
  function look(asked = false) {
    if (shop) return Promise.resolve({ ok: false, error: SAYS.store }); if (looking) return looking; const quiet = !phase; if (quiet) { if (asked) error = ''; step('looks'); }
    looking = (async () => {
      try {
        let j; const t = await text(LATEST, (u) => https(u, ['api.github.com']), 4e6, { accept: 'application/vnd.github+json' }); try { j = JSON.parse(t); } catch (_) { throw fault(SAYS.odd); } const r = release(j);
        found = r; const { files, tag, ...said } = r || {}; const first = !!r && newer(r.version, version) && (!kept.newest || kept.newest.version !== r.version); kept = { at: now(), newest: r ? said : null }; keep(); error = '';
        if (phase === 'ready' && ready && (!r || r.version !== ready.version)) { swap.drop(ready); ready = null; phase = ''; } if (first) note({ text: `There is a newer version: ${r.version}` }); return { ok: true, newer: !!r && newer(r.version, version) };
      } catch (e) { const why = e.said ? e.message : SAYS.odd; if (asked) error = why; return { ok: false, error: why }; } finally { looking = null; if (quiet) phase = ''; tell(); }
    })(); return looking;
  }
  /** Once an hour: is it time for the daily look? Not while a job runs, not without a connection. When it does not work, nobody hears of it, and the next hour tries again. */
  function tick() { if (shop || !packed || !on() || phase || looking || busy() || !online()) return null; const ago = now() - kept.at; return ago >= 0 && ago < DAY ? null : look(false); }

  /** The file, checked while it is written. It gets its name only when it is the right one; a connection that breaks goes on where it stopped, a few times. */
  async function bring(item, to, signal) {
    const half = `${to}.part`; let n = 0; let sum = crypto.createHash('sha256'); let out = null; let shown = -1; const may = (u) => u === item.url || https(u, STORES);
    const once = async () => {
      const r = await open(item.url, may, { signal, headers: n ? { range: `bytes=${n}-` } : {} });
      try {
        if (r.status === 416 || r.status === 429 || r.status >= 500) { if (r.status === 416) n = 0; throw fault(SAYS.broke, { again: true }); } if (![200, 206].includes(r.status)) throw fault(`The download page answered ${r.status}. Try again later.`);
        if (n && !(r.status === 206 && String(r.header('content-range') || '').startsWith(`bytes ${n}-`))) n = 0; // it sends all of it once more
        const whole = Number(r.header('content-length')) || 0; if (whole && !r.header('content-encoding') && whole + n !== item.size) throw fault(SAYS.wrong); if (!n) { sum = crypto.createHash('sha256'); await out.truncate(0); } const it = r.body[Symbol.asyncIterator]();
        for (;;) {
          let x; try { x = await inTime(it.next()); } catch (_) { break; } if (x.done || signal.aborted) break; const c = Buffer.from(x.value); if (n + c.length > item.size) throw fault(SAYS.wrong);
          await out.write(c, 0, c.length, n); sum.update(c); n += c.length; const p = Math.floor((n / item.size) * 100); if (p !== shown) { shown = p; step('loads', { part: n / item.size }); }
        }
        if (n < item.size || signal.aborted) throw fault(SAYS.broke, { again: true }); // stopped by the user: also when all of it has just come
      } finally { r.drop(); }
    };
    try {
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); out = await fs.promises.open(half, 'w', 0o600);
      for (let tries = 0; ; tries++) { try { await once(); break; } catch (e) { if (!e.again || signal.aborted || tries >= waits.length) throw e; await new Promise((r) => { const t = setTimeout(r, waits[tries]); signal.addEventListener('abort', () => { clearTimeout(t); r(); }, { once: true }); }); if (signal.aborted) throw e; } }
      await out.sync(); await out.close(); out = null; if (sum.digest('hex') !== item.sha256) throw fault(SAYS.wrong); fs.renameSync(half, to);
    } finally { if (out) await out.close().catch(() => {}); fs.rmSync(half, { force: true }); }
  }
  /** Which file, and what it has to be: named in SHA256SUMS.txt of that release, and by GitHub's own number for it where there is one. */
  async function wanted(r) {
    const name = fileFor({ platform, arch, version: r.version, image: !!swap.image }); const item = r.files.find((f) => f.name === name); if (!item) throw fault(platform === 'win32' ? SAYS.windows : SAYS.none); const list = r.files.find((f) => f.name === SUMS); if (!list) throw fault(SAYS.sums);
    const sum = sumOf(await text(list.url, (u) => u === list.url || https(u, STORES), 1e5), name); if (!sum || (item.digest && item.digest !== sum)) throw fault(SAYS.sums); return { ...item, sha256: sum };
  }
  /** The user pressed "Install", with that version before their eyes. */
  async function install({ version: seen } = {}) {
    if (shop) return { ok: false, error: SAYS.store }; if (!packed) return { ok: false, error: SAYS.source }; if (at || (phase && phase !== 'ready')) return { ok: false, error: SAYS.busy }; at = true; const made = ready; stop = new AbortController(); const { signal } = stop; let to = '';
    try {
      const no = await holds(); if (no) return { ok: false, error: no }; error = ''; hand = null;
      if (!made || made.version !== seen) {
        if (made) { ready = null; swap.drop(made); }
        step('looks'); if (!found || now() - kept.at > HOUR || now() < kept.at) { const l = await look(true); if (!l.ok) throw fault(l.error); }
        if (!found || !newer(found.version, version)) throw fault(SAYS.newest); if (found.version !== seen) throw fault(`By now there is an even newer version, ${found.version}. Look at what is new in it, and press Install again.`);
        const item = await wanted(found); if (signal.aborted) throw fault(''); step('loads', { part: 0 });
        try { const s = room(fs.existsSync(dir) ? dir : path.dirname(dir)); const need = item.size * 5 + 2e8; if (s.bavail * s.bsize < need) throw fault(`There is not enough free space: it needs ${(need / 1e9).toFixed(1)} GB while it is put in.`); } catch (e) { if (e.said) throw e; }
        to = path.join(dir, item.name); await bring(item, to, signal); step('checks'); if ((await sha(to)) !== item.sha256 || fs.statSync(to).size !== item.size) throw fault(SAYS.wrong);
        const x = await swap.prepare(to, { version: found.version, name: item.name, sha256: item.sha256 }); if (!x.keep) fs.rmSync(to, { force: true }); if (x.hand) { hand = x.hand; phase = ''; note({ text: `Version ${found.version} is downloaded and checked; the user puts it in` }); tell(); return { ok: true, hand: true }; } ready = { ...x, version: found.version };
      }
      const held = async () => { const why = await holds(); if (why) step('ready'); return why && { ok: false, error: `The new version is here and checked. ${why}` }; }; const no1 = await held(); if (no1) return no1;
      step('goes'); await new Promise((r) => setTimeout(r, pause)); const no2 = await held(); if (no2) return no2; // a job may have begun while the window said that it closes
      note({ text: `Version ${ready.version} is put in now, because the user pressed Install` }); await swap.go(ready); return { ok: true, goes: true };
    } catch (e) {
      const stopped = signal.aborted; if (to) fs.rmSync(to, { force: true }); if (ready && phase === 'goes') { swap.drop(ready); ready = null; } phase = ready ? 'ready' : ''; error = stopped ? '' : e.said ? e.message : `It did not work: ${String((e && e.message) || e).slice(0, 160)}. Your SwoopDive is as it was.`;
      if (!stopped) note({ text: 'The new version was not put in', ok: false, why: error }); tell(); return stopped ? { ok: true, stopped: true } : { ok: false, error };
    } finally { stop = null; at = false; }
  }
  return {
    state, look, tick, install, stop: () => { if (stop && phase === 'loads') stop.abort(); return { ok: true }; },
    /** `first`: how long after the start of the app it looks at the clock for the first time. */
    begin(first = 90000) { if (shop || !packed) return; const t = setTimeout(tick, first); const h = setInterval(tick, HOUR); for (const x of [t, h]) { if (x.unref) x.unref(); timers.push(x); } },
    close() { for (const t of timers) clearTimeout(t); if (stop) stop.abort(); },
  };
}
module.exports = { createUpdates, newer, fileFor, plain, release, sumOf, sha, SAYS, REPO, LATEST, FILES, STORES };
