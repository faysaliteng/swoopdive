'use strict';
/**
 * app/lib/models.js for the app in Rust: the same list and the same questions, but Rust fetches, checks and unpacks (crates/speech/src/library.rs), so that no speech model goes through this page.
 * And one part more: the speech library itself is not in the app. As long as it is missing no model counts as there; its size is part of what the user is told, and it is fetched first.
 * `require('./speech')(require('…/app/lib/models.js'))` has the same exports.
 */
const bridge = require('./bridge'); const waits = new Map(); let nth = 0;
bridge.on('speech-get', (e) => { const w = waits.get(e.id); if (!w) return; if (!e.over) { w.step(e.part); return; } waits.delete(e.id); if (e.ok) w.ok(); else w.no(Object.assign(new Error(e.error), { stopped: !!e.stopped })); });

module.exports = (M) => ({
  ...M,
  createModels(o) {
    const { dir, models = M.MODELS, vad = M.VAD, who = M.WHO, spot = M.SPOT, talk = M.TALK, india = M.INDIA, host = M.HOST, library = '' } = o; const own = M.createModels(o); const all = { ...models, spot, talk, india }; let job = null; let queue = [];
    const ask = () => bridge.now('speech.library', { dir }).v; const size = ask().bytes || 0; let there = false; const has = () => there || (there = !!ask().has);
    const noVad = () => { const m = own.list()[0]; return !!m && m.bytes !== models[m.id].bytes; };
    const quit = (j) => { bridge.go('speech.get-stop', { id: j.at }).catch(() => {}); }; const stopped = () => Object.assign(new Error('The download was stopped.'), { stopped: true });
    /** One download at a time; who comes later waits in line, and may leave it, as in models.js. */
    const turn = async (id) => { if ((job && job.id === id) || queue.some((w) => w.id === id)) throw new Error('This download is running already.'); const mine = { id, part: 0, at: 0, stopped: false }; if (job) await new Promise((ok, no) => { queue.push({ id, mine, ok, no }); }); else job = mine; return mine; }; const next = () => { const w = queue.shift(); job = w ? w.mine : null; if (w) w.ok(); };
    /** Fetches one thing after the other; `step` gets a number from 0 to 1 over all of them. `what` says what is missing when it is this one's turn: the one before may have brought a part of it. */
    async function get(id, what, step) {
      const mine = await turn(id);
      try {
        const list = what(); const total = list.reduce((n, x) => n + x.bytes, 0) || 1; let done = 0;
        for (const x of list) {
          if (mine.stopped) throw stopped(); mine.at = ++nth; const at = (p) => { mine.part = (done + p * x.bytes) / total; step(mine.part); };
          await new Promise((ok, no) => { waits.set(mine.at, { ok, no, step: at }); bridge.go('speech.get', { ...x, id: mine.at }).then(() => { if (mine.stopped) quit(mine); }, (e) => { waits.delete(mine.at); no(e); }); }); done += x.bytes;
        }
      } finally { next(); }
    }
    const file = (x, to) => ({ url: (x.host || host) + x.file, bytes: x.bytes, sha256: x.sha256, to }); const engine = () => (has() ? [] : [{ what: 'library', bytes: size, ...(library ? { address: library } : {}) }]);
    const more = (m, there = has()) => (there ? m : { ...m, has: false, bytes: (m.has ? 0 : m.bytes) + size });
    return {
      ...own, has: (id) => own.has(id) && has(), hasWho: () => own.hasWho() && has(), list: () => { const h = has(); return own.list().map((m) => more(m, h)); }, talk: () => more(own.talk()), india: () => more(own.india()),
      busy: () => job && { id: job.id, part: job.part }, waits: () => queue.map((w) => w.id),
      stop: (id) => { for (const w of queue.filter((x) => !id || x.id === id)) { queue = queue.filter((x) => x !== w); w.no(stopped()); } if (job && (!id || job.id === id)) { job.stopped = true; quit(job); } },
      async get(id, step = () => {}) {
        const m = all[id]; if (!m) throw new Error('There is no such model.'); if (own.has(id) && has()) return;
        await get(id, () => { const list = engine(); if (!own.has(id)) { if (!m.alone && noVad()) list.push(file(vad, own.vadFile)); list.push({ ...file(m, own.home(id)), files: m.files }); } return list; }, step); if (!own.has(id) || !has()) throw new Error('The download is not the expected file: its maker may have changed it. Try the other speech model, or a newer SwoopDive.');
      },
      async getWho(step = () => {}) { if (own.hasWho() && has()) return; await get('who', () => [...engine(), ...(own.hasWho() ? [] : [file(who, own.whoFile)])], step); },
    };
  },
});
