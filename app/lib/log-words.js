'use strict';
/** The words of the raw log: what an entry is called, how it reads on the page and in a file, and what of the app's events belongs into it. */
const LABELS = { app: 'App', order: 'Order', skill: 'Skill', words: 'You', step: 'Step', refused: 'Held back', question: 'Question', answer: 'Answer', notice: 'Notice', pause: 'Pause', say: 'SwoopDive', ai: 'AI', end: 'End', error: 'Error', check: 'Check', voice: 'Voice', helper: 'Helper', facts: 'Fact check', memory: 'Memory', settings: 'Settings', standby: 'Standby', emergency: 'Emergency', schedule: 'Schedule', other: 'Other' };
const labelOf = (k) => LABELS[k] || k.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
const isBad = (e) => e.ok === false || e.k === 'error' || e.k === 'refused';
const NAMES = { ms: 'took', why: 'reason', rule: 'rule', ai: 'AI', model: 'model', tokens: 'tokens', actions: 'steps', status: 'result', code: 'code', place: 'place', step: 'step', where: 'where', who: 'who', files: 'files', app: 'app', system: 'system', since: 'since', round: 'round', from: 'asked from', rounds: 'answers of the AI', later: 'waited for the AI' };
const SAID = { done: 'done', stopped: 'stopped', failed: 'not done', denied: 'not allowed', handover: 'left to the user', asked: 'it has a question', max_turns: 'out of time' };
const num = (n) => Math.round(Number(n) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const took = (ms) => (ms < 1000 ? `${Math.round(ms)} ms` : ms < 90000 ? `${(ms / 1000).toFixed(1)} s` : ms < 5400000 ? `${Math.round(ms / 60000)} min` : `${(ms / 3600000).toFixed(1)} h`);
const tokens = (u) => [`${num(u.in)} read${u.cached ? ` (${num(u.cached)} of them from the service's cache)` : ''}`, `${num(u.out)} written`].join(', ');
const flat = (v) => (Array.isArray(v) ? v.map(flat).filter(Boolean).join(', ') : v && typeof v === 'object' ? Object.entries(v).map(([k, x]) => `${k} ${flat(x)}`).join(', ') : v === true ? 'yes' : v === false ? 'no' : typeof v === 'number' ? num(v) : String(v == null ? '' : v));
const valueOf = (k, v) => ((k === 'ms' || k === 'later') && typeof v === 'number' ? took(v) : k === 'tokens' && v && typeof v === 'object' ? tokens(v) : k === 'status' ? SAID[v] || String(v) : flat(v));
const HIDDEN = new Set(['t', 'n', 'k', 'j', 'text', 'ok', 'did']);
/** The details of an entry behind its words: [[name, value]]. */
const more = (e) => Object.entries(e).filter(([k, v]) => !HIDDEN.has(k) && v !== undefined && v !== '' && !(Array.isArray(v) && !v.length)).map(([k, v]) => [NAMES[k] || k, valueOf(k, v)]);
const textOf = (e) => (e.text ? String(e.text) : more(e).map(([k, v]) => `${k}: ${v}`).join(', ') || labelOf(e.k));
/** Everything a search looks through. */
const asText = (e) => { let t = `${labelOf(e.k)} ${e.text || ''}`; for (const k in e) if (!HIDDEN.has(k)) { const v = e[k]; t += ` ${typeof v === 'string' ? v : valueOf(k, v)}`; } return t.normalize('NFC'); };
const inRow = (e) => ({ id: `${e.t}.${e.n}`, t: e.t, kind: e.k, label: labelOf(e.k), bad: isBad(e), job: e.j || 0, text: textOf(e), more: more(e) });
const two = (n, w = 2) => String(n).padStart(w, '0');
const zone = (d) => { const m = -d.getTimezoneOffset(); return `${m < 0 ? '-' : '+'}${two(Math.floor(Math.abs(m) / 60))}:${two(Math.abs(m) % 60)}`; };
const time = (t, sep = ' ') => { const d = new Date(t); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}${sep}${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}.${two(d.getMilliseconds(), 3)}`; };
const asLine = {
  time, text: (e) => { const m = more(e); return `${time(e.t)}  ${isBad(e) ? '!' : ' '} ${labelOf(e.k).padEnd(10)}  ${textOf(e)}${e.text && m.length ? `  [${m.map(([k, v]) => `${k}: ${v}`).join('; ')}]` : ''}`; },
  json: (e) => { const { t, n: _n, k, j, ...d } = e; return JSON.stringify({ time: `${time(t, 'T')}${zone(new Date(t))}`, kind: k, ...(j ? { job: j } : {}), ...d }); },
};

/** What a setting is called in the log; its value stands behind it. */
const SETTINGS = { approvals: 'Before a risky step', sends: 'Sending and buying', payAsk: 'Paying', payLimit: 'Wait above this amount', deleteAsk: 'Deleting', stopFor: 'Seconds to stop it', asksAt: 'Questions show', mode: 'Way of working', yields: 'While you use the computer', speed: 'Speed', pointer: 'Speed of the mouse', knownStart: 'Known jobs start at once', findSkills: 'Look for missing skills on the internet', hideManagers: 'Hide password managers from the AI', systemQuestions: 'Answer what the computer itself asks', planFast: 'Quicker answers from ChatGPT', history: 'History', historyDays: 'Days in the history', logDays: 'Days in the log', memory: 'Memory', openAtLogin: 'Open when the computer starts', updates: 'Look for a new version once a day', awake: 'Keep the computer awake', voice: 'Voice', voiceWake: 'Always on standby for its name', voiceOnly: 'Answer only to my voice', callName: 'Its name', talks: 'Talks back', floats: 'What floats on the screen', beside: 'While it works', boxSide: 'Side of the box', shrinkAfter: 'Shrinks to a small button after seconds', barSize: 'Size of the bar in percent', barSeen: 'Opacity of the bar in percent', boxWide: 'Width of the box', boxShows: 'What the box shows', theme: 'Theme', design: 'Design', agreed: 'An AI may see the screen', shortcut: 'Shortcut', pauseKey: 'Shortcut for the pause', windowKey: 'Shortcut for the window', backend: 'AI' };
const setting = (p) => Object.entries(p || {}).filter(([, v]) => v !== undefined).map(([k, v]) => `${SETTINGS[k] || k}: ${v && typeof v === 'object' ? Object.entries(v).map(([a, b]) => `${a} ${b || 'the usual one'}`).join(', ') : v === true ? 'on' : v === false ? 'off' : v === '' ? 'none' : v}`).join(', ');
const SKILLS = { put: 'A skill was written or changed', accept: 'A skill from a file was looked at and added', refuse: 'A skill from a file was not added', turn: 'A skill was turned on or off', mails: 'What a skill from a file may write to was changed', drop: 'A skill was deleted', clear: 'All skills were deleted' };
const WALLET = { saveCard: 'A card was put into the wallet or changed', saveAddress: 'An address was put into the wallet or changed', remove: 'Something was deleted from the wallet', first: 'Another card is the first one now', clear: 'Everything in the wallet was deleted' };
const OWN = { save: 'A job of the user was written or changed', copy: 'A job of the user was copied', remove: 'A job of the user was deleted', back: 'Files were put back where they were', unpractise: 'The folder of the examples went to the bin', record: 'Recording a job began', recordStop: 'Recording a job ended', accept: 'Jobs from a file were taken in', refuse: 'Jobs from a file were not taken in', export: 'Jobs were written into a file', plan: 'A job of the user was planned', keep: 'The steps of a job were kept, to be done without an AI', repair: 'An AI proposed other steps for a job', password: 'The password for job files was set, changed or removed' };
/** What the user did in the window: [kind, data], or null when it says nothing. A key is never among it. */
const CALLS = {
  set: (p) => ['settings', { text: setting(p) }], saveKey: (p, r) => ['settings', { text: `A key was saved, and its AI is in use: ${r.backend || p.backend || ''}`, model: r.model }], removeKey: (p) => ['settings', { text: `A key was removed: ${p.backend || ''}` }],
  saveService: (p, r) => ['settings', { text: `An AI service was set up and is in use: ${r.name || ''}`, model: r.model, ms: r.ms }], useService: () => ['settings', { text: 'Another AI service does the jobs from now on' }], removeService: () => ['settings', { text: 'An AI service and its key were removed' }], usePlan: (p, r) => ['settings', { text: `${r.name || 'Another program'} does the jobs from now on`, ms: r.ms }],
  connect: () => ['settings', { text: 'SwoopDive was added to Claude Desktop' }], disconnect: () => ['settings', { text: 'SwoopDive was taken out of Claude Desktop' }], access: (p) => ['settings', { text: `The settings of the system were opened: ${p.id || ''}` }],
  forget: () => ['settings', { text: 'The history was cleared' }], unpast: () => ['settings', { text: 'A job was taken out of the history' }], session: (p) => ['settings', { text: p.action === 'drop' ? 'A session was taken out of the history' : 'A new session began' }], reset: (p) => (p.all ? null : ['settings', { text: 'All settings are as on the first day' }]), save: () => ['settings', { text: 'A job was saved' }], unsave: () => ['settings', { text: 'A saved job was removed' }],
  memory: (p) => (p.action ? ['memory', { text: p.action === 'add' ? 'Something was remembered' : p.action === 'drop' ? 'Something was forgotten' : 'The memory was cleared' }] : null), unnote: () => ['memory', { text: 'What was noted from the correction was forgotten' }],
  wallet: (p) => (Object.hasOwn(WALLET, p.action || '') ? ['settings', { text: WALLET[p.action] }] : null), // never what is in it
  own: (p, r) => (Object.hasOwn(OWN, p.action || '') && !r.needs ? ['settings', { text: OWN[p.action] }] : null), // which steps stand in it is not said here
  skills: (p) => (Object.hasOwn(SKILLS, p.action || '') ? ['skill', { text: SKILLS[p.action] }] : null),
};
/** Asked by the page itself all the time: these say nothing about what was done. */
const SILENT = new Set(['ai', 'log', 'logCuts', 'state', 'whose', 'serviceModels', 'planModels', 'findLocal']);
function fromCall(op, p, r) {
  if (SILENT.has(op)) return []; if (op === 'check' && Array.isArray(r)) return r.map((x) => ['check', { text: x.name, ok: !!x.ok || !!x.soft, why: x.note, ms: x.ms }]);
  if (op === 'own' && r && r.ok === false && ['read', 'tryStep', 'run', 'tryAll', 'example', 'goOn'].includes((p || {}).action)) return []; // the job itself says it
  if (r && r.ok === false) return r.error ? [['error', { text: r.error, step: op }]] : []; const f = Object.hasOwn(CALLS, op) ? CALLS[op](p || {}, r || {}) : null; return f ? [f] : [];
}

const HEARD = { run: 'an order', steer: 'a word to the running job', stop: '“stop”', bye: 'a goodbye', nothing: 'nothing to do', rest: '“pause”', goon: '“go on”', memory: 'something about the memory', session: 'a word about the session', everyday: 'a small question', text: 'words that wait in the bar', facts: 'a word about the fact check', ai: 'a word about the AI in use' };
/** What a line in the emergency mode's own list says. */
const WATCH = {
  question: () => ['It asked “Are you OK?”'], warning: () => ['The loud warning began'], asked: () => ['The user asked for help'], back: () => ['The user is back'], locked: () => ['The screen was locked'], unlocked: () => ['The screen was unlocked'], over: () => ['Everybody on the list was tried'],
  answer: (x) => [x.help ? 'The user answered that they need help' : 'The user answered'], gap: (x) => [x.closed ? 'It goes on after SwoopDive was closed' : 'It goes on after the computer slept'], call: (x) => [`${x.ok ? 'Called' : 'Could not call'} ${x.who}`, x.ok], message: (x) => [`${x.ok ? 'Wrote to' : 'Could not write to'} ${x.who}`, x.ok], failed: (x) => ['Something is missing', false],
};
/**
 * The app's own events, one after the other: `heard(event)`. `note(kind, data)` writes; `told(words)` gives words as the history keeps them, or a sentence in their place when none is kept.
 * What somebody said to other people, what others wrote and whatever was not meant for SwoopDive is not among it.
 */
function createHeard({ note, told = (t) => t, now = Date.now }) {
  const since = now(); const known = new WeakSet(); let watch = ''; let held = false;
  const EVENTS = {
    switched: (e) => note('ai', { text: e.text || 'The AI takes the job over', ai: e.by }), say: (e) => note('say', { text: told(e.text) }), rests: (e) => note('pause', { text: e.on ? 'The user paused the job' : 'The job goes on' }),
    confirm_pill: (e) => note('notice', { text: e.reason, ms: e.ms }), system_asks: (e) => note('notice', { text: e.reason }), your_turn: (e) => note('question', { text: `The user's turn: ${told(e.what)}` }),
    paused: (e) => { if (e.still) return; held = true; note('pause', { text: `SwoopDive waits: ${e.writing ? 'the user is writing to it' : e.reason || 'the user is busy'}` }); }, resumed: () => { if (held) note('pause', { text: 'SwoopDive goes on' }); held = false; },
    memory: (e) => { if (!e.noted) note('memory', { text: 'The memory was changed by a word of the user' }); }, noted: (e) => note('memory', { text: `Noted from a correction: ${told(e.text)}` }),
    skills: (e) => (e.window ? null : 'seek' in e ? note('skill', { text: `Looked on the internet for “${told(e.seek)}”: ${e.found ? `“${told(e.found)}”` : 'nothing that fits'}`, ...(e.where ? { where: told(e.where) } : {}) }) : note('skill', { text: e.use ? `It works by the skill “${told(e.use)}”` : 'The skills were changed by a word of the user', ...(e.from === 'file' ? { where: 'from a file' } : e.from === 'online' ? { where: 'from the internet' } : {}) })),
    facts: (e) => { if (e.failed) note('facts', { text: 'The fact check could not begin', ok: false, why: e.failed }); else if (e.starts) note('facts', { text: 'The fact check began' }); else if (e.over) note('facts', { text: told(e.message) }); },
    voiceless: (e) => note('voice', { text: e.text, ok: false }), voice: (e) => { if (e.error) note('voice', { text: e.error, ok: false }); },
    voice_did: (e) => { const bad = e.error || (e.ok === false && e.did !== 'nothing'); note('voice', { text: `It heard ${HEARD[e.did] || 'something'}`, ...(bad ? { ok: false, why: e.error || e.why } : {}) }); },
    voice_get: (e) => { if (e.ended && (e.error || e.ok)) note('voice', { text: e.error ? 'A file for the voice could not be loaded' : 'A file for the voice was loaded', ...(e.error ? { ok: false, why: e.error } : {}) }); }, voice_teach: (e) => { if (e.ended) note('voice', e.ok ? { text: 'It learned the voice of the user' } : { text: 'It did not learn the voice', ok: false, why: e.error }); },
    standby: (e) => {
      if (e.starts) note('standby', { text: 'Standby is on', since: time(e.starts) }); else if (e.on === false) note('standby', { text: 'Standby is off', why: e.why }); else if (e.blind) note('standby', { text: 'It cannot look there', ok: false, where: e.blind.where, why: e.blind.why });
      else if (e.item) note('standby', { text: `${e.item.who}: ${e.item.kind === 'call' ? 'a call' : 'a message'}, ${e.item.did ? (e.item.kind === 'call' ? 'taken' : 'answered') : 'left for the user'}`, where: e.item.where });
    },
    watch: (e) => {
      const as = e.on ? (e.practice ? 'practice' : 'on') : 'off'; if (as !== watch) { if (watch || e.on) note('emergency', { text: as === 'practice' ? 'A practice of the emergency mode began' : `The emergency mode is ${as}` }); watch = as; }
      for (const x of e.log || []) { if (known.has(x)) continue; known.add(x); if (x.at < since || !Object.hasOwn(WATCH, x.what)) continue; const [text, ok] = WATCH[x.what](x); note('emergency', { text, ...(ok === false ? { ok } : {}), why: x.why || x.first, round: x.round }, { when: x.at }); }
    },
  };
  return (e) => { try { if (e && Object.hasOwn(EVENTS, e.kind)) EVENTS[e.kind](e); } catch (_) {} };
}
module.exports = { labelOf, isBad, asText, asLine, inRow, fromCall, createHeard, took };
