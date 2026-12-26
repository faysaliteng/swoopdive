'use strict';
/** Journals of its own folder: lines of every age, broken ones, encrypted ones, a full one, an answer of the clock and of the setting that changes. */
const fs = require('fs'); const os = require('os'); const path = require('path');
module.exports = ({ pick, int, rnd, text }) => Array.from({ length: 400 }, (_, i) => {
  const DAY = 86400000; const T = 1.8e12; const shut = (t) => Buffer.from(t).toString('base64'); const s = { ttl: pick([undefined, 7, 1, 0, null, '3', 'x', -1, 0.5]), asked: rnd() < 0.3, cipher: pick([0, 0, 1, 2, 3]), maxBytes: pick([undefined, undefined, 200, 0]), rotated: rnd() < 0.3 };
  const old = Array.from({ length: int(0, 9) }, () => { const e = { at: T - int(-2, 12) * DAY, n: int(0, 99), said: text() }; const l = JSON.stringify(pick([e, e, e, { ...e, at: undefined, t: e.at }, { n: 1 }, null, 7, 'x'])); return pick([l, l, l, l, '', '{"at":', `enc:${shut(l)}`, 'enc:%%']); }); if (old.length) old.sort(() => rnd() - 0.7);
  const deeds = Array.from({ length: int(1, 8) }, () => pick([['append', { at: T, a: text(), b: [1, null], c: undefined }], ['append', { t: T, x: -0 }], ['append', undefined], ['tail', pick([undefined, 1, 0, 3, -2, 2.7, NaN, null, 100])], ['expire'], ['expire', false], ['later', int(0, 3) * 1800000], ['ttlDays']]));
  return { name: 'journal', run: async (m) => {
    const dir = path.join(os.homedir(), 'journals', `${process.pid}-${i}`); const file = path.join(dir, 'journal.jsonl'); for (const f of [file, `${file}.1`]) try { fs.unlinkSync(f); } catch (_) {} fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); if (old.length) fs.writeFileSync(file, `${old.join('\n')}\n`); if (s.rotated) fs.writeFileSync(`${file}.1`, `${old.join('\n')}\n`);
    let now = T; const said = []; const cipher = s.cipher === 0 ? null : s.cipher === 3 ? { encrypt: () => { throw new Error('refused'); } } : { encrypt: shut, ...(s.cipher === 1 ? { decrypt: (t) => { if (t.includes('%')) throw new Error('no'); return Buffer.from(t, 'base64').toString(); } } : {}) };
    const j = m.createJournal({ dir, now: () => now, cipher, ...(s.maxBytes === undefined ? {} : { maxBytes: s.maxBytes }), ...(s.ttl === undefined ? {} : { ttlDays: s.asked ? () => { said.push('asked'); return s.ttl; } : s.ttl }) }); const read = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch (e) { return e.code; } };
    for (const [k, a] of deeds) { if (k === 'later') now += a; else if (k === 'ttlDays') said.push(j.ttlDays); else { try { said.push([k, a === undefined && rnd.length === 9 ? j[k]() : j[k](a), read(file), read(`${file}.1`)]); } catch (e) { said.push([k, e.message]); } } }
    return { keys: Object.keys(j), file: path.basename(j.file), encrypted: j.encrypted, said, mode: fs.existsSync(file) ? (fs.statSync(file).mode & 0o777).toString(8) : '' };
  } };
});
