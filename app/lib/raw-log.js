'use strict';
/**
 * The raw log: every order, step, refusal, question, error and start of the app with its exact time, on this computer only.
 * One file for each day in a folder that only the user can read. A line in it is a sealed list of entries: the same cipher as the memory; without one, or
 * when the user refuses the Keychain, everything stays in memory and is gone when the app quits. Passwords, codes, card numbers, keys and tokens are
 * covered before a line is written. Pictures and texts of the screen are never taken.
 *
 * It must not hold up a job and must never break one: `log` puts an entry aside and returns; the covering and the writing follow a moment later in small
 * pieces, and whatever goes wrong there (a full disk, a damaged file) is told on the page of the log and nowhere else.
 *
 * What is too old goes by the clock of the computer: at the start of the app, every hour, and when the time is changed. A whole day is deleted without
 * being opened, so that works without the Keychain too. A file from a day that is still to come (the clock was wrong) gets the day it was first seen into
 * its name and is deleted by that one.
 */
const nodeFs = require('fs'); const path = require('path'); const os = require('os'); const { performance } = require('perf_hooks');
const { labelOf, isBad, asText, asLine, inRow } = require('./log-words');
const DAY = 86400000; const DAYS = [0, 1, 3, 7, 14, 30, 90]; const LIMIT = 50e6; // bytes on the disk
const BLOCK = 500; const LONGEST = 600; const MOST = 20000; // entries in one sealed line; letters of one text; entries kept in memory when nothing can be written
const FILE = /^(\d{4}-\d\d-\d\d)(?:~(\d{4}-\d\d-\d\d))?\.log$/;
const DOTS = '••••';

