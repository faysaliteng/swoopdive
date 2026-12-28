'use strict';
/**
 * The user's own commands: "movie time" stands for "open YouTube in full screen", "chup" for "stop". What is said is looked up here first, and what
 * stands behind it is done as if they had said that. They are written in the settings, or made by voice: "when I say movie time, open YouTube".
 */
const { flat, isStop, paceOf } = require('./words');
const MOST = 100; const one = (s, n) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n); const plain = (s) => flat(s).replace(/^(?:please|bitte|now) | (?:please|bitte|now)$/g, '');
const clean = (l) => { const seen = new Set(); return (Array.isArray(l) ? l : []).filter((x) => x && typeof x.say === 'string' && typeof x.does === 'string').map((x) => ({ say: one(x.say, 80), does: one(x.does, 1000) })).filter((x) => { const k = plain(x.say); if (k.length < 2 || !x.does || seen.has(k)) return false; seen.add(k); return true; }).slice(0, MOST); };
const Q = '["“”„«»\']?'; const re = (s) => new RegExp(`^${s}$`, 'iu');
const MAKES = [
  re(`(?:from now on,? )?when(?:ever)? i (?:say|tell you) ${Q}(.{2,80}?)${Q}(?:, | (?:then|please|do|you should|you must) )(?:then |please |do |you should |you must )*(.{2,1000}?)`),
  re(`(?:ab jetzt,? )?(?:immer )?wenn ich ${Q}(.{2,80}?)${Q} sage,? (?:dann |bitte )*(.{2,1000}?)`), re(`quand je dis ${Q}(.{2,80}?)${Q}, (?:alors )?(.{2,1000}?)`), re(`cuando (?:yo )?diga ${Q}(.{2,80}?)${Q}, (?:entonces )?(.{2,1000}?)`), re(`quando eu disser ${Q}(.{2,80}?)${Q}, (?:então )?(.{2,1000}?)`), re(`quando dico ${Q}(.{2,80}?)${Q}, (?:allora )?(.{2,1000}?)`),
  re(`(?:आप )?जब मैं ${Q}(.{2,80}?)${Q} (?:बोलूं|बोलूँ|कहूं|कहूँ),? (?:तो |तब )?(.{2,1000}?)`), re(`(?:আমি )?(?:যখন )?(?:আমি )?${Q}(.{2,80}?)${Q} (?:বললে|বলব|বলবো),? (?:তখন |তুমি )*(.{2,1000}?)`),
];
/** "When I say hello, the app crashes" tells something and orders nothing. */
const TELLS = /^(?:it|he|she|they|we|you|i|the|a|an|my|your|his|her|its|our|their|this|that|these|those|there|nobody|nothing|everybody|everyone|everything|somebody|someone|people|es|er|sie|wir|ihr|ich|die|der|das|ein|eine|mein|dein|niemand|nichts|alle|alles|il|elle|on|el|ella)(?= |$)/iu; const EVER = /^(?:from now on|whenever|ab jetzt|immer)(?=[ ,])/iu;
const DROPS = [re(`(?:delete|remove|forget) (?:my |the )?(?:own )?command ${Q}(.{2,80}?)${Q}`), re(`(?:lösche?|vergiss) (?:meinen |den )?befehl ${Q}(.{2,80}?)${Q}`)];
/** @param {{ get: () => object[], set: (l: object[]) => void, taken?: (say: string) => string }} o  `taken`: why these words cannot be used, or '' */
function createOwnWords({ get, set, taken = () => '' }) {
  const list = () => clean(get()); const find = (text) => { const t = plain(text); return (t && list().find((x) => plain(x.say) === t)) || null; };
  function put({ say, does, was = '' } = {}) {
    const x = { say: one(say, 80).replace(/[.!?…]+$/, ''), does: one(does, 1000) }; const k = plain(x.say); if (k.length < 2) return { ok: false, field: 'say', error: 'Write what you want to say.' }; if (!x.does) return { ok: false, field: 'does', error: 'Write what SwoopDive is to do then.' };
    if (isStop(x.say)) return { ok: false, field: 'say', error: `“${x.say}” always stops a job. Take other words.` }; if (plain(x.does) === k) return { ok: false, field: 'does', error: 'That is the same twice.' };
    const l = list(); const at = was ? l.findIndex((y) => plain(y.say) === plain(was)) : l.findIndex((y) => plain(y.say) === k); if (l.some((y, i) => i !== at && plain(y.say) === k)) return { ok: false, field: 'say', error: `“${x.say}” is one of your commands already.` }; const why = taken(x.say); if (why) return { ok: false, field: 'say', error: why };
    if (at < 0 && l.length >= MOST) return { ok: false, error: `You have ${MOST} commands. Delete one first.` }; if (at < 0) l.push(x); else l[at] = x; set(l); return { ok: true, ...x };
  }
  function drop(say) { const l = list(); const k = plain(say); const n = l.filter((x) => plain(x.say) !== k); if (n.length === l.length) return { ok: false, error: `“${one(say, 80)}” is none of your commands.` }; set(n); return { ok: true }; }
  return {
    list, find, put, drop,
    /** What stands behind these words; one command may lead to another one, but never round in a circle. */
    does(text) { let t = String(text || ''); for (let i = 0; i < 4; i++) { const x = find(t); if (!x) break; t = x.does; } return t; },
    /** A sentence that makes or deletes one. null: it is none. */
    said(text, { busy = false } = {}) {
      const t = one(text, 1200).replace(/[.!]+$/, ''); if (busy && !EVER.test(t)) return null; // in the middle of a job "when I say go, press Send" belongs to that job
      for (const r of DROPS) { const m = r.exec(t); if (m && find(m[1])) { drop(m[1]); return { ok: true, did: 'setting', why: `The command “${m[1]}” is gone.` }; } }
      for (const r of MAKES) { const m = r.exec(t); if (!m || TELLS.test(m[2]) || m[1].split(' ').length > 8) continue; const x = put({ say: m[1], does: m[2] }); return x.ok ? { ok: true, did: 'setting', why: `When you say “${x.say}”, I do this: ${x.does}` } : { ok: false, did: 'setting', error: x.error }; }
      return null;
    },
    /** The own words that mean a stop or another pace: the ear has to know them, because nobody calls the name then. */
    short() { const l = list(); return { stop: l.filter((x) => isStop(this.does(x.say))).map((x) => flat(x.say)), pace: l.filter((x) => paceOf(this.does(x.say))).map((x) => flat(x.say)) }; },
    op({ action, say, does, was } = {}) { return action === 'put' ? put({ say, does, was }) : action === 'drop' ? drop(say) : { ok: true, list: list() }; },
  };
}
module.exports = { createOwnWords, clean, MOST };
