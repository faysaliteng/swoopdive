'use strict';
/**
 * Job files (.akron) in the app: what the engine's src/own/share.js needs of SwoopDive. Free of any window; where to save and which file to open is asked by what is given in (`to`, `from`).
 * The page gets names and numbers of what is secret, never a value, and nothing here gives the saved password back.
 */
const { TIME } = require('../../src/plans'); const LIVE = { openai: 'OpenAI', gemini: 'Gemini' };

/** `o`: core, store, host (own-host.js), lock, vault, wallet, schedule, same(urlA, urlB), to({ name }), from(), platform, home, more, emit, log(text) */
function createJobFiles(o) {
  const { core, store, host, schedule } = o; const settings = () => store.settings(); const nameOf = (x) => core.services.nameOf(x.url) || x.url;
  const keys = {
    list() { const s = settings(); const info = store.keyInfo(); return [...Object.entries(LIVE).map(([id, name]) => ({ id, name, inUse: s.backend === id })), ...s.services.map((x) => ({ id: `service:${x.id}`, name: nameOf(x), inUse: s.backend === 'service' && s.service === x.id }))].filter((k) => info[k.id] && info[k.id].saved); },
    get(id) { const key = store.key(id); if (!key) return null; if (LIVE[id]) return { id, name: LIVE[id], key }; const x = settings().services.find((y) => `service:${y.id}` === id); return x ? { id: 'service', name: nameOf(x), key, url: x.url, model: x.model, format: x.format } : null; },
    has(k) { if (LIVE[k.id]) return store.key(k.id) ? k.id : ''; const x = settings().services.find((y) => k.url && o.same(k.url, y.url)); return x && store.key(`service:${x.id}`) ? `service:${x.id}` : ''; },
    /** A key goes only to the address it came with, and which AI works stays as it was chosen here. */
    put(k) {
      const key = String(k.key || '').trim(); if (!key) throw new Error('no key'); if (LIVE[k.id]) { store.setKey(k.id, key); return; } let u; try { u = new URL(k.url); } catch (_) { throw new Error('no address'); } if (!/^https?:$/.test(u.protocol) || !k.model) throw new Error('no address'); const list = settings().services; const was = list.find((y) => o.same(k.url, y.url)); if (!was && list.length >= 20) throw new Error('too many');
      const id = was ? was.id : `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`; if (!was) store.set({ services: [...list, { id, url: String(k.url), model: String(k.model), format: k.format === 'anthropic' ? 'anthropic' : 'openai', sees: true }] }); store.setKey(`service:${id}`, key);
    },
  };
  const when = (x) => Object.fromEntries(TIME.filter((k) => x && x[k] !== undefined).map((k) => [k, x[k]])); const plansOf = (name) => (schedule ? schedule.runs(name).filter((t) => t.when && t.state !== 'over').map((t) => when(t.when)) : []);
  /** A time that came in a file is written down, and off until the user turns it on. What the job asks for has to be answered by them, so such a time is not taken. */
  async function addPlan(id, x) {
    if (!schedule) return { ok: false, error: 'there are no plans here' }; const r = await host.op({ action: 'plan', id, x: when(x) }); if (!r.ok) return { ok: false, error: r.needs ? `it asks for ${r.needs.map((a) => `“${a.name}”`).join(', ')}, so press “Plan” and write what to take` : r.error }; const p = schedule.press({ action: 'pause', n: r.n }); if (p && p.ok) return { ok: true, n: r.n }; schedule.press({ action: 'delete', n: r.n }); return { ok: false, error: 'it could not be turned off' };
  }
  const share = core.createShare({ jobs: host.own, lock: o.lock, vault: o.vault, wallet: o.wallet, keys, plansOf, ...(schedule ? { addPlan } : {}), to: o.to || (async () => ({ none: true })), from: o.from || (async () => ({ none: true })), by: 'SwoopDive', home: o.home, platform: o.platform, more: o.more, emit: o.emit }); const log = o.log || (() => {});
  return {
    ops: {
      inside: (p) => share.inside(p), export: async (p = {}) => { const { path: _p, ...rest } = p; const r = await share.export(rest); if (r.ok) log(`${r.jobs === 1 ? 'A job was' : `${r.jobs} jobs were`} saved as a file`); return r; }, pick: () => share.pick(), look: (p) => share.look(p), unlock: (p) => share.unlock(p),
      accept: async (p) => { const r = await share.accept(p); if (r.ok) log(`${r.jobs === 1 ? 'A job was' : `${r.jobs} jobs were`} taken from a file`); return r; }, refuse: () => share.refuse(), password: (p) => share.password(p),
    },
    /** Opened from outside, by a double click on the file: the page shows it, and nothing more happens. */
    async open(paths) { const r = await share.look({ paths }); if (o.emit) o.emit(r.ok ? { kind: 'own_came', came: r.came, ...(r.bad ? { bad: r.bad } : {}) } : { kind: 'own_came', error: r.error }); return r; }, forget: () => share.forget(),
  };
}
module.exports = { createJobFiles };
