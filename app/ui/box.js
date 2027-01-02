'use strict';
/**
 * The one floating thing of SwoopDive. At rest it is a bar to write and to talk to. When a job begins it goes to the right edge and
 * tells what is done, what is being done and what comes next; the field, the microphone and Stop stand at its top, where they stay while
 * the list grows. When the work is over it is the bar again, in its old place, with what came of it. Nothing of it is kept.
 */
const $ = (id) => document.getElementById(id); const api = window.swoopdive; if (new URLSearchParams(location.search).get('glass') === 'solid') document.documentElement.classList.add('solid'); // a desktop on which nothing can be see-through
const WORDS = { done: 'Done', stopped: 'Stopped', failed: 'Not done', denied: 'Not allowed', handover: 'Your turn', asked: 'It has a question', max_turns: 'Out of time' };
const LAST = 6; const QUIET = 30000; let t0 = 0; let tick = 0; let n = 0; let working = false; let steers = false; let talking = false; let writing = false; let typed = false; let rest = 0; let voiceOn = false; let ears = false; let name = 'SwoopDive'; let clears = 0; let heard = ''; let done = ''; let rests = false; let pauseKey = ''; let auto = null; /* not known yet: then neither is lit, and a click on either one counts */ let calm = false; let aloud = false; let mic = {};
const two = (x) => String(x).padStart(2, '0'); const took = (ms, whole = false) => { const s = Math.floor(ms / 1000); return s < 60 ? `${s < 10 && !whole ? (Math.floor(ms / 100) / 10).toFixed(1) : s} s` : s < 3600 ? `${Math.floor(s / 60)}:${two(s % 60)} min` : `${Math.floor(s / 3600)}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)} h`; };
const clock = () => { $('time').textContent = took(Date.now() - t0, true); };
/** A long path or address, shortened in its middle: how it begins and the name at its end are what one looks for. */
const LONG = 30; const short = (w) => { const site = /^https?:\/\/(?:www\.)?([^/]{1,20}\/)/.exec(w); let head = w.slice(0, 11); const last = /[^\\/]+$/.exec(w); let tail = last && last.index && last[0].length <= 24 ? w.slice(last.index - 1) : w.slice(-17); const a = Math.max(head.lastIndexOf('/'), head.lastIndexOf('\\')); const b = tail.search(/[\\/]./); if (site) head = site[1]; else if (a > 0) head = head.slice(0, a + 1); if (b >= 0) tail = tail.slice(b); return `${head}…${tail}`; };
/** The words of a line; each line runs the way its own language is written (dir="auto"), a path in it always from left to right. A path stays on one line, shortened; in what SwoopDive answers at the end it is whole and goes on in the next line only behind a slash, never at a hyphen. */
function put(el, text, whole = false) {
  el.replaceChildren(); el.title = ''; let at = 0;
  for (const m of text.matchAll(/[\x21-\x7e\u00c0-\u024f]{31,}/g)) {
    const [, open, w] = /^(["'(<]*)(.*?)[)"'>.,;:!?]*$/.exec(m[0]); if (w.length <= LONG || !(/[\\/].*[\\/]/.test(w) || /[\d_@]/.test(w))) continue;
    el.append(text.slice(at, m.index + open.length)); at = m.index + open.length + w.length;
    const path = whole ? document.createElement('bdi') : el; if (whole) { path.dir = 'ltr'; el.append(path); }
    for (const x of whole ? w.match(/[^\\/]*[\\/]*/g).filter(Boolean) : [short(w)]) { const s = document.createElement('span'); s.className = !whole ? 'path' : x.length <= LONG ? 'part' : ''; s.textContent = x; s.dir = 'ltr'; path.append(s); if (whole) path.append(document.createElement('wbr')); } if (!whole) el.title = text;
  }
  el.append(text.slice(at));
}
const say = (id, text) => { put($(id), text || '', !working); $(id).hidden = !text; if (id === 'now' && text && !talking && !(working && !asks && !rests && document.documentElement.dataset.beside === 'none')) air.say(text, working ? { ms: 9000 } : {}); }; // beside the voice button stands the one thing it does now, and then what came of it; with nothing beside the work, only the latter
const mood = (cls = '') => { $('box').classList.remove('good', 'bad', 'ask', 'calm'); if (cls) $('box').classList.add(cls); };
/** What happens before something goes out: it asks first, or the job goes through to its end. Both stand there, the chosen one is lit; a click changes it, also in the middle of a job. */
const sending = (how) => { auto = how === 'auto'; $('ask').setAttribute('aria-pressed', String(!auto)); $('auto').setAttribute('aria-pressed', String(auto)); };
let asks = false; /* a question of the job stands there: the next step says that it was answered */ const state = (text, cls = '') => { asks = false; $('state').textContent = text; mood(cls); };
/** It sounded like its name: the sign looks up at once, before it is known for certain. When it was not, the light goes out again and nothing else has happened. */
/** It hears nothing, and why: that stays until it is over, in the bar with a button against it, and beside the round button as words. `works`: sound has come out of it; that it was put away or turned off says nothing of the kind. */
let dumb = ''; function deaf(e) { const was = dumb; dumb = e.on ? e.text : ''; $('deaf').hidden = !e.on; $('box').classList.toggle('deaf', !!e.on); if (e.on) { $('deaf-text').textContent = e.text; $('deaf-fix').textContent = e.busy ? 'One moment…' : e.button || 'Try again'; $('deaf-fix').disabled = !!e.busy; told(''); air.say(e.text, { ms: 0 }); } else if (e.works) told('I hear you again.'); else if (was) told(''); }
let glance = null; const looksUp = () => { clearTimeout(glance); $('box').classList.add('maybe'); glance = setTimeout(() => $('box').classList.remove('maybe'), 900); };
/** The ring around the sign: works, talks, listens, hears you, or is only waiting for its name. */
const ring = () => { const c = $('box').classList; const on = { talks: aloud, hears: !aloud && talking && !!mic.hearing, listens: !aloud && talking && !mic.hearing, busy: (working || checking) && !rests && !aloud && !talking, ears: ears && !calm }; for (const k of Object.keys(on)) c.toggle(k, on[k]); if (!talking) air.rest(); air.buttons(); };
/** The user shows a job by hand: a red sign, what was understood so far, and Stop. Nothing is written here meanwhile, so the field is not there. */
let records = false; function recording(e) {
  const plural = (x) => (x === 1 ? '1 step' : `${x} steps`); if (e.on) { records = true; $('box').classList.add('rec'); noFacts(); $('answer').hidden = true; $('done').replaceChildren(); $('done').hidden = true; for (const id of ['skill', 'thought', 'told']) say(id, ''); next(); t0 = Date.now(); clearInterval(tick); clock(); tick = setInterval(clock, 500); state('Recording'); say('job', 'Do it once, as you always do. I write the steps down.'); say('now', 'Passwords and card numbers are not recorded.'); $('count').textContent = ''; reins(true); $('rest').hidden = true; ring(); return; }
  if (e.last && records) { $('done').replaceChildren(...e.last.map((x) => { const li = document.createElement('li'); const s = document.createElement('span'); s.dir = 'auto'; put(s, x); li.append(s); return li; })); $('done').hidden = !e.last.length; $('count').textContent = plural(e.steps); return; }
  if (e.on === false) { records = false; $('box').classList.remove('rec'); clearInterval(tick); reins(false); $('done').replaceChildren(); $('done').hidden = true; $('count').textContent = ''; say('job', ''); state('Recorded', 'good'); say('now', e.steps ? `${plural(e.steps)}. Read them in the window, nothing is saved yet.` : 'Nothing was recorded.'); ring(); }
}
/** What it has just learned from a correction, with the way to take that back. It stays a little longer than other lines and goes with the next job. */
let notes = null; const noted = (text) => { clearTimeout(notes); say('learned', text ? `Noted: \u2068${text}\u2069` : ''); if (text) air.say(`Noted: \u2068${text}\u2069`); $('noted').hidden = !text; if (text) notes = setTimeout(() => noted(''), 12000); };
/** A short word under the field: what was heard, or that it was told. It goes by itself. */
const told = (text, bad = false, ms = 6000) => { clearTimeout(clears); say('told', text); if (text) air.say(text, { ms }); else if (talking || !working) air.clear(); $('told').className = bad ? 'bad' : ''; if (text && ms) clears = setTimeout(() => say('told', ''), ms); };
const iHeard = (text, why = '') => { heard = text; return `I heard: “${text}”.${why ? ` ${why}` : ''}`; };
function add(text, cls = '') {
  const li = document.createElement('li'); li.className = cls; const s = document.createElement('span'); s.dir = 'auto'; put(s, text); const t = document.createElement('time'); t.textContent = took(Date.now() - t0); li.append(s, t);
  $('done').append(li); $('done').hidden = false; while ($('done').children.length > LAST) $('done').firstChild.remove();
}
const count = () => { $('count').textContent = !n ? '' : n === 1 ? '1 step done' : `${n} steps done`; };
/** Pause and Stop stand there only while there is something to pause or to stop. */
const reins = (on) => { $('rest').hidden = !on; $('stop').hidden = !on; };
/** The orders given before, newest first: the arrow up brings them back into the field, like in a terminal. */
/** The field grows with its text by itself (field-sizing). Safari before 26.2 does not know that: there it is done here, whenever words are put in, typed or not. */
const grow = window.CSS && CSS.supports('field-sizing', 'content') ? () => {} : () => { const t = $('t'); t.style.height = 'auto'; t.style.height = `${t.scrollHeight}px`; }; const setText = (text) => { $('t').value = text; grow(); };
const lines = []; let line = -1; let mine = '';
const keep = (t) => { const i = lines.indexOf(t); if (i >= 0) lines.splice(i, 1); lines.unshift(t); lines.splice(30); line = -1; };
function recall(by) { if (line < 0) mine = $('t').value; const to = Math.max(-1, Math.min(lines.length - 1, line + by)); if (to === line) return; line = to; setText(line < 0 ? mine : lines[line]); $('t').setSelectionRange($('t').value.length, $('t').value.length); }
let yours = false; /* the person uses the computer, and it waits */ let yoursAt = 0; let pressed = 0; const handed = (on) => { if (yours === on) return; yours = on; yoursAt = performance.now(); if (!rests) $('rest').textContent = on ? 'Go on' : 'Pause'; }; const resting = (on) => { rests = on; $('rest').textContent = on ? 'Go on' : 'Pause'; $('rest').setAttribute('aria-pressed', String(on)); if (!working) return; state(on ? 'Paused' : 'Working', on ? 'ask' : ''); if (on) say('now', `I wait as long as you like. Say “go on”, tell me something${pauseKey ? `, or press ${pauseKey}` : ''}.`); hint(); };
/** What stands in the empty field: the longest of these that fits, never half a sentence. */
const invites = () => (talking ? ['I am listening…', 'Listening…'] : working ? (!steers ? ['One moment…'] : rests ? ['Tell it something, and it goes on', 'Tell it something'] : ['Tell it something while it works', 'Tell it something']) : calm ? (ears ? [`I keep quiet. Say “Hey ${name}” when you need me`, `Say “Hey ${name}” when you need me`, `Say “Hey ${name}”`] : ['I keep quiet. Write here when you need me', 'Write here when you need me']) : ears ? [`Say “Hey ${name}”, or write here`, `Say “Hey ${name}”`] : done ? ['What next?'] : ['What should SwoopDive do?', 'What shall I do?']).concat('Write here');
const pen = document.createElement('canvas').getContext('2d');
const invite = () => { const c = getComputedStyle($('t')); pen.font = c.font; const room = $('t').clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight) - 2; const list = invites(); const best = list.find((x) => pen.measureText(x).width <= room) || list[list.length - 1]; if ($('t').placeholder !== best) $('t').placeholder = best; };
/**
 * What somebody says in a video or a talk, checked while it goes on: the newest claim on top, with its verdict, one sentence why and the page it stands on. It
 * goes on beside a job; Stop ends the job first, then the checking.
 */
const VERDICT = { true: 'True', false: 'False', partly: 'Partly', unclear: 'Not clear' }; let checking = false; let sum = 0; let began = 0;
const checks = () => { if (working || !checking) return; t0 = began; clearInterval(tick); clock(); tick = setInterval(clock, 500); state('Checks what is said'); $('stop').hidden = false; $('rest').hidden = true; };
function fact(f) {
  let li = $(`fact-${f.id}`); const isNew = !li; if (isNew) { li = document.createElement('li'); li.id = `fact-${f.id}`; $('facts').prepend(li); $('facts').hidden = false; $('facts').scrollTop = 0; } li.className = f.verdict || 'open'; const line = (tag, text, cls = '') => { const e = document.createElement(tag); e.textContent = text; e.className = cls; e.dir = 'auto'; return e; };
  const why = line('p', f.why || '', 'why'); if (/^https:\/\//.test(f.source || '')) { const a = line('a', f.title || f.source); a.href = f.source; a.target = '_blank'; a.rel = 'noreferrer'; a.title = f.source; why.append(' ', a); } li.replaceChildren(line('strong', VERDICT[f.verdict] || 'Looks it up…'), line('p', f.claim), ...(f.verdict ? [why] : [])); if (f.verdict && !li.dataset.told) { li.dataset.told = '1'; sum++; }
  $('count').textContent = sum ? `${sum} of ${$('facts').children.length} looked up` : '';
}
const noFacts = () => { $('facts').replaceChildren(); $('facts').hidden = true; say('heard', ''); $('keep').hidden = true; sum = 0; };
function facts(e) {
  if (e.starts) { noFacts(); checking = true; began = e.at || Date.now(); if (!working) { say('job', ''); say('thought', ''); next(); $('done').replaceChildren(); $('done').hidden = true; $('answer').hidden = true; done = ''; calm = false; say('now', 'One moment, I start to listen to what this computer plays.'); } checks(); hint(); return; }
  if (e.failed) { checking = false; if (!working) { clearInterval(tick); reins(false); state('Not done', 'bad'); say('now', e.failed); } else told(e.failed, true, 15000); hint(); return; }
  if (e.ready && !working) say('now', `I listen to what this computer plays, and look up what can be looked up.${e.name ? ` Until I stop, I do not hear “Hey ${e.name}”: press Stop or your shortcut.` : ''}`); if (e.heard) { say('heard', e.heard); if (!working) say('now', ''); } if (e.fact) fact(e.fact); if (e.note) told(e.note, true, 12000); if (e.ending && !working) { say('heard', ''); state('Looks up the last ones'); }
  if (e.over) { checking = false; say('heard', ''); $('keep').hidden = !(e.list && e.list.length); if (!working) { clearInterval(tick); reins(false); state('Checked', 'good'); say('now', e.message); } else told(e.message, false, 12000); hint(); }
}
/**
 * Only the current step, if the user wants the box that small: then the field is there as long as somebody writes, talks or has put a file down, and a click on the box brings it. What is
 * said, checked, is a list to be read, so there the box is as always.
 */
/** Words that are not sent yet hold the bar: it does not shrink over them. */
let draft = false; const drafts = () => { const on = !!$('t').value.trim(); if (on !== draft) { draft = on; api.call('near', { typed: on }); } };
const slim = () => { drafts(); const small = document.documentElement.dataset.shows === 'step'; $('box').classList.toggle('slim', small); $('box').classList.toggle('lists', small && (checking || !$('facts').hidden)); $('box').classList.toggle('open', small && (writing || talking || !!$('t').value || !$('files').hidden)); };
const hint = () => { slim(); invite(); $('talk').classList.toggle('ears', ears); ring(); };
/** The keys of a shortcut, the way they stand on the keyboard. */
const keysOf = (x, platform) => (!x ? '' : platform === 'darwin' ? x.replace('CommandOrControl', '⌘').replace('Control', '⌃').replace('Alt', '⌥').replace('Shift', '⇧').replace(/\+/g, ' ') : x.replace('CommandOrControl', 'Ctrl').replace(/\+/g, ' + '));
/** What is written already and comes next; while nothing is, it reads the screen. */
const next = (list) => say('next', working ? (list && list.length ? `Next: ${list.map((t, i) => (i ? t[0].toLowerCase() + t.slice(1) : t)).join(', then ')}` : 'Next: the AI is thinking') : '');
/** Files dropped, pasted or chosen: the next words take them along. */
const gifts = takesFiles({ list: $('files'), note: $('files-note'), plus: $('plus'), call: api.call, pathOf: api.pathOf, said: (r) => { if (r.why || r.error) told(r.why || r.error, true, 12000); if (r.ok !== false) write(true); } }); const lies = (f) => { gifts.show(f); slim(); };
function begin(task, can, at = Date.now()) {
  if (heard && heard === task) told(''); // the job stands there itself now
  if (!checking) noFacts(); $('answer').hidden = true; t0 = at; n = 0; working = true; reins(true); steers = can; done = ''; calm = false; $('done').replaceChildren(); $('done').hidden = true; say('job', task); say('skill', ''); noted(''); say('now', 'Looking at the screen'); next(); say('thought', ''); handed(false); resting(false); state('Working'); count(); hint(); clearInterval(tick); clock(); tick = setInterval(clock, 500);
}

/** The field gets the keyboard only when it is wanted, and SwoopDive's hands rest for as long as it has it. */
async function write(on) {
  clearTimeout(rest); if (on && working) rest = setTimeout(() => write(false), QUIET); if (on === writing) return; writing = on; slim();
  if (on) { await api.call('write', { on: true }); if (writing) $('t').focus(); } else { $('t').blur(); await api.call('write', { on: false }); slim(); }
}
/** A job of the AI takes what is said on its way, and only then the hands go on. Simple commands (`steers` is false) take nothing: there the keyboard goes back first, they end, and this is the next job. They would wait for the field, and the field for them. */
async function send() {
  const text = $('t').value.trim(); const more = !$('files').hidden; if (!text && !(more && working)) { if (more) told('Tell me what to do with it.'); else write(false); return; } setText(''); typed = false; if (text) keep(text); const was = working && steers; const p = was ? api.call('tell', { text }) : null;
  if (was) { const r = await p; await write(false); if (r && r.ok) { if (!['stop', 'rest', 'goon'].includes(r.did)) told(r.why && r.did !== 'steer' ? r.why : text ? `Told: “${text}”` : 'It has your file.', false, r.why && r.did !== 'steer' ? 20000 : undefined); } else { setText(text); told((r && (r.error || r.why)) || 'It did not take that.', true); } return; }
  await write(false); const r = await api.call('tell', { text }); if (!r || !r.ok) { setText(text); told((r && (r.error || r.why)) || 'That did not work.', true, 15000); if (r && (r.needsKey || r.needsAccess || r.needsYes)) api.call('window'); } else if (r.why) { past(); if (r.did === 'plan') agreed(); told(r.why, false, 20000); }
}
/**
 * The whole thing can be taken hold of and moved, wherever the mouse is on it, except on a button or in words the user is writing. A press that does not
 * move is a click: it gives the field the keyboard, wherever it was on the bar; beside a job, or while it listens, only on the field itself. The app itself
 * follows the mouse, since this window moves along under it.
 */
let hold = null;
$('box').addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || !e.isPrimary || (e.target.closest('button') && !e.target.closest('#orb, #tiny')) || e.offsetX > e.target.clientWidth + e.target.clientLeft) return; // a button, or a scroll bar
  const field = !!e.target.closest('#field') || $('box').matches('.work.slim:not(.open)'); if (e.target === $('t') && writing && $('t').value) return; if (!field || !writing) e.preventDefault();
  hold = { x: e.screenX, y: e.screenY, field, orb: !!e.target.closest('#orb'), tiny: !!e.target.closest('#tiny'), moves: false }; $('box').setPointerCapture(e.pointerId); api.call('grab', { on: true });
});
$('box').addEventListener('pointermove', (e) => { if (!hold || hold.moves || Math.hypot(e.screenX - hold.x, e.screenY - hold.y) < 4) return; hold.moves = true; $('box').classList.add('held'); api.call('grab', { moves: true }); });
const letGo = () => { if (!hold) return; const { field, moves, orb, tiny } = hold; hold = null; $('box').classList.remove('held'); api.call('grab', { on: false }); if (tiny) { if (!moves) api.call('near', { open: true }); return; } if (orb) { if (!moves) air.press(); return; } if (moves || (!field && (working || talking))) return; if (talking) api.call('unlisten'); write(true); };
for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) $('box').addEventListener(k, letGo);
$('t').addEventListener('keyup', () => api.call('near', { typed: !!$('t').value.trim() })); $('t').addEventListener('input', () => { typed = true; grow(); slim(); if (talking) api.call('unlisten'); write(true); }); // typing is an answer too
$('f').addEventListener('submit', (e) => { e.preventDefault(); if (talking) api.call('done'); else send(); });
for (const how of ['ask', 'auto']) $(how).addEventListener('click', async () => { if (auto === (how === 'auto')) return; const r = await api.call('sends', { how }); if (r && r.ok) { sending(how); told(auto ? 'Auto: one command does everything, sending and buying included.' : 'I ask before I send, post, order or pay for anything.'); } });
$('deaf-fix').addEventListener('click', async () => { const r = await api.call('micFix'); if (r && r.ok === false) told(r.error, true, 15000); else if (r && r.why && dumb) told(r.why, false, 15000); }); api.call('micState').then((e) => { if (e && e.on) deaf(e); }).catch(() => {});
$('unnote').addEventListener('click', async () => { noted(''); const r = await api.call('unnote'); told(r && r.ok ? 'Forgotten.' : (r && r.error) || 'That did not work.', !(r && r.ok)); });
$('yes').addEventListener('click', async () => { $('answer').hidden = true; const r = await api.call('yes'); if (!r || !r.ok) told((r && (r.error || r.why)) || 'That did not work.', true, 15000); else if (r.did === 'plan') { agreed(); told(r.why, false, 20000); } });
/** The yes to a plan needs no job, so nothing else ends the question. */
/** Something new was asked and answered: what the job before it had said is over, and does not stand under it any more. A question that still waits for the user stays. */
let open = false; const past = () => { if (!working && !checking && !open && $('answer').hidden) say('now', ''); };
const agreed = () => { $('answer').hidden = true; state('Planned', 'good'); };
$('stop').addEventListener('click', () => (working || records ? api.call('stop') : api.call('facts', { on: false }))); $('keepList').addEventListener('click', async () => { const r = await api.call('saveFacts'); if (r && !r.no) told(r.ok ? `Saved as ${r.name}.` : r.error || 'That did not work.', !r.ok, 12000); }); /* the press itself is a use of the mouse, and turns “Pause” into “Go on” before the finger is up: what counts is what stood there before */ $('rest').addEventListener('pointerdown', () => { pressed = performance.now(); }); $('rest').addEventListener('click', () => { const before = pressed ? pressed - 400 : performance.now() - 1500; pressed = 0; api.call('rest', { on: !(rests || (yours && yoursAt < before)) }); }); $('hide').addEventListener('click', () => api.call('hide')); $('set').addEventListener('click', () => api.call('settings'));
/** Enter sends, Shift and Enter begin a new line. The arrows bring back earlier orders as long as one line stands there; in several lines they move in the text. */
const single = () => { const c = getComputedStyle($('t')); return $('t').scrollHeight < 2 * parseFloat(c.lineHeight) + parseFloat(c.paddingTop); };
$('t').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.altKey && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); if (!e.repeat) { if ($('f').requestSubmit) $('f').requestSubmit(); else $('f').dispatchEvent(new Event('submit', { cancelable: true })); } return; } if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && !e.isComposing && lines.length && (line >= 0 || single())) { e.preventDefault(); recall(e.key === 'ArrowUp' ? 1 : -1); } });
// While it asks whether the user is OK, every key is the answer.
document.addEventListener('keydown', (e) => { if (!big) return; e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) api.call('watch', { action: 'ok' }); }, true);
$('watch-fine').addEventListener('click', (e) => api.call('watch', { action: 'ok', ...(e.detail ? { at: [e.screenX, e.screenY] } : {}) })); $('watch-help').addEventListener('click', () => api.call('watch', { action: 'help' }));
document.addEventListener('keydown', (e) => { if (e.key === ',' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); api.call('settings'); return; } if (e.key === 'Escape') { e.preventDefault(); if (working || records) write(false); else api.call('hide'); return; } if (talking && e.repeat && !e.target.closest('button')) { e.preventDefault(); api.call('held'); } });
// The keys of the shortcut were pressed before this window was in front; the first one let go ends a held sentence.
document.addEventListener('keyup', (e) => { if (talking && !typed && e.key !== 'Escape') api.call('release'); }); window.addEventListener('blur', () => { if (talking) api.call('release'); });
const down = () => { if (!voiceOn) { api.call('settings'); return; } api.call('listen', { from: 'bar' }); }; const up = () => { if (voiceOn) api.call('release'); };
// On Linux the bar goes for a moment when it gives the keyboard back (main.js, write). A window that goes while a button is pressed in it never hears that the button came up, and WebKit takes the next press for a mere movement: so there the keyboard goes back when the button is up.
const lifted = () => new Promise((r) => { for (const n of ['pointerup', 'pointercancel']) $('talk').addEventListener(n, r, { once: true }); });
$('talk').addEventListener('pointerdown', (e) => { if (e.button !== 0) return; $('talk').setPointerCapture(e.pointerId); if (writing && /Linux/.test(navigator.platform)) lifted().then(() => write(false)); else write(false); down(); }); $('talk').addEventListener('pointerup', up); $('talk').addEventListener('pointercancel', up);
$('talk').addEventListener('keydown', (e) => { if (e.key !== ' ' && e.key !== 'Enter') return; e.preventDefault(); if (e.repeat) api.call('held'); else down(); });

