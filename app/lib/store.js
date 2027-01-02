'use strict';
/**
 * Settings, keys, saved jobs, history and memory of the app, in one folder that only the user can read.
 * settings.json holds nothing private. keys.bin, jobs.bin, memory.bin and skills.bin are written only through the cipher (the Keychain on
 * macOS, DPAPI on Windows); without one they stay in memory and are gone when the app quits. The cipher is not asked
 * for anything before there is something to read or to save, and what it could not read is never written over.
 */
const fs = require('fs'); const path = require('path'); const { nextOf } = require('./sessions');

const { VOICES, TONES } = require('./mouth'); const { voiceFor } = require('./name-voice'); const { MODELS } = require('./models'); const { LOOK, CHOICES, RANGE } = require('./look');
const DEFAULTS = { thinks: 'auto', backend: 'openai', models: { openai: '', gemini: '' }, services: [], service: '', plan: '', planModels: {}, approvals: 'task', sends: 'auto', payAsk: 'never', payLimit: 100, deleteAsk: 'never', stopFor: 3, mode: 'drive', yields: 'wait', speed: 'balanced', pointer: 'normal', shortcut: 'CommandOrControl+Shift+Space', pauseKey: 'CommandOrControl+Alt+Shift+Space', windowKey: '', openAtLogin: false, awake: 'job', history: true, historyDays: 2, logDays: 7, memory: true, knownStart: true, findSkills: true, planFast: false, talks: 'off', talkVoice: 'F5', talkSpeed: 1, talkTone: 'natural', captcha: false, hideManagers: true, systemQuestions: true, camera: true, voice: false, voiceModel: 'quick', voiceLanguage: '', talkLoud: 100, heard: '', answerLanguage: '', voiceWake: true, voiceAuto: true, voiceStay: false, voicePause: 2, nameFirst: true, micName: '', micHushed: '', micStays: [], micCare: 'self', micAgreed: false, voiceOnly: false, voiceUsual: 0, callName: 'SwoopDive', nameSpelled: [], ownWords: [], callTape: true, callTapeSay: true, callUsb: false, callAloud: true, voicePicked: false, welcomed: false, voiceAll: false, agreed: false, voiceAt: '', smallAt: '', shrinkAfter: 60, ...LOOK, updates: true };
/**
 * From the first day everything is allowed (the owner's decision of 26 December 2026), and the user can change it. Up to version 0.12.4 it asked before sending and above an amount: whoever has a
 * settings file from then in which that does not stand, or one that cannot be read, goes on being asked. Nothing turns "Ask first" into "Auto" but the user.
 */