/** Keys and tokens as services make them, the ones in an address, and rows of letters and digits that are no word of anybody. */
const KEYS = [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g, /(?<![A-Za-z0-9])(?:sk|csk|pk|rk|gsk|xai|hf|gh[opsu]|github_pat|glpat|xox[abeprs]|npm|pplx|nvapi|fw|r8|whsec|shpat|dop_v1)[-_][A-Za-z0-9_-]{10,}/g, /(?<![A-Za-z0-9])(?:AIza|AQ\.|AKIA|ASIA|ya29\.)[A-Za-z0-9_.-]{12,}/g, /(?<![A-Za-z0-9])eyJ[\w-]{6,}\.[\w-]{6,}(?:\.[\w-]*)?/g];
const NAMED = /((?<![\p{L}\p{N}])(?:bearer|basic|(?:api|access|secret|private|client|auth|session|refresh|id)?[ _-]?(?:key|token|secret|cookie|credential)s?|authorization)(?:["']?\s*[:=]\s*["']?(?:bearer |basic )?|\s+(?:is\s+)?))([^\s"'&,;()<>]{8,})/giu;
const IN_ADDRESS = /([?&#;][\w.-]*(?:key|token|secret|pass|pwd|sig|auth|session|sid|code|otp|ticket|credential)[\w.-]*=)[^&#\s"'”“<>)]+/gi; const SIGNED_IN = /(\b[a-z][a-z0-9+.-]*:\/\/[^\s/:@]+:)[^\s/@]+(?=@)/gi;
const CODE = /((?<![\p{L}\p{M}])(?<!(?:error|exit|status|http|return|postal|post|zip|area|country|dial(?:l?ing)?|qr|bar|source|product|sort|promo|voucher|discount)[ -]?)(?:codes?|codice|c[oó]digo|kod|код|कोड|কোড|代码|代碼|コード|코드|رمز)(?![\p{L}\p{M}])[^\p{L}\p{N}\n]{0,4}(?:(?:is|ist|lautet|es|est|è|é|to|jest|это|है|হলো)[^\p{L}\p{N}\n]{1,3})?)(\p{Nd}(?:[ -]?\p{Nd}){3,7})(?!\p{Nd})/giu;
const ROW = /(?<![\w-])[A-Za-z0-9_+-]{24,}={0,2}(?![\w])/g; const kindOf = (c) => (/\d/.test(c) ? 1 : /[a-z]/.test(c) ? 2 : /[A-Z]/.test(c) ? 3 : 0);
const random = (w) => { let n = 0; let was = 0; for (const c of w) { const k = kindOf(c); if (k && was && k !== was) n++; if (k) was = k; } return /\d/.test(w) && n >= 8; };
const HOME = (() => { try { return os.homedir(); } catch (_) { return ''; } })();
/** The covering that the history uses, and on top of it keys, tokens, codes and the name of the user's own folder. */
function cover(text, hide = (t) => t, known = []) {
  let t = String(text == null ? '' : text).slice(0, 4000); if (HOME && HOME.length > 3) t = t.split(HOME).join('~'); for (const k of known) if (k && k.length >= 8) t = t.split(k).join(DOTS);
  for (const k of KEYS) t = t.replace(k, DOTS); t = t.replace(SIGNED_IN, `$1${DOTS}`).replace(IN_ADDRESS, `$1${DOTS}`).replace(NAMED, (all, a, b) => (/\d/.test(b) || b.length > 19 ? `${a}${DOTS}` : all)).replace(CODE, `$1${DOTS}`).replace(ROW, (w) => (random(w) ? DOTS : w));
  return hide(t, known);
}
/** What never belongs into a log, whoever hands it over: pictures, sound, the words of a whole screen, and anything named like a secret. */
const NEVER = /^(?:image|images|picture|pictures|photo|jpeg|jpg|png|frame|pixels|bitmap|screen|screenshot|snapshot|elements|controls|html|dom|page_?text|audio|samples|pcm|sound|passwords?|passcode|secrets?|api_?key|key|token|cookie|cvv|cvc|otp|raw)$/i;
const PACKED = /^\s*data:|(?:[A-Za-z0-9+/]{120,}={0,2})/;

const dayOf = (t) => new Date(t).toISOString().slice(0, 10); // files go by the day in Greenwich: a journey moves no border between them
const startOf = (day) => Date.parse(`${day}T00:00:00.000Z`);
const localDay = (day) => { const [y, m, d] = String(day).split('-').map(Number); return [new Date(y, m - 1, d).getTime(), new Date(y, m - 1, d + 1).getTime()]; };
const nameOf = (t) => { const d = new Date(t); const two = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };

/**
 * @param {object} o
 * @param {string} o.dir            the folder of the log
 * @param {object} [o.cipher]       { encrypt(text), decrypt(text) }
 * @param {function} [o.days]       () → how many days a line is kept; 0: no log
 * @param {function} [o.hide]       (text, known) → the text without passwords, codes and card numbers
 * @param {function} [o.keys]       () → keys that are saved here, to be covered wherever they stand
 * @param {function} [o.now] [o.io] the clock and the disk, for the tests
 * @param {number} [o.limit]        how large the log may become, in bytes
 */
function createRawLog({ dir = '', cipher = null, days = () => 7, hide = (t) => t, keys = () => [], now = Date.now, io = nodeFs.promises, limit = LIMIT, every = 1000, rest = 60000 } = {}) {
  let wait = []; let mem = []; let all = null; let rev = 1; let n = 0; let timer = null; let idle = null; let queue = Promise.resolve(); let refused = false; let trouble = ''; let lost = 0; let files = null; let bytes = 0; let closed = false; let view = null; let sums = null; const known = new Map(); const begun = new Set(); const neat = new Set();
  const at = (f) => path.join(dir, f); const kept = () => { const d = Number(days()); return DAYS.includes(d) ? d : 7; }; const cutoff = (d = kept()) => now() - d * DAY; const can = () => !!cipher && !refused && !!dir;
  /** Everything that touches the files goes one after the other, and nothing of it is ever thrown at anybody. */
  const inTurn = (f) => { const r = queue.then(f).catch((e) => { trouble = told(e); return null; }); queue = r.then(() => {}); return r; };
  const told = (e) => (e && e.code === 'ENOSPC' ? 'The disk is full.' : e && ['EACCES', 'EPERM', 'EROFS'].includes(e.code) ? 'The folder of the log cannot be written to.' : `The file of the log cannot be used (${String((e && e.code) || (e && e.message) || e).slice(0, 80)}).`);
  /** Long work is done in pieces of a few milliseconds, so that a job that runs meanwhile does not wait. */
  const pieces = () => { let t = performance.now(); return async () => { if (performance.now() - t < 6) return; await new Promise((r) => setImmediate(r)); t = performance.now(); }; };

  const secrets = () => { const t = now(); for (const [k, until] of known) if (until < t) known.delete(k); let own = []; try { own = keys() || []; } catch (_) {} return [...known.keys(), ...own.filter((k) => typeof k === 'string' && k.length >= 8)]; };
  function plain(v, hid, deep = 0) {
    if (typeof v === 'boolean') return v; if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v * 100) / 100 : undefined;
    if (typeof v === 'string') { if (PACKED.test(v)) return '(left out)'; const t = cover(v, hide, hid).replace(/\s+/g, ' ').trim(); return t.length > LONGEST ? `${t.slice(0, LONGEST - 1)}…` : t || undefined; }
    if (v instanceof Error) return plain(`${v.message}${v.code ? ` (${v.code})` : ''}`, hid, deep); if (Array.isArray(v)) return deep > 1 ? undefined : v.slice(0, 20).map((x) => plain(x, hid, deep + 1)).filter((x) => x !== undefined);
    if (v && typeof v === 'object' && !ArrayBuffer.isView(v) && deep < 2) return fields(v, hid, deep + 1); return undefined;
  }
  const fields = (d, hid, deep) => { const out = {}; for (const [k, v] of Object.entries(d).slice(0, 24)) { if (!/^[a-z]\w{0,23}$/i.test(k) || NEVER.test(k)) continue; const p = plain(v, hid, deep); if (p !== undefined && p !== null) out[k] = p; } return out; };
  const ripe = (x, hid) => { const { t: _t, n: _n, k: _k, j: _j, ...d } = fields(x.d, hid, 0); return { t: x.t, n: x.n, k: x.k, ...(x.j ? { j: x.j } : {}), ...d }; };

  /**
   * One entry. `data.text` is what one reads; the rest are its details. `job`: the time of the order it belongs to. `shy`: it does not open the Keychain by
   * itself (the app has started, and nothing else has happened). It returns at once and never throws.
   */
  function log(kind, data = {}, { job = 0, shy = false, when = 0 } = {}) {
    try {
      if (closed || !kept()) return false; const k = /^[a-z][a-z_]{1,19}$/.test(kind) ? kind : 'other'; wait.push({ t: when || now(), n: ++n, k, j: job, d: { ...data }, shy }); if (wait.length > MOST) wait.splice(0, wait.length - MOST);
      if (!timer) { timer = setTimeout(flush, every); if (timer.unref) timer.unref(); } return true;
    } catch (_) { return false; }
  }
  /** Words that must not stand anywhere in the log for the next quarter of an hour: the passwords of the job that runs. They are only in memory. */
  const know = (list) => { for (const s of list || []) if (typeof s === 'string' && s.length >= 3) known.set(s, now() + 900000); };

  /** The files of the log: [{ name, day, seen, size }], the oldest first. */
  async function look() {
    let names = []; try { names = await io.readdir(dir); } catch (_) {} const out = [];
    for (const name of names.sort()) { const m = FILE.exec(name); if (!m) { if (/\.log\.new$/.test(name)) await io.unlink(at(name)).catch(() => {}); continue; } let size = 0; try { size = (await io.stat(at(name))).size; } catch (_) { continue; } out.push({ name, day: m[1], seen: m[2] || '', size }); }
    files = out.length; bytes = out.reduce((s, f) => s + f.size, 0); return out;
  }
  const order = (a, b) => a.t - b.t || a.n - b.n;
  /** Covers what waits, and shows it on the page when that is open. */
  async function settle() {
    const breathe = pieces(); const hid = secrets(); const list = wait; wait = []; const fresh = [];
    for (const x of list) { try { fresh.push(x.shy ? Object.defineProperty(ripe(x, hid), 'shy', { value: true }) : ripe(x, hid)); } catch (_) {} await breathe(); }
    mem.push(...fresh); if (mem.length > MOST) mem.splice(0, mem.length - MOST);
    if (all && fresh.length) { const last = all[all.length - 1]; all.push(...fresh); if (last && order(last, fresh[0]) > 0) { all.sort(order); rev++; view = null; } }
  }
  const sealed = (list) => cipher.encrypt(JSON.stringify(list));
  async function write() {
    await settle(); if (!mem.length || !can()) return; if (files === null) await look(); if (!files && mem.every((e) => e.shy)) return;
    const groups = new Map(); for (const e of mem) { const d = dayOf(e.t); if (!groups.has(d)) groups.set(d, []); groups.get(d).push(e); }
    const done = new Set(); await io.mkdir(dir, { recursive: true, mode: 0o700 });
    try {
      for (const [day, list] of groups) for (let i = 0; i < list.length; i += BLOCK) {
        const part = list.slice(i, i + BLOCK); let line; try { line = sealed(part); } catch (_) { refused = true; return; } // the user said no: it stays in memory
        const name = `${day}.log`; const text = `${begun.has(name) ? '' : '\n'}${line}\n`; begun.delete(name); let size = 0; try { size = (await io.stat(at(name))).size; } catch (_) {}
        try { await io.appendFile(at(name), text, { mode: 0o600 }); } catch (e) { try { await io.truncate(at(name), size); } catch (_) {} throw e; } begun.add(name); // no half line stays behind; where one does, the next line begins on its own
        for (const e of part) done.add(e); bytes += text.length; files = Math.max(files, 1);
      }
      trouble = '';
    } finally { if (done.size) mem = mem.filter((e) => !done.has(e)); }
    if (bytes > limit) await trim(await look());
  }
  function flush() { clearTimeout(timer); timer = null; return inTurn(write).then(() => { if (mem.length && can() && !timer && !closed && trouble) { timer = setTimeout(flush, 30000); if (timer.unref) timer.unref(); } }); }

  /** The Keychain may say no: then nothing is asked again. A line that cannot be read while others can is a damaged one. */
  const opened = (line) => { try { const v = JSON.parse(cipher.decrypt(line)); if (Array.isArray(v)) return v.filter((e) => e && Number.isFinite(e.t) && typeof e.k === 'string'); } catch (_) {} return null; };
  const works = () => { try { return cipher.decrypt(cipher.encrypt('1')) === '1'; } catch (_) { return false; } };
  /** All entries of a file, line by line: `f(entries or null, line)`. false: the Keychain said no. */
  async function through(name, f) {
    const breathe = pieces(); const text = await io.readFile(at(name), 'utf8'); let good = false;
    for (let from = 0; from < text.length;) { let to = text.indexOf('\n', from); if (to < 0) to = text.length; const line = text.slice(from, to); from = to + 1; if (!line) continue; const list = opened(line); if (list) good = true; else if (!good && !works()) { refused = true; return false; } if (f(list, line) === false) break; await breathe(); }
    return true;
  }
  async function load() {
    if (!all) {
      const list = []; lost = 0; if (can()) for (const f of await look()) { try { if (!(await through(f.name, (entries) => { if (entries) for (const e of entries) list.push(e); else lost++; }))) break; } catch (e) { if (e.code !== 'ENOENT') { lost++; trouble = told(e); } } }
      list.push(...mem); let right = true; for (let i = 1; i < list.length && right; i++) right = order(list[i - 1], list[i]) <= 0; if (!right) list.sort(order); all = list; rev++; view = null; sums = null;
    }
    const cut = cutoff(); let old = 0; while (old < all.length && all[old].t < cut) old++; if (old) { all = all.slice(old); rev++; view = null; } // what is too old is never shown, also before it leaves the file
    clearTimeout(idle); idle = setTimeout(() => { all = null; view = null; sums = null; }, rest); if (idle.unref) idle.unref(); return all;
  }

  async function rewrite(f, entries, broken) {
    const lines = []; const breathe = pieces(); for (let i = 0; i < entries.length; i += BLOCK) { lines.push(sealed(entries.slice(i, i + BLOCK))); await breathe(); } lines.push(...broken);
    if (!lines.length) { await io.unlink(at(f.name)); return; } const tmp = at(`${f.name}.new`); try { await io.writeFile(tmp, `${lines.join('\n')}\n`, { mode: 0o600 }); await io.rename(tmp, at(f.name)); } catch (e) { await io.unlink(tmp).catch(() => {}); throw e; } begun.delete(f.name);
  }
  /** The oldest go first when it becomes too large: whole days, and of the last one the first lines. Nothing has to be opened for that. */
  async function trim(list) {
    let much = list.reduce((s, f) => s + f.size, 0); if (much <= limit) return; const want = limit * 0.9;
    for (const f of list) {
      if (much <= want) break; if (much - f.size >= want || f.size <= 0) { await io.unlink(at(f.name)); much -= f.size; continue; }
      const text = await io.readFile(at(f.name), 'utf8'); let from = 0; while (from < text.length && much > want) { const to = text.indexOf('\n', from); const next = to < 0 ? text.length : to + 1; much -= next - from; from = next; }
      const tmp = at(`${f.name}.new`); if (from >= text.length) await io.unlink(at(f.name)); else { await io.writeFile(tmp, text.slice(from), { mode: 0o600 }); await io.rename(tmp, at(f.name)); } begun.delete(f.name);
    }
    all = null; view = null; await look();
  }
  /** Takes out what is older than the user wants it kept, to the minute, and puts the small lines of a day that is over together. */
  async function clean() {
    if (!dir) return; const d = kept(); if (!d) { wait = []; await wipe(); return; } const cut = cutoff(d); const today = dayOf(now()); const old = mem.length; mem = mem.filter((e) => e.t >= cut); if (mem.length !== old) all = null;
    for (const f of await look()) {
      try {
        const ahead = f.day > today; let seen = f.seen;
        if (ahead && (!seen || seen > today)) { seen = today; await io.rename(at(f.name), at(`${f.day}~${seen}.log`)); begun.delete(f.name); f.name = `${f.day}~${seen}.log`; } const day = ahead ? seen : f.day;
        if (startOf(day) + DAY <= cut) { await io.unlink(at(f.name)); all = null; continue; } if (!can() || ahead) continue;
        const partly = startOf(day) < cut; const as = `${f.name} ${f.size}`; let small = false; if (!partly && f.day < today && f.size > 2000 && !neat.has(as)) { neat.add(as); const text = await io.readFile(at(f.name), 'utf8'); const lines = text.split('\n').filter(Boolean).length; small = lines > 50 && text.length / lines < 8000; } if (!partly && !small) continue;
        const stay = []; const broken = []; let out = 0; if (!(await through(f.name, (list, line) => { if (!list) { broken.push(line); return; } for (const e of list) if (e.t >= cut) stay.push(e); else out++; }))) continue; if (out || small) { await rewrite(f, stay, broken); if (out) all = null; }
      } catch (e) { trouble = told(e); }
    }
    await trim(await look());
  }
  async function wipe() { mem = []; all = null; view = null; sums = null; lost = 0; trouble = ''; begun.clear(); let names = []; try { names = await io.readdir(dir); } catch (_) {} for (const f of names) if (/\.log(?:\.new)?$/.test(f)) await io.unlink(at(f)); await io.rmdir(dir).catch(() => {}); files = 0; bytes = 0; }
  /** All of it goes now, with what waits to be written; what happens after this call is the first line of the new log. */
  const clear = () => { wait = []; return inTurn(async () => { await wipe(); return true; }).then((ok) => (ok ? { ok: true } : { ok: false, error: trouble })); };

  /** The lines of these jobs go, wherever they stand: `spans` [{ at, to }]. What was heard just before an order belongs to it. */
  const drop = (spans) => inTurn(async () => {
    const mine = (e) => spans.some((s) => (e.j ? e.j === s.at : e.t >= s.at - 15000 && e.t <= s.to)); await write(); mem = mem.filter((e) => !mine(e));
    if (can()) for (const f of await look()) { if (!spans.some((s) => startOf(f.day) - DAY <= s.to && startOf(f.day) + 2 * DAY >= s.at)) continue; const stay = []; const broken = []; let out = 0; if (!(await through(f.name, (list, line) => { if (!list) { broken.push(line); return; } for (const e of list) if (mine(e)) out++; else stay.push(e); }))) return false; if (out) await rewrite(f, stay, broken); }
    all = null; view = null; sums = null; rev++; return true;
  }).then((ok) => (ok ? { ok: true } : { ok: false, error: trouble || 'The log cannot be read.' }));

  const first = (list, t) => { let a = 0; let b = list.length; while (a < b) { const m = (a + b) >> 1; if (list[m].t < t) a = m + 1; else b = m; } return a; };
  /** The entries that fit: of a day, of a job, only what went wrong, or with these words. What was found is kept, and only new entries are looked at again. */
  async function fitting({ day = '', job = 0, errors = false, text = '' } = {}) {
    const list = await load(); const words = String(text || '').toLowerCase().normalize('NFC').split(/\s+/).filter(Boolean); if (!day && !job && !errors && !words.length) return list; const key = JSON.stringify([day, Number(job) || 0, !!errors, words]);
    if (!view || view.key !== key || view.rev !== rev) view = { key, rev, upto: 0, list: [] }; const v = view; const [from, to] = /^\d{4}-\d\d-\d\d$/.test(day) ? localDay(day) : [0, Infinity]; const breathe = pieces(); if (!v.upto && from) v.upto = first(list, from);
    for (; v.upto < list.length; v.upto++) { const e = list[v.upto]; if (v.upto % 256 === 0) { await breathe(); if (view !== v) return fitting({ day, job, errors, text }); } if (e.t < from || e.t >= to || (job && e.j !== Number(job)) || (errors && !isBad(e))) continue; if (words.length) { const has = asText(e).toLowerCase(); if (!words.every((w) => has.includes(w))) continue; } v.list.push(e); }
    return v.list;
  }
  /** The days and the jobs to choose from. */
  function choices(list, day) {
    if (sums && sums.rev === rev && sums.of === list.length && sums.day === day) return sums; const byDay = []; const jobs = []; let end = -Infinity; const [from, to] = day ? localDay(day) : [0, Infinity];
    for (const e of list) { if (e.t >= end) { const name = nameOf(e.t); byDay.push({ day: name, count: 0 }); end = localDay(name)[1]; } byDay[byDay.length - 1].count++; if (e.k === 'order' && e.t >= from && e.t < to) jobs.push({ id: e.j || e.t, at: e.t, text: String(e.text || '').slice(0, 90) }); }
    sums = { rev, of: list.length, day, days: byDay.reverse(), jobs: jobs.slice(-300).reverse() }; return sums;
  }
  /** For the page: `count` rows from the newest, `from` of them left out. `of`: how many there were when the user began to look, so that new ones push nothing away. */
  const page = ({ from = 0, count = 60, of = 0, seen = 0, ...f } = {}) => flush().then(() => inTurn(async () => {
    const list = await fitting(f); const whole = all || list; const c = choices(whole, /^\d{4}-\d\d-\d\d$/.test(f.day || '') ? f.day : ''); const total = list.length; const more = seen === rev && of && of <= total ? total - of : 0; const top = total - more - Math.max(0, Math.floor(from)); const rows = [];
    for (let i = top - 1; i >= 0 && rows.length < Math.min(400, count); i--) rows.push(inRow(list[i])); return { ok: true, rev, total, fresh: more, rows, days: c.days, jobs: c.jobs, lines: whole.length, oldest: whole.length ? whole[0].t : 0, ...status() };
  })).then((r) => r || { ok: false, error: trouble || 'The log cannot be read.' });
  const status = () => ({ keep: kept(), size: bytes, limit, sealed: can(), refused, trouble, unsaved: can() ? mem.filter((e) => !e.shy).length : 0, damaged: lost });
  /** What a shorter time would delete now. */
  const cuts = (d) => flush().then(() => inTurn(async () => { const list = await load(); const c = d ? first(list, cutoff(d)) : list.length; return { ok: true, count: c, all: list.length, before: d ? cutoff(d) : now(), oldest: list.length ? list[0].t : 0 }; })).then((r) => r || { ok: false, error: trouble });

  /** Writes the shown or the whole log into a file of the user's, the oldest line first: to be read, or one JSON object for each line. It is not encrypted. */
  async function save(file, { as = 'txt', ...f } = {}) {
    await flush(); const got = await inTurn(async () => (await fitting(f)).slice()); if (!got) return { ok: false, error: trouble || 'The log cannot be read.' }; let h = null; const breathe = pieces();
    try {
      h = await io.open(file, 'w', 0o600); if (as !== 'jsonl') await h.write(`The log of SwoopDive, ${got.length} lines, saved ${asLine.time(now())}. This file is not encrypted: whoever has it can read it.\nPasswords, codes, card numbers and keys that SwoopDive recognised are covered (${DOTS}). Look through it before you give it to somebody.\n\n`);
      let part = ''; for (let i = 0; i < got.length; i++) { part += `${as === 'jsonl' ? asLine.json(got[i]) : asLine.text(got[i])}\n`; if (part.length > 60000) { await h.write(part); part = ''; } if (i % 64 === 0) await breathe(); } if (part) await h.write(part); await h.close(); return { ok: true, lines: got.length };
    } catch (e) { if (h) { await h.close().catch(() => {}); await io.unlink(file).catch(() => {}); } return { ok: false, error: e && e.code === 'ENOSPC' ? 'It could not be saved: the disk is full.' : `It could not be saved: ${String((e && e.message) || e).slice(0, 160)}` }; }
  }
  /** The app has started: which version, whether that is a new one, and whether it was ended properly the last time. */
  function begin({ version = '', ...more } = {}) {
    log('app', { text: `SwoopDive ${version} started`.replace(/ +/g, ' '), did: 'start', version, ...more }, { shy: true });
    return inTurn(async () => {
      if (!can() || !kept()) return; const list = await look(); const f = list.filter((x) => !x.seen).pop(); if (!f) return; let start = null; let last = null; await through(f.name, (entries) => { for (const e of entries || []) { last = e; if (e.k === 'app' && e.did === 'start') start = e; } });
      if (last && !(last.k === 'app' && last.did === 'stop')) log('app', { text: 'The last time SwoopDive ended without being closed', did: 'broken', since: asLine.time(last.t) }, { shy: true }); if (start && start.version && version && start.version !== version) log('app', { text: `SwoopDive was updated from ${start.version} to ${version}`, did: 'update', version }, { shy: true });
    });
  }
  /** The app quits: what waits is written. */
  async function close(text = 'SwoopDive was closed') { if (closed) return; log('app', { text, did: 'stop' }, { shy: true }); closed = true; clearTimeout(timer); clearTimeout(idle); await inTurn(write); all = null; }
  return { log, know, begin, close, flush, page, cuts, save, clear, drop, clean: () => inTurn(clean), status, inTurn };
}
module.exports = { createRawLog, cover, DAYS, LIMIT, labelOf };