/** What goes on while the user is away stands under the field. When standby is over, what came of it stands there like the answer of a job. */
let stands = null; let watches = null; let big = false; const at = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
function away() {
  const list = [stands ? (stands.now ? `Standby: ${stands.now.text === 'a call' ? `I talk with ${stands.now.who}` : `I answer ${stands.now.who}`}` : `Standby${stands.until ? ` until ${at(stands.until)}` : ''}. A key or a click ends it.`) : '', watches && watches.on && watches.phase === 'quiet' ? `Emergency mode: after ${watches.everyMin} min without a sign of you I ask whether you are OK.` : ''].filter(Boolean); say('away', list.join(' '));
}
function standing(e) {
  if (!e.on) { const was = !!stands; stands = null; away(); if (e.text && !working && (was || e.report)) { say('job', ''); say('now', e.text); state('Done'); } return; }
  stands = { ...(stands || {}), ...(e.until !== undefined ? { until: e.until } : {}), now: e.now || (e.item ? null : (stands && stands.now) || null) }; away();
}
/** "Are you OK?": the title, the seconds and the buttons, nothing else. While it calls, the same stands small in the bar. */
function watching(e) {
  watches = e; big = !!e.on && ['asks', 'loud'].includes(e.phase); const small = !!e.on && ['calls', 'over'].includes(e.phase); const a = e.ask || {}; const end = (e.phase === 'over' && (e.log || []).filter((l) => l.what === 'over').pop()) || {}; const reached = end.reached || []; const wrote = (end.wrote || []).length ? ` A message went to ${end.wrote.join(', ')}.` : '';
  $('watch').hidden = !big && !small; $('watch').lang = big ? a.lang || '' : ''; const goes = (l) => (/^(?:ar|fa|he|ur)$/.test(l || '') ? 'rtl' : 'ltr'); $('watch').dir = goes(big && a.lang); $('watch-line').dir = goes(a.lang); $('watch').classList.toggle('loud', e.phase === 'loud');
  $('watch-title').textContent = big ? a.title || '' : e.phase === 'over' ? (reached.length ? `I called for help. Reached: ${reached.join(', ')}.` : end.called && !end.called.length ? `I could not call anybody${end.why ? `: ${end.why}` : ''}.${wrote} Please call for help yourself.` : `I called for help and reached nobody.${wrote}`) : small ? e.why || `I am calling ${e.who || 'for help'}` : '';
  $('watch-any').textContent = big ? a.any || '' : small ? 'A key, a click or a word from you stops this.' : ''; $('watch-left').textContent = big ? String(e.left) : ''; $('watch-left').hidden = !big; $('watch-fine').textContent = big ? a.fine || 'I am OK' : 'I am OK'; $('watch-help').textContent = a.help || 'I need help'; $('watch-help').hidden = !big; $('watch-line').textContent = a.self || ''; $('watch-line').lang = a.lang || ''; $('watch-line').hidden = !a.self; away();
}