const BEFORE = { sends: 'ask', payAsk: 'above' };
const LIVE = ['openai', 'gemini']; // the ones with live video; 'service' is one of the other AI services, the one whose id stands in `service`; 'plan' is another command-line program of this computer with the plan the user has there, the one that stands in `plan`; 'claude' is the Claude Code of this computer
const ALLOWED = { backend: [...LIVE, 'service', 'plan', 'claude'], approvals: ['task', 'ask'], mode: ['drive', 'background'], yields: ['wait', 'beside'], micCare: ['self', 'ask'], awake: ['job', 'open', 'off'], speed: ['deliberate', 'balanced', 'fast'], thinks: ['auto', 'low', 'medium', 'high'], pointer: ['calm', 'normal', 'quick'], historyDays: [1, 2, 7, 30, 90, 0], logDays: require('./raw-log').DAYS, sends: ['ask', 'auto'], payAsk: ['always', 'above', 'never'], deleteAsk: ['always', 'never'], stopFor: [3, 0], voicePause: [1, 2, 3, 5], shrinkAfter: [0, 10, 30, 60, 300, 900], talks: ['off', 'asked', 'always'], talkVoice: ['system', ...VOICES.map((v) => v.id)], talkSpeed: [0.8, 0.9, 1, 1.15, 1.3], talkLoud: [25, 50, 75, 100], talkTone: Object.keys(TONES), voiceModel: Object.keys(MODELS), voiceLanguage: require('./voice').LANGUAGES, heard: require('./voice').LANGUAGES, answerLanguage: require('./voice').LANGUAGES, ...CHOICES };
const PLANS = ['codex', 'grok', 'copilot', 'cursor', 'kimi', 'opencode'];
const HISTORY = 500; const DAY = 86400000; // historyDays: how long a job stays in the history, 0: until the user clears it
/** "Hey Minu", typed as the name, is Minu. Letters, digits, spaces and a hyphen; without at least two of them it is SwoopDive. */
const nameOf = (v) => { const n = String(v || '').normalize('NFC').replace(/[^\p{L}\p{M}\p{N}' -]+/gu, ' ').replace(/\s+/g, ' ').trim().replace(/^(?:hey|hei|hi|hallo|hello|ok|okay) (?=\S)/i, '').slice(0, 24).trim(); return (n.match(/\p{L}/gu) || []).length > 1 ? n : 'SwoopDive'; };

/** `shop`: the copy from the Microsoft Store. What can be set is the same there, the tick for CAPTCHAs included (off until the user sets it). */
function createStore({ dir, cipher = null, shop = false }) {
  const at = (f) => path.join(dir, f);
  /** Written whole or not at all; what the system says when it cannot be is said in words. */
  const write = (f, data, sure = false) => {
    const tmp = `${at(f)}.new`; try { fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); fs.writeFileSync(tmp, data, { mode: 0o600, ...(sure ? { flush: true } : {}) }); fs.renameSync(tmp, at(f)); } catch (e) {
      try { fs.rmSync(tmp, { force: true }); } catch (_) {} throw Object.assign(new Error(['ENOSPC', 'EDQUOT'].includes(e.code) ? 'This was not saved: there is no space left on this computer.' : ['EACCES', 'EPERM', 'EROFS'].includes(e.code) ? 'This was not saved: SwoopDive may not write into its own folder.' : `This was not saved (${e.code || 'unknown reason'}).`), { code: e.code });
    }
  };
  let refused = false; const unread = new Set();
  const readSealed = (f, none) => {
    if (!cipher || !fs.existsSync(at(f))) return none;
    try { return JSON.parse(cipher.decrypt(fs.readFileSync(at(f), 'utf8'))) || none; } catch (_) { unread.add(f); return none; }
  };
  const writeSealed = (f, v, sure = false) => {
    if (!cipher) return;
    let data; try { data = cipher.encrypt(JSON.stringify(v)); refused = false; } catch (_) { refused = true; return; } // the user said no: it stays in memory
    if (unread.delete(f)) { try { fs.renameSync(at(f), `${at(f)}.unread`); } catch (_) {} }
    write(f, data, sure);
  };
  const AWAY = { standby: 'standby.bin', watch: 'watch.bin', sounds: 'sounds.bin' }; const away = {}; let settings = { ...DEFAULTS }; let text = ''; let lost = false; try { text = fs.readFileSync(at('settings.json'), 'utf8'); } catch (_) {}
  try {
    const was = JSON.parse(text);
    // Up to version 0.7 there was room for one service.
    if (!Array.isArray(was.services) && was.serviceUrl && was.models && was.models.service) { was.services = [{ id: 'first', url: was.serviceUrl, model: was.models.service, format: 'openai', sees: true }]; was.service = 'first'; }
    // Up to version 0.9 standby ("Hey SwoopDive") was off at first. Whoever never turned the voice on never said no to it; with the voice on, no microphone opens by an update.
    if (was.voice !== true && !('captcha' in was)) delete was.voiceWake;
    // Up to version 0.10.0 there were two ticks for reading aloud. Whoever heard it answer goes on hearing it.
    if (!('talks' in was)) was.talks = was.speak ? 'always' : was.voice === true && was.voiceWhy !== false ? 'asked' : 'off';
    // Up to version 0.13.1 it stayed open for a while after every job, and took what people in the room said to each other. Now only its name counts then; whoever wants the other way turns it on.
    if (!('nameFirst' in was)) delete was.voiceStay;
    // The first page asks for a name. A file that knows nothing of it is from somebody who has used SwoopDive for long.
    if (!('welcomed' in was)) was.welcomed = true;
    // Up to version 0.12.4 two ticks said whether the bar stays, and whether the box is there beside a job.
    if (!('floats' in was) && was.boxStays === false) was.floats = 'none'; if (!('beside' in was) && was.box === false) was.beside = 'none';
    // Up to version 0.12.4 the bar turned invisible after three seconds, or stayed for good where that tick was taken away: there it goes on staying.
    if (!('shrinkAfter' in was) && was.barFades === false) was.shrinkAfter = 0;
    settings = clean({ ...DEFAULTS, ...BEFORE, ...was }, BEFORE); if (was.voicePicked === undefined && settings.talkVoice === VOICES[0].id) settings.talkVoice = voiceFor(settings.callName, settings.talkVoice, VOICES); // kept from a version in which the voice did not go with the name
  } catch (_) { if (text) { lost = true; settings = { ...DEFAULTS, ...BEFORE }; try { fs.renameSync(at('settings.json'), at('settings.json.unread')); } catch (_e) {} } } // a file that nobody can read is put aside, and the window says so
  let keys = readSealed('keys.bin', {}); if (keys.service) { const { service, ...rest } = keys; keys = { 'service:first': service, ...rest }; } let jobs = { saved: [], past: [], ...readSealed('jobs.bin', {}) }; let print = null; const theirVoice = (v) => (Array.isArray(v) && v.length > 60 && v.length < 1100 && v.every(Number.isFinite) ? v : null);

  const saved = (list) => { const was = jobs.saved; jobs.saved = list; try { writeSealed('jobs.bin', jobs); } catch (e) { jobs.saved = was; throw e; } };
  const recent = (list) => { const d = settings.historyDays; return d ? list.filter((j) => Date.now() - j.at < d * DAY) : list; };

  /** `kept`: what holds for the two switches where what stands there is no choice. */
  function clean(s, kept = DEFAULTS) {
    const out = {};
    for (const [k, d] of Object.entries(DEFAULTS)) {
      const v = s[k];
      if (k === 'models') out.models = Object.fromEntries(LIVE.map((b) => [b, String((v && v[b]) || '').trim().slice(0, 120)]));
      else if (k === 'services') out.services = (Array.isArray(v) ? v : []).filter((x) => x && /^[a-z0-9]{1,40}$/.test(x.id) && /^https?:\/\//.test(x.url) && x.model).slice(0, 20).map((x) => ({ id: x.id, url: String(x.url).slice(0, 400), model: String(x.model).trim().slice(0, 120), format: x.format === 'anthropic' ? 'anthropic' : 'openai', sees: x.sees !== false }));
      else if (k === 'plan') out.plan = PLANS.includes(v) ? v : ''; else if (k === 'planModels') out.planModels = Object.fromEntries(PLANS.filter((p) => v && v[p] && typeof v[p].id === 'string' && v[p].id).map((p) => [p, { id: v[p].id.trim().slice(0, 160), sees: v[p].sees !== false }]));
      else if (RANGE[k]) out[k] = typeof v === 'number' && v >= RANGE[k][0] && v <= RANGE[k][1] ? Math.round(v) : d;
      else if (k === 'voiceUsual') out.voiceUsual = typeof v === 'number' && v >= 0 && v <= 1 ? v : d; else if (k === 'payLimit') out.payLimit = typeof v === 'number' && v >= 0 && v <= 1e7 ? Math.round(v * 100) / 100 : d; else if (k === 'voiceAt' || k === 'smallAt') out[k] = /^-?\d{1,5},-?\d{1,5}$/.test(v) ? v : ''; else if (k === 'callName') out.callName = nameOf(v); else if (k === 'micHushed') out.micHushed = /^[a-z]{0,12}$/.test(v) ? v : ''; else if (k === 'micStays') out.micStays = (Array.isArray(v) ? v : []).filter((x) => typeof x === 'string' && /^(?:off|(?:muted|disabled) [^\u0000-\u001f]{0,160})$/.test(x)).slice(0, 12); else if (k === 'micName') out.micName = typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 160) : d; else if (k === 'ownWords') out.ownWords = require('./own-words').clean(v); else if (k === 'nameSpelled') out.nameSpelled = (Array.isArray(v) ? v : []).filter((x) => typeof x === 'string' && x && x.length < 41).slice(0, 12);
      else out[k] = typeof v !== typeof d || (ALLOWED[k] && !ALLOWED[k].includes(v)) ? (k in BEFORE ? kept[k] : d) : v;
    }
    if (!out.services.some((x) => x.id === out.service)) out.service = '';
    return out;
  }
  const keyed = (b) => LIVE.includes(b) || /^service:[a-z0-9]{1,40}$/.test(b);
  return {
    settings: () => ({ ...settings, models: { ...settings.models }, services: settings.services.map((x) => ({ ...x })) }),
    /** What the settings would be with these, checked like them, and not kept: while a slider moves. */
    check: (patch) => clean({ ...settings, ...patch }, settings),
    set(patch) { if (patch && patch.callName !== undefined && !patch.nameSpelled && nameOf(patch.callName) !== settings.callName) patch = { ...patch, nameSpelled: [] }; if (patch && patch.talkVoice !== undefined && patch.voicePicked === undefined) patch = { ...patch, voicePicked: patch.talkVoice !== 'system' }; else if (patch && patch.callName !== undefined && patch.talkVoice === undefined && !settings.voicePicked && settings.talkVoice !== 'system') patch = { ...patch, talkVoice: voiceFor(nameOf(patch.callName), settings.talkVoice, VOICES), voicePicked: false }; const next = clean({ ...settings, ...patch, models: { ...settings.models, ...((patch && patch.models) || {}) } }, settings); write('settings.json', `${JSON.stringify(next, null, 2)}\n`, true); settings = next; return this.settings(); }, // what could not be saved does not count until the next start only
    /** The file with the settings could not be read at the start: everything is as on the first day. */
    get lost() { return lost; },
    /** Only for the engine; the window gets `keyInfo`. */
    key: (backend) => String(keys[backend] || ''),
    setKey(backend, key) { if (!keyed(backend)) throw new Error('unknown provider'); const next = { ...keys, [backend]: String(key).trim() }; writeSealed('keys.bin', next); keys = next; },
    removeKey(backend) { keys = { ...keys }; delete keys[backend]; if (Object.keys(keys).length) writeSealed('keys.bin', keys); else if (!unread.has('keys.bin')) fs.rmSync(at('keys.bin'), { force: true }); },
    keyInfo: () => Object.fromEntries([...LIVE, ...settings.services.map((x) => `service:${x.id}`)].map((b) => [b, keys[b] ? { saved: true, end: keys[b].slice(-4) } : { saved: false }])),
    get sealed() { return !!cipher && !refused; },
    jobs: () => ({ saved: jobs.saved.slice(), past: recent(jobs.past) }),
    /** What is older than the user wants it kept is taken out of the file too. */
    prune() { const left = recent(jobs.past); if (left.length === jobs.past.length) return 0; const n = jobs.past.length - left.length; jobs.past = left; writeSealed('jobs.bin', jobs); return n; },
    save(job) { const name = String(job.name || job.task).trim().slice(0, 80); const same = jobs.saved.find((j) => j.task === String(job.task).trim().slice(0, 4000) && j.app === String(job.app || '').trim().slice(0, 80)); if (same) return same; /* the same job pressed twice is one */ saved([{ id: `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, name, task: String(job.task).trim().slice(0, 4000), app: String(job.app || '').trim().slice(0, 80) }, ...jobs.saved].slice(0, 100)); return jobs.saved[0]; },
    unsave(id) { saved(jobs.saved.filter((j) => j.id !== id)); },
    past(entry) { if (!settings.history) return; /* the text that a job left open is kept with the newest job only */ jobs.past = recent([{ ...entry, s: nextOf(jobs.past, entry.at, jobs.begun) }, ...jobs.past.map(({ left, ...j }) => j)]).slice(0, HISTORY); writeSealed('jobs.bin', jobs); },
    /** From here on a new session: when the last one was begun by a word, and the word itself. */
    get begun() { return jobs.begun || 0; },
    begin(at) { jobs.begun = at; if (settings.history) writeSealed('jobs.bin', jobs); },
    unpast(at) { const n = jobs.past.length; const gone = new Set([at].flat()); jobs.past = jobs.past.filter((j) => !gone.has(j.at)); if (jobs.past.length !== n) writeSealed('jobs.bin', jobs); return jobs.past.length !== n; },
    /** The user's voice as a row of numbers: encrypted, on this computer only, gone when they say so. */
    voice: () => { if (!print) print = theirVoice(readSealed('voice.bin', null)); return print; },
    setVoice(v) { print = theirVoice(v); if (print) writeSealed('voice.bin', print); else fs.rmSync(at('voice.bin'), { force: true }); },
    /** What is dealt with already in jobs over many things; it goes with the history. */
    marks: { read: () => (settings.history ? jobs.marks || [] : null), write: (all) => { if (!settings.history) return; jobs.marks = all; writeSealed('jobs.bin', jobs); } },
    forget() { jobs.past = []; jobs.marks = []; writeSealed('jobs.bin', jobs); },
    /** What it has learned stands in a file of its own: it stays when the history goes. Up to 0.10.0 the ways that worked were part of the history; they come along once. */
    memory: { read: () => readSealed('memory.bin', null) || { ways: jobs.past.filter((j) => j.way && j.status === 'done').map(({ task, app, way, at: t, ms }) => ({ task, app, way, at: t, ms })) }, write: (all) => { if (all.facts.length || all.ways.length || all.own || (all.plays && all.plays.length)) writeSealed('memory.bin', all); else { unread.delete('memory.bin'); fs.rmSync(at('memory.bin'), { force: true }); } } },
    /** The user's own words on how they want things done. */
    skills: { read: () => readSealed('skills.bin', null), write: (all) => { if (all.skills.length) writeSealed('skills.bin', all); else { unread.delete('skills.bin'); fs.rmSync(at('skills.bin'), { force: true }); } } },
    /** What the user has set up for the time when they cannot answer, with names, addresses and the words that are ready to be said: encrypted, or not kept at all. */
    /** The plans of the user (schedule.js), sealed like the memory: whom they write to, what, and when. */
    /** The jobs without an AI. When they cannot be written the user hears it at once: nothing of theirs is lost quietly. */
    own: { read: () => readSealed('own.bin', null), write: (all) => { if (all) { writeSealed('own.bin', all, true); if (refused && fs.existsSync(at('own.bin'))) throw new Error('The keychain did not let it be saved.'); } else { unread.delete('own.bin'); fs.rmSync(at('own.bin'), { force: true }); } } },
    schedule: { lost: () => [['schedule.bin', 'your planned jobs'], ['watch.bin', 'the emergency mode'], ['standby.bin', 'standby']].filter(([f]) => unread.has(f)).map(([, name]) => name), read: () => readSealed('schedule.bin', null), write: (all) => { if (all) { writeSealed('schedule.bin', all, true); if (refused && fs.existsSync(at('schedule.bin'))) throw new Error('the keychain did not let it'); } else { unread.delete('schedule.bin'); fs.rmSync(at('schedule.bin'), { force: true }); } } },
    absent: { read: (k) => (away[k] === undefined ? (away[k] = readSealed(AWAY[k], null)) : away[k]), write: (k, v) => { away[k] = v; if (v) writeSealed(AWAY[k], v); else { unread.delete(AWAY[k]); fs.rmSync(at(AWAY[k]), { force: true }); } }, clear: () => { for (const k of Object.keys(AWAY)) { away[k] = null; unread.delete(AWAY[k]); fs.rmSync(at(AWAY[k]), { force: true }); } } },
    /** Every setting as on the first day. The AI that was set up stays, with its key, unless `all`: then keys, jobs, history and voice go as well. The caller clears the memory and the skills. */
    reset({ all = false } = {}) {
      const ai = all ? {} : Object.fromEntries(['backend', 'models', 'services', 'service', 'plan', 'planModels', 'agreed', 'welcomed', 'voiceAll'].map((k) => [k, settings[k]]));
      const next = clean({ ...DEFAULTS, ...ai }); write('settings.json', `${JSON.stringify(next, null, 2)}\n`, true); settings = next;
      if (all) { keys = {}; jobs = { saved: [], past: [] }; print = null; for (const f of ['keys.bin', 'jobs.bin', 'voice.bin', 'own.bin']) { unread.delete(f); fs.rmSync(at(f), { force: true }); } for (const f of fs.readdirSync(dir)) if (/^[a-z]+\.(?:bin|json)\.(?:unread|new)$/.test(f)) fs.rmSync(at(f), { force: true }); lost = false; } // what was put aside because nobody could read it goes too
      return this.settings();
    },
  };
}
module.exports = { createStore, DEFAULTS, nameOf };