/** What was planned: twenty seconds before it begins, when it is a reminder, and when it could not be done. */
let plan = null; let left = 0; const PLAN = { notice: [['Cancel', 'cancel'], ['In 10 minutes', 'later']], remind: [['OK', 'leave', 'yes'], ['In 10 minutes', 'later']], missed: [['Do it now', 'now', 'yes'], ['Leave it', 'leave']], asks: [['Yes, do it now', 'now', 'yes'], ['Leave it', 'leave']], unclear: [['It was done', 'leave', 'yes'], ['Do it again', 'now']], failed: [['OK', 'leave', 'yes'], ['Try again', 'now']], waits: [['Cancel', 'cancel']], speaks: [['Stop', 'stop', 'stop']] };
function planned(s) {
  clearInterval(left); const same = plan && s && plan.n === s.n && plan.type === s.type && plan.at === s.at; plan = s || null; $('plan').hidden = !s; if (!s) return; const t1 = Date.now() + (s.in || 0); const title = () => (s.type === 'notice' ? `${s.title}: in ${Math.max(0, Math.round((t1 - Date.now()) / 1000))} s` : s.text || s.title);
  $('plan').dataset.type = s.type; $('plan-title').textContent = title(); if (s.type === 'notice') left = setInterval(() => { $('plan-title').textContent = title(); }, 500); const line = s.type === 'notice' || s.type === 'asks' ? s.line : ''; $('plan-line').textContent = line; $('plan-line').hidden = !line; if (same) return;
  $('plan-row').replaceChildren(...PLAN[s.type].map(([text, action, cls = '']) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.className = cls; b.addEventListener('click', async () => { const r = action === 'stop' ? await api.call('stop') : await api.call('schedule', { action, n: s.n }); if (r && r.ok === false && r.error) told(r.error, true, 12000); }); return b; }));
}

function voice(e) {
  const on = e.listening && e.from !== 'win'; const was = talking; talking = on; mic = e; ears = !!e.handsFree; if (on && !was) typed = false;
  $('talk').setAttribute('aria-pressed', String(on)); $('talk').setAttribute('aria-label', on ? 'Done talking' : 'Talk');   if ((on || was) && e.text !== undefined && !typed) { setText(e.final ? '' : e.text); $('t').scrollTop = $('t').scrollHeight; }
  if (e.error) told(e.error, true, 12000); else if (e.passed) told(e.passed, false, 9000); else if (e.stranger) told('Somebody called me, but not in your voice. Is it you? Click the microphone.', false, 6000); else if (e.next) told(e.stays ? 'I am listening. Say “stop listening” when you are done.' : 'I am listening: what next?', false, 0); else if (e.rest) told(e.stays ? '' : e.handsFree ? `Say “Hey ${name}” to go on.` : 'Click the microphone to go on.'); else if (on) told(e.ending ? 'One moment…' : e.hearing ? 'Listening. Stop talking to send it.' : 'I am listening.', false, 0); else if (was && e.nothing) told(e.handsFree ? `I am still here: say “Hey ${name}” when you want something.` : 'I did not hear any words. Try again.'); else if (was && e.final) told(iHeard(e.text)); else if (was) told(''); if (e.text && !e.error && !typed) { if (on && !e.next) air.say(e.text, { ms: 0, tail: true }); else if (was && e.final) air.say(`“${e.text}”`, { ms: 6000, tail: true }); } // what they say stands there by itself, live
  hint();
}
async function look() {
  const s = await api.call('state'); if (!s) return; voiceOn = !!(s.voice && s.voice.usable); ears = !!(s.voice && s.voice.handsFree); name = (s.settings && s.settings.callName) || name; if (s.settings && s.settings.sends) sending(s.settings.sends); $('sends').hidden = !!s.settings && s.settings.approvals === 'ask'; pauseKey = s.settings ? keysOf(s.settings.pauseKey, s.platform) : ''; $('talk').title = !voiceOn ? 'Turn on voice' : ears ? `The microphone is on: say “Hey ${name}”, or click and talk` : 'Click and talk, or hold while you talk'; $('talk').classList.toggle('off', !voiceOn);
  if (s.settings) wear(s.settings); lies(s.files || {}); if (s.busy && !working) begin(s.busy.task, !s.busy.quick, s.busy.at); hint(); const [a, b] = await Promise.all(['standby', 'watch'].map((op) => api.call(op, { action: 'state' }))); if (a && a.config) standing({ on: a.on, until: a.config.until, first: true }); if (b && b.phase) watching(b); const p = await api.call('schedule', { action: 'state' }); if (p && p.ok) planned(p.show);
}
api.on((e) => {
  if (e.kind === 'fade') { document.documentElement.style.setProperty('--seen', String(e.to)); return; }
  if (e.kind === 'look') { wear(e.look); hint(); fit(); return; }
  if (e.kind === 'shape') { document.getElementById('box').classList.toggle('bar', e.shape === 'bar'); document.getElementById('box').classList.toggle('work', e.shape === 'box'); document.getElementById('box').classList.toggle('asking', e.shape === 'ask'); document.getElementById('box').classList.toggle('tiny', e.shape === 'small'); if (e.shape === 'small') aiMenu.close(false); air.shape(e); slim(); fit(); return; }
  if (e.kind === 'carded') { aiMenu.close(); return; } if (e.kind === 'own_record') { recording(e); slim(); fit(); return; }
  if (e.kind === 'level') { air.level(e.level); return; } if (e.kind === 'over') { air.over(e.on); return; }
  if (e.kind === 'schedule') { planned(e.show); if (e.text && !e.show) told(e.text, false, 20000); return; }
  if (e.kind === 'watch') { watching(e); return; } if (e.kind === 'standby') { standing(e); return; }
  if (e.kind === 'bar') { if (e.wrote) { writing = false; clearTimeout(rest); $('t').blur(); } else if (e.write) { writing = true; slim(); if (!talking) $('t').focus(); } slim(); look(); return; }
  if (e.kind === 'maybe') { looksUp(); return; } if (e.kind === 'mic_trouble') { deaf(e); return; } if (e.kind === 'mic_other') { told(e.text, false, 9000); return; }
  if (e.kind === 'voice') { voice(e); return; }
  if (e.kind === 'voice_get' && e.ended) { look(); return; }
  if (e.kind === 'voice_text' && e.from !== 'win') { setText(e.text); told('Enter starts it.'); slim(); write(true); return; }
  if (e.kind === 'hide_box') { api.call('hide'); return; }
  if (e.kind === 'voice_did') { if (e.did === 'plan' && !e.error) agreed(); if (e.why && !e.error) past(); if (e.error || e.why) told(e.text ? iHeard(e.text, e.error || e.why) : e.error || e.why, !!e.error, 12000); else if (e.did === 'steer') told(`Told: “${e.text}”`); return; }
  if (e.kind === 'files') { lies(e); return; }
  if (e.kind === 'voiceless') { told(e.text, false, 12000); return; }
  if (e.kind === 'sends') { sending(e.sends); if (e.asks !== undefined && $('sends').hidden !== e.asks) { $('sends').hidden = e.asks; slim(); fit(); } return; } // who is asked before every step needs no choice between asking and not asking
  if (e.kind === 'camera') { eye(e); return; } if (e.kind === 'facts') { facts(e); return; } if (e.kind === 'listens') { say('heard', !e.on ? '' : e.snap ? 'I am waiting for a snap of your fingers, or a clap. The microphone is on for it, and nothing of it is kept.' : e.text ? `Heard: “${e.text}”` : 'I am listening to what this computer plays. Nothing of it is kept.'); return; }
  if (e.kind === 'talks' || e.kind === 'speak' || e.kind === 'hush') { aloud = e.kind === 'speak' || (e.kind === 'talks' && !!e.on); ring(); return; }
  if (e.kind === 'started') begin(e.files ? `${e.task} (${e.files.join(', ')})` : e.task, !e.quick); else if (e.kind === 'memory') return; else if (e.kind === 'noted') { noted(e.text); return; } else if (e.kind === 'skills') { if (e.use && working) say('skill', e.from === 'online' ? `From the internet: ${e.use}` : `Skill: ${e.use}`); return; }
  else if (e.kind === 'rests') resting(!!e.on);
  else if (e.kind === 'idle') { heard = ''; look(); }
  else if (e.kind === 'left') { if (!working) { $('answer').hidden = true; state('Not done'); say('now', 'It was not done.'); } }
  else if (e.kind === 'ended') {
    open = !!(e.waits || e.question); flop = e.status === 'failed'; working = false; reins(false); rests = false; handed(false); clearInterval(tick); done = [e.message || e.status, e.note].filter(Boolean).join(' '); const good = e.status === 'done'; if (heard && !good && e.status !== 'stopped') done = iHeard(heard, done);
    t0 = Date.now() - (e.ms || Date.now() - t0); clock(); state(WORDS[e.status] || 'Done', good ? 'good' : 'bad'); say('job', ''); say('skill', ''); next(); say('thought', ''); say('now', good || e.waits || e.question ? done : `${WORDS[e.status] || 'Not done'}. ${done}`); if (e.waits || e.question) state('It asks you', 'ask'); if (e.waits && !e.card) { $('yes').textContent = e.yes || 'Yes, do it'; $('answer').hidden = false; } calm = !!e.quiet; if (calm) state('Quiet', 'calm'); if (checking && !e.waits && !e.question) checks(); hint();
  } else if (!working) return;
  else if (e.kind === 'switched') { steers = true; hint(); if (e.text) say('thought', e.text); }
  else if (e.kind === 'step' && e.now) { if (asks && !rests) state('Working'); say('now', e.now); }
  else if (e.kind === 'step' && e.next) next(e.next);
  else if (e.kind === 'step' && e.did) { if (asks && !rests) state('Working'); if (e.ok) n++; add(e.ok ? e.did : `${e.did}: ${e.held ? e.why : `not done${e.why ? `, ${e.why}` : ''}`}`, e.ok ? '' : 'no'); count(); } else if (e.kind === 'step' && e.thought) say('thought', e.thought);
  else if (e.kind === 'say' && e.turn) { state('Your turn', 'ask'); say('thought', ''); say('now', e.text); } // a job of the user's own waits for their hands
  else if (e.kind === 'say') say('thought', e.text);
  else if (e.kind === 'system_asks') { say('thought', e.reason); add(e.reason, 'ask'); }
  else if (e.kind === 'confirm') { state('Asks you', 'ask'); asks = true; say('now', e.reason || e.command); } else if (e.kind === 'confirm_pill') { state('In 3 seconds', 'ask'); say('now', `${e.reason}${/[.!?।？！。]$/.test(e.reason) ? '' : '.'}${e.card ? '' : ' Press Esc twice to stop it.'}`); setTimeout(() => { if (working) state('Working'); }, 3200); } else if (e.kind === 'your_turn') { state('Your turn', 'ask'); next(); say('thought', ''); say('now', e.what || e.reason || e.text || 'Take your time.'); } else if (e.kind === 'paused') { handed(!!e.yours); if (rests) return; if (e.yours) { state('Your turn', 'ask'); say('now', 'You have the computer, I wait. As soon as you let go of it, I go on.'); return; } state(e.writing ? 'Waits for you' : 'Paused', 'ask'); say('now', e.writing ? 'Write on. I go on when you have sent it.' : e.dark ? `${e.reason.replace(/^(?!macOS)./, (c) => c.toUpperCase())}. I go on when ${e.until}.` : e.still ? 'Let go of the mouse and keyboard, and I go on.' : `${(e.reason || 'you are using the mouse or keyboard').replace(/^./, (c) => c.toUpperCase())}. I go on when you let go.`); } else if (e.kind === 'resumed') { handed(false); state('Working'); say('now', e.lesson ? 'I look at it' : 'Going on'); }
});
/** The window is as tall as what stands in it. On a small screen, or with large letters, the oldest steps make room, then the thoughts, then the older steps too: what it does now stays. What is still too tall then can be scrolled. All of it is counted as at 100 %, and told in the size the user has chosen. */
$('tiny').addEventListener('click', (e) => { if (!e.detail) api.call('near', { open: true }); }); // from a screen reader; the mouse is looked after where the whole thing is dragged
document.addEventListener('contextmenu', (e) => { e.preventDefault(); if (!big) api.call('menu'); });
/** While the camera is on, the box shows what it sees, the way a mirror does; a moment after the picture was taken it is gone. */
let eyeGone = 0; function eye(e) { clearTimeout(eyeGone); const f = $('eye'); if (e.on) { if (e.frame) $('eye-now').src = e.frame; else { $('eye-now').removeAttribute('src'); $('eye-says').textContent = 'The camera is on'; } $('eye-now').hidden = !e.frame && !$('eye-now').hasAttribute('src'); f.hidden = false; f.classList.remove('off'); return; } f.classList.add('off'); $('eye-says').textContent = e.took ? 'Picture taken. The camera is off.' : 'The camera is off'; eyeGone = setTimeout(() => { f.hidden = true; $('eye-now').removeAttribute('src'); }, e.took ? 1800 : 600); }
let flop = false; /** Another AI was chosen: why the last job did not work with the one before says nothing any more. */ const putAway = () => { if (!flop || working || talking) return; flop = false; done = ''; say('now', ''); mood(''); };
let tooLow = 0; let later = 0;
/** The window gets its new size a moment after the card. Until then the card of the bar stays inside the window: otherwise its edge is cut off for a moment, or it jumps. When the window cannot grow, it is not waited for. */
const inside = (b, need, size) => { clearTimeout(later); if (innerHeight >= need - 1 || tooLow === need || !b.classList.contains('bar') || b.classList.contains('over') || document.hidden) { if (innerHeight >= need - 1) tooLow = 0; b.classList.remove('grows'); return; } b.style.maxHeight = `${Math.max(56, Math.floor(innerHeight / size) - 20)}px`; b.classList.add('grows'); later = setTimeout(() => { tooLow = need; fit(); }, 200); };
const fit = () => { const b = $('box'); if (b.matches('.voice, .tiny')) return; b.classList.remove('grows'); const size = zoomOf(b); const asks = b.classList.contains('asking'); const free = ((screen.availHeight || 900) - 44) / size; const room = Math.min(b.classList.contains('bar') ? 660 : 750, free); b.classList.remove('over'); b.style.maxHeight = ''; b.style.minHeight = !asks && b.classList.contains('work') && !b.classList.contains('slim') && room < 480 ? `${room}px` : ''; const less = (n0) => { while (b.offsetHeight > room && $('done').offsetHeight && $('done').children.length > n0) $('done').firstChild.remove(); }; const list = $('facts'); const lower = (least) => { if (!list.hidden && b.offsetHeight > room) list.style.maxHeight = `${Math.max(least, list.offsetHeight - (b.offsetHeight - room))}px`; }; list.style.maxHeight = ''; b.classList.remove('tight', 'full'); less(3); if (b.offsetHeight > room) b.classList.add('tight'); lower(110); /* it can be scrolled */ less($('files').hidden ? 1 : 0); if (b.offsetHeight > room) b.classList.add('full'); lower(80); $('done').hidden = !$('done').children.length; const top = asks ? free : room; if (b.offsetHeight > top + 1) { b.classList.add('over'); b.style.maxHeight = `${top}px`; } const need = Math.ceil((b.offsetHeight + 20) * size); inside(b, need, size); api.call('fit', { height: need }); };
new ResizeObserver(fit).observe($('box')); window.addEventListener('resize', fit); new ResizeObserver(invite).observe($('t')); look();
