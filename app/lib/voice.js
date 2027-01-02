'use strict';
/**
 * Voice, seen from the app: starts and ends the speech engine, opens and closes the microphone (in the main window),
 * and gives what was said to the job service: a stop word stops, words during a job steer it, everything else is a job.
 * Sound passes through here from the window to the engine; it is never kept, written down or sent anywhere.
 *
 * Standby (`voiceWake`): it listens for its name until the user turns that off. No silence ends it, and a speech engine
 * that ended, a microphone that was unplugged or a computer that slept only interrupts it: it comes back by itself.
 */
const { VOICES, SPEAKS, needsIndia } = require('./mouth'); const { voiceFor } = require('./name-voice'); const mega = (m) => Math.round(m.bytes / 1e6); const languageOf = (l) => { try { return new Intl.DisplayNames(['en'], { type: 'language' }).of(l) || l; } catch (_) { return l; } };
const HERE = { bn: 'স্বাভাবিক কণ্ঠগুলো এসে গেছে। এখন আমি এভাবেই কথা বলি।', mr: 'नैसर्गिक आवाज आले आहेत. आता मी असा बोलतो.', gu: 'કુદરતી અવાજો આવી ગયા છે.', pa: 'ਕੁਦਰਤੀ ਆਵਾਜ਼ਾਂ ਆ ਗਈਆਂ ਹਨ।', ta: 'இயல்பான குரல்கள் வந்துவிட்டன.', te: 'సహజమైన గొంతులు వచ్చేశాయి.', kn: 'ಸಹಜ ಧ್ವನಿಗಳು ಬಂದಿವೆ.', ml: 'സ്വാഭാവിക ശബ്ദങ്ങൾ എത്തി.', ne: 'प्राकृतिक आवाजहरू आइपुगे।', hi: 'प्राकृतिक आवाज़ें आ गई हैं। अब मैं ऐसे बोलता हूँ।', de: 'Die natürlichen Stimmen sind da. So klinge ich jetzt.', fr: 'Les voix naturelles sont là. Voilà comment je parle maintenant.', es: 'Las voces naturales ya están aquí. Así sueno ahora.' };
const { turnsRound, isStop, isLeave, isBye, nearlyStop, aloneStop, langOf, nameIs, called, spelling, flat } = require('./words'); const { PATIENCE } = require('./ears'); const { createOneEar } = require('./one-ear'); const { aloud: aloudAsked } = require('./onward'); const { createSnaps } = require('./snap'); const { namesIn } = require('./wording');
/** What the user reads out so that it knows their voice, and how the model writes the name when they say it. Each with the first word after the name. */
const LINES = [['open the browser and show me the news.', 'open'], ['what is on my screen right now?', 'what'], ['write a short mail to my sister, please.', 'write'], ['close this window and play some music.', 'close']];
const ALIKE = 0.42; // each sentence against the others: less, and somebody else spoke, or the room was too loud
const RETRY = 5 * 60000; const NEXT = 45000; const ANSWER = 120000; const REPLY = 20000; // after a job it listens this long for what comes next; after a question of its own longer: looking for a card or a number takes a while
const IDLE = 5 * 60000; // the engine gives its memory back after this long without use
const MINDS = 5000; const WAITS = [1000, 3000, 10000, 30000, 60000]; // on standby: when what broke is tried again
const STEADY = 30000; // this long without a fault, and the next one is a new one
const LANGUAGES = ['', 'en', 'de', 'fr', 'es', 'it', 'pt', 'nl', 'pl', 'ru', 'uk', 'tr', 'ar', 'hi', 'bn', 'zh', 'ja', 'ko', 'sv', 'da', 'fi', 'cs', 'el', 'ro', 'hu', 'id', 'vi', 'th', 'fa',
  'gu', 'pa', 'ta', 'te', 'kn', 'ml', 'mr', 'ne', 'as', 'or', 'ur', 'si', 'he', 'ps', 'ku', 'sw', 'ha', 'yo', 'ig', 'zu', 'am', 'so', 'af', 'ms', 'fil', 'jv', 'my', 'km', 'lo', 'mn', 'kk', 'uz', 'az', 'hy', 'ka', 'bg', 'hr', 'sr', 'bs', 'sk', 'sl', 'mk', 'sq', 'lt', 'lv', 'et', 'nb', 'is', 'ca', 'eu', 'gl', 'cy', 'ga', 'yue'];

const LOADS = 45000; const STUCK = 30000; const WRITES = 30000; // ms: the engine is ready after a few seconds; it answers at once whether it lives; a sentence is written down in less than a second, a long one on a slow computer in three times its own length
const UNHEARD = 8 * 16000; const FAILS = 3; // so many samples went in and none was listened to; so many sentences in a row could not be written down
/** The only thing a window may ever have: sound, for our own local page, while voice is on. */
function mayListen({ permission, details = {}, ours, on }) {
  if (permission !== 'media' || !ours || !on || details.isMainFrame === false) return false;
  const kinds = details.mediaTypes || (details.mediaType ? [details.mediaType] : []);
  return kinds.length > 0 && kinds.every((k) => k === 'audio') && /^file:/.test(details.requestingUrl || details.securityOrigin || 'file:');
}

/**
 * @param {object} o
 * @param {object} o.store     settings
 * @param {object} o.service   the job service: call(op, payload), say(text)
 * @param {object} o.models    createModels()
 * @param {function} o.spawn   () → { postMessage, on('message' | 'exit'), kill } the engine's process
 * @param {function} o.emit    (event) → the windows
 * @param {function} o.mic     (on) → open or close the microphone
 * @param {object} [o.one]     createOneEar(), shared with what hears the computer: the microphone is open only when it is its turn
 * @param {function} [o.show]  bring up the small bar (when called by name)
 * @param {function} [o.warm]  a job is likely soon
 * @param {function} [o.note]  (text, why) → the raw log: what went wrong with the engine, never what was said
 * @param {object} [o.mouth]   createMouth(): the natural voices; without them the window reads with the computer's own
 */
function createVoice({ store, service, models, spawn, emit, mic, show = () => {}, warm = () => {}, changed = () => {}, note = () => {}, mouth = null, reader = null, one = createOneEar(), platform = process.platform, idleMs = IDLE, waits = WAITS, watchMs = 5000, now = Date.now, card = null }) {
  let engine = null; let ready = false; let turn = null; let n = 0; let micOn = false; let speaking = false; let idle = null; let hush = null; let ended = null; let get = null; let closed = false; let misses = 0; let again = null; let watch = null; let heardAt = 0; let since = 0; let flows = false; let dead = 0; let spokenJob = false; let asking = 0; let owed = ''; let place = ''; let guard = null; let begun = 0; let lived = 0; let looked = 0; let starts = 0;
  const s = () => store.settings();
  const on = () => s().voice && models.has(s().voiceModel);
  const hands = () => on() && (s().voiceWake || keeps());
  const tell = (o) => emit({ kind: 'voice', ...status(), ...o });
  const status = () => ({ listening: !!turn, mode: turn ? turn.mode : '', from: turn ? turn.from : '', mic: micOn, hearing: !!(turn && turn.heard), handsFree: !!hands() && micOn, ...(keeps() && !aside() ? { stays: true, ...(turn && turn.next && !turn.spoke ? { lasting: true } : {}) } : {}) });
  const post = (m) => { if (engine) engine.postMessage(m); };
  const op = (name, ...args) => post({ op: name, args });

  /** What they spoke last, for the next time the engine starts. And "Worldwide" is there for the languages that "Precise" does not know: whoever is heard to speak one that it knows gets it, between two jobs, once. */
  let better = ''; let twice = ''; const speaks = () => s().voiceLanguage || s().heard; // `heard`: the language they spoke last; it is kept, so that the first sentence of tomorrow is understood too
  const learnt = (text) => { const l = langOf(text, ''); if (!l || !LANGUAGES.includes(l)) return; if (String(text).trim().split(/\s+/).length > 2) { if (l === s().heard || (l === 'en' && s().heard)) twice = ''; else if (!s().heard || twice === l) { store.set({ heard: l }); twice = ''; better = 'names'; } else twice = l; } const m = models.list().find((x) => x.id === 'precise'); if (better !== 'done' && s().voiceModel === 'world' && m && m.has && m.languages.includes(l) && (!s().voiceLanguage || m.languages.includes(s().voiceLanguage))) better = 'now'; };
  const improve = () => { if (!['now', 'names'].includes(better) || closed || turn || lesson || isBusy()) return; const was = better; better = was === 'now' ? 'done' : ''; if (was === 'names') { if (engine && engine.uses === 'precise' && engine.names !== namesIn(speaks()).join()) self.apply(); } else if (s().voiceModel === 'world') Promise.resolve(service.call('set', { voiceModel: 'precise' })).catch(() => {}); };
  function start() {
    if (engine || closed) return; clearTimeout(idle);
    const { voiceModel: id, voiceLanguage: lang } = s(); const mine = spawn(); engine = mine; ready = false; mine.uses = id; starts++; Object.assign(mine, { sent: 0, took: 0, upto: 0, busy: 0 });
    mine.on('message', (m) => { if (engine === mine) heard(m); });
    mine.on('exit', (code) => { if (engine === mine) { note('The part that listens ended by itself', `code ${code}`); lost(); } });
    post({ op: 'load', model: models.config(id, heeds(s().callName, speaks(), !lang)), precise: id === 'precise', vad: models.vadFile, platform, lang, home: s().heard || s().answerLanguage }); mine.calls = s().callName; mine.names = namesIn(speaks()).join();
    known(); if (hands()) op('wake', true); if (speaking) op('speaking', speaking, freely(), tongue);
    begun = lived = looked = now(); clearInterval(guard); guard = setInterval(living, watchMs); if (guard.unref) guard.unref();
  }
  /** The engine is gone: on standby it starts again at once, the first time. */
  function lost() {
    engine = null; ready = false; clearInterval(guard); const was = turn; turn = null;
    if (hands() && !misses) { misses = 1; since = now(); start(); sound(); if (was) tell({ error: 'The speech engine ended and starts again. Say it once more.' }); return; }
    sound(); broke(`The speech engine ended. ${hands() ? 'I start it again.' : 'Try again.'}`, was);
  }
  /** It is there, but nobody would be heard: a new one takes its place. That is always written into the log, also when the user need not hear of it. */
  function renew(why) { note('The part that listens did not hear any more and was started again', why); const e = engine; engine = null; e.kill(); lost(); }
  /** An engine can also hang without a word: while it loads, or over a sentence. Then nobody would be heard any more, and nothing would say so. It is asked every few seconds; one that does not get ready or does not answer is ended and started again. */
  function living() {
    const t = now(); const slept = t - looked > 3 * watchMs + 2000; looked = t; if (!engine || closed) return; if (slept) { begun = lived = t; return; }
    if (t - (ready ? lived : begun) > (ready ? STUCK : LOADS * 2 ** Math.min(misses, 2))) { renew(`${ready ? 'it did not answer for' : 'it was not ready after'} ${Math.round((t - (ready ? lived : begun)) / 1000)} s`); return; }
    if (ready) post({ op: 'alive', sent: engine.sent });
  }
  /** An answer alone does not mean that it hears: it also says how much of the sound it listened to, how long it has been writing down a sentence, and how many it could not write down. */
  function lives(m) {
    const e = engine; e.busy = m.busy || 0; if (e.busy > WRITES + 3 * (m.long || 0)) { renew(`it has been writing down one sentence for ${Math.round(e.busy / 1000)} s`); return; } lived = now();
    if (m.failed >= FAILS) { renew(`it could not write down ${m.failed} sentences in a row`); return; }
    if (typeof m.took !== 'number' || typeof m.sent !== 'number') return; if (m.took > e.took) { e.took = m.took; e.upto = m.sent; } else if (m.sent - e.upto >= UNHEARD) renew(`${Math.round((m.sent - e.upto) / 16000)} s of sound went in and none of it was listened to`);
  }
  /** The name it answers to, and whose voice. */
  function known() {
    const { callName, nameSpelled, voiceOnly, voicePause } = s(); nameIs(callName, nameSpelled); if (!engine) return; if (voicePause && voicePause !== (engine.pause || PATIENCE)) { op('patience', voicePause); engine.pause = voicePause; } if (callName !== 'SwoopDive' || engine.named) { op('name', callName, nameSpelled); engine.named = true; } const v = voiceOnly && models.hasWho && models.hasWho() ? store.voice() : null;
    const mine = models.has('spot'); if (mine || engine.spots) { post({ op: 'spot', ...(mine ? { dir: models.home('spot'), name: callName === 'SwoopDive' ? '' : callName, tmp: require('os').tmpdir() } : {}) }); engine.spots = mine; }
    if (v) post({ op: 'who', file: models.whoFile }); if (v || engine.owned) { op('owner', v || null, s().voiceUsual || 0); engine.owned = true; } working();
  }
  /** "Stop" and a name of the user's own are heard by their sound, before anything is written down; the small part for that is downloaded once. Without it (no network), both are only looked for in what was written down. */
  let fetching = false; let refused = '';
  async function learnName() {
    if (fetching || closed || !on() || refused === s().callName || models.has('spot')) return; fetching = true; let told = 0;
    try { await models.get('spot', (part) => { if (now() - told > 250) { told = now(); emit({ kind: 'voice_get', id: 'spot', part }); } }); known(); emit({ kind: 'voice_get', id: 'spot', ended: true, ok: true }); } catch (e) { if (e.stopped) refused = s().callName; emit({ kind: 'voice_get', id: 'spot', ended: true, error: e.stopped ? '' : String((e && e.message) || e).slice(0, 200) }); } finally { fetching = false; }
  }
  function quit() { clearTimeout(idle); clearInterval(guard); const e = engine; engine = null; ready = false; if (e) e.kill(); }
  /** Standby ends only when the user ends it: what broke is tried again, soon at first, later once a minute. They hear of it when it is not over at once, and once only. */
  function broke(error, was) {
    if (closed) return; const stand = hands(); clearTimeout(again); since = now();
    if (stand) { misses++; again = setTimeout(() => { if (!closed && hands()) { start(); sound(); } }, waits[Math.min(misses, waits.length) - 1]); if (again.unref) again.unref(); }
    if (was || !stand || misses === 2) tell({ error }); else tell({});
  }
  /** Even a quiet room is sound. When none comes at all any more (the computer slept, the device went away without a word), the microphone is opened anew. */
  function alive() { if (!micOn || closed || now() - heardAt < (flows ? 10000 : 60000) * 2 ** Math.min(dead, 3)) return; dead++; mic(false); mic(true, !!sharp); heardAt = now(); }
  let wants = '';
  /** It may listen, or has to let go: what `mic` gives back is over when the microphone is closed. */
  let sharp = null; // a job waits for a snap of the fingers: { hear, lost }. The microphone is open for it as well then, and bare: what takes the noise out of a voice takes a snap for noise
  function forSnap(x) { const was = sharp; sharp = x; if (!!was === !!x) return; if (micOn || was) mic(false); if (micOn || x) mic(true, !!x); heardAt = now(); changed(); }
  function opened(is) { micOn = is; const done = sharp ? null : mic(is); changed(); heardAt = since = now(); flows = false; dead = 0; clearInterval(watch); if (is) { watch = setInterval(() => { alive(); resume(); }, watchMs); if (watch.unref) watch.unref(); } return done; }
  /** The microphone is open for a turn, or all the time when hands-free is on: never otherwise, and not while the sound of the computer is taken up. The user's own turn goes before that, the waiting for the name after it. */
  function sound() {
    const want = closed ? '' : turn ? 'turn' : hands() && engine ? 'name' : ''; if (want !== wants) { wants = want; if (want) one.take('voice', want, () => opened(true), () => opened(false)); else one.drop('voice'); }
    clearTimeout(idle); if (!want && engine) { idle = setTimeout(quit, idleMs); if (idle.unref) idle.unref(); }
  }
  let asked = false; let till = 0; let room = false; let theirs = false; // the end of the time after a job; the last sentence in it was not meant for us; it waits for them in the middle of a job
  const talks = () => on() && s().voiceAuto;
  /** The user has chosen that it stays open after a job. Otherwise only its name counts then: what people say to each other in the room is none of its business. */
  const stays = () => talks() && s().voiceStay;
  /** With that it listens on from the first call or click, after a job and while one runs, without its name, until they say “stop listening”, “bye”, or close the microphone. */
  let going = false; const keeps = () => going && stays(); const aside = () => !!(service.quiet && service.quiet()); // they talk with somebody: only the name counts then
  function goes(on1) { const stood = !!hands(); going = !!on1; if (!!hands() !== stood) { op('wake', !!hands()); sound(); changed(); } working(); }
  /** It was to go on, and something came between: a card, a call, another microphone, the engine that started again. */
  function resume() { if (!keeps() || !engine || turn || speaking || asking || cards || lesson || closed || isBusy() || aside()) return false; owed = place || 'next'; asked = false; next(); return !!turn; }
  /** Nobody said anything, and it listens on. No window is told, or they would speak up every minute. */
  function still(from) { if (!keeps() || !engine || speaking || asking || cards || lesson || closed || isBusy() || aside() || better === 'now' || better === 'names') return false; clearTimeout(ended); asked = room = false; till = now() + NEXT; turn = { id: ++n, mode: 'tap', from, at: now(), next: true, heard: true }; op('begin', 'tap', turn.id, NEXT, false); return true; }
  /** A job runs: their own voice may add to it without the name, where it has learnt that voice, and not while they talk with somebody else or while a card asks. */
  const trained = () => !!s().voiceOnly && !!(models.hasWho && models.hasWho()) && !!store.voice();
  /** Whoever has chosen that it listens all the time need not have taught it a voice: then whoever is near counts, and the AI is told that it may not have been meant. Not while the job goes by what the computer plays. */
  const open1 = () => keeps() && !s().voiceOnly && !(service.byEar && service.byEar());
  const works = () => talks() && !!hands() && isBusy() && !cards && (trained() || open1()) && !aside();
  function working() { if (closed || !engine) return; const w = works(); const any = w && !trained(); if (w !== !!engine.works || any !== !!engine.any) { engine.works = w; engine.any = any; if (any) op('work', true, true); else op('work', w); } const j = !!isBusy(); if (j !== !!engine.job) { engine.job = j; op('job', j); } const g = goesOn(); if (g !== (engine.onward || '')) { engine.onward = g; op('onward', g); } const k = service.short ? JSON.stringify(service.short()) : ''; if (k && k !== (engine.short || NONE)) { engine.short = k; op('words', JSON.parse(k)); } more(); }
  const NONE = '{"stop":[],"pace":[]}';
  /** The page scrolls by itself, or what is said is written down: 'roll', 'write' or ''. Until it is over no name is needed for that. */
  const goesOn = () => (talks() && isBusy() && !cards && !(service.quiet && service.quiet()) && service.onward ? service.onward() : '');
  /** Without hands-free the button was pressed: the microphone is opened again for each piece, until they say that they are done. */
  function more() { if (hands() || closed || turn || speaking || goesOn() !== 'write') return; start(); turn = { id: ++n, mode: 'tap', from: 'next', at: now(), next: true }; op('begin', 'tap', turn.id, 60000, true); sound(); tell({ text: '', ready, next: true }); }
  /** In the middle of a talk they may cut in without the name, as they may speak without it as soon as we are silent. */
  let tongue = ''; const freely = () => talks() && !!hands() && !cards && (!!owed || spokenJob || keeps()) && !(service.quiet && service.quiet()) && !(service.byEar && service.byEar() && !s().voiceOnly);
  /** The talk goes on: after a job that was spoken, and after our own answer, the next sentence needs no name and no button. */
  function next() {
    if (!owed || speaking || asking) return; const from = owed; owed = ''; if (turn || closed || (isBusy() && !theirs) || !(stays() || (talks() && (theirs || asked)))) return;
    if (service.quiet && service.quiet()) { tell({ text: '', final: true, rest: true, was: from }); return; } // they talk with somebody: only the name counts now
    // Talk in the room that was not for us does not make this time any longer.
    const ms = theirs ? ANSWER : room && !keeps() ? till - now() : asked ? (stays() ? ANSWER : REPLY) : NEXT; room = false; if (ms < 1500) { tell({ text: '', final: true, rest: true, was: from }); return; }
    till = now() + ms; start(); turn = { id: ++n, mode: 'tap', from, at: now(), next: true }; op('begin', 'tap', turn.id, ms, !!(asked || theirs)); sound(); tell({ text: '', ready, next: true });
  }
  /** Right after an answer it listens for the next sentence, so “between two jobs” is mostly the moment when nobody said anything more. */
  function over() { clearTimeout(ended); turn = null; sound(); if (better === 'now' || better === 'names') { const t = setTimeout(improve, 400); if (t.unref) t.unref(); } }

  /** The beginning of a sentence says that it turns the job round: the hands wait for the rest of it, but not for ever when it never comes. */
  let minding = null; function minds(on) { if (!!minding === on || !service.call) return; clearTimeout(minding); minding = null; if (on) { minding = setTimeout(() => minds(false), MINDS); if (minding.unref) minding.unref(); } Promise.resolve(service.call('mind', { on })).catch(() => {}); }

  function heard(m) {
    if (m.kind === 'alive') { lives(m); return; }
    if (m.kind === 'ready') { ready = true; lived = now(); if (turn) tell({ ready: true }); return; }
    if (m.kind === 'broken') { const was = turn; note('The part that listens does not start', m.text); quit(); over(); broke(`The speech engine does not start: ${m.text}`, was); return; }
    if (m.kind === 'stop') { const leaves = keeps() && !isBusy() && !speaking; if (m.id !== undefined && turn && turn.id === m.id) { const { from } = turn; over(); tell({ text: m.text, final: true, was: from }); if (!isBusy()) minds(false); } const word = called(m.text) || m.text; /* "Alex, stop." is heard with the name in front of it */ if (isBusy() || nearlyStop(word)) quiet(); if (isBusy() && (aloneStop(word) || (service.means && isStop(service.means(word))))) { stop(word); if (turn && turn.next && keeps()) { turn.spoke = false; tell({}); } /* the word was for the job: it is ready for the next sentence */ } else if (leaves) leave(m.text, ''); return; }
    if (m.kind === 'halt') { if (isBusy() || !m.on) minds(!!m.on); return; } // it sounded like "stop": the hands rest until it has been read
    if (m.kind === 'maybe') { emit({ kind: 'voice_maybe' }); return; } // it sounded like its name: the window looks up at once
    if (m.kind === 'onward') { if (goesOn()) service.say(m.text, { spoken: true }).then((r) => emit({ kind: 'voice_did', from: 'name', ...r, text: m.text })).catch(() => {}); return; }
    if (m.kind === 'over') { if (speaking) emit({ kind: 'duck', on: !!m.on }); return; } // somebody speaks over us: our voice steps back at once, before it is known what they say
    if (m.kind === 'passed') { emit({ kind: 'voice_passed' }); return; }
    if (m.kind === 'readings') { if (reads && reads.id === m.id) reads.done(Array.isArray(m.texts) ? m.texts : []); return; }
    if (m.kind === 'stranger') { tell({ stranger: true }); return; } // called by its name, by another voice
    if (m.kind === 'wake' && m.work && !works()) { op('cancel', m.id); return; }
    if (m.kind === 'wake') { quiet(); owed = ''; turn = { id: m.id, mode: 'tap', from: m.free ? place || 'next' : 'name', at: now(), ...(m.free ? { next: true, spoke: true } : {}) }; warm(); show(); sound(); tell({ text: '' }); return; }
    if (m.kind === 'error' && !turn && engine.wrong !== m.text) { engine.wrong = m.text; note('The part that listens has a fault', m.text); } // nobody is being listened to, so no window says it
    if (!turn || (m.id !== undefined && m.id !== turn.id)) return;
    if (m.kind === 'speech') { turn.spoke = true; turn.spokeAt = now(); warm(); if (service.call && turn.from !== 'teach') Promise.resolve(service.call('points', { on: true })).catch(() => {}); return; }
    if (m.kind === 'near') { turn.near = true; if (cards) tell({ speaks: true }); return; } // somebody near the microphone, and not the television
    if (m.kind === 'partial') { if (turn.from !== 'teach' && isBusy() && turnsRound(m.text)) minds(true); if (turn.from !== 'teach') tell({ text: m.text, ...(cards && (turn.near || (card && m.text && card.is(m.text))) ? { speaks: true } : {}) }); if (cards && card && m.text && card.is(m.text)) op('enough', turn.id, m.text); return; }
    if (m.kind === 'error') { tell({ error: m.text }); return; }
    if (m.kind === 'final' && turn.from === 'teach') { over(); taught(m); return; }
    if (m.kind === 'final') { const { from, next: again, spokeAt } = turn; if (!m.text && again && still(from)) { minds(false); return; } over(); tell({ text: m.text, final: true, nothing: !m.text && !again, rest: !m.text && !!again, was: from }); if (m.text) { learnt(m.text); act(m.text, from, again, spokeAt, () => readings(m.id)).finally(() => { minds(false); if (!turn) improve(); }); } else { minds(false); if (!forCard()) resume(); } }
  }
  const isBusy = () => service.busy();
  const loudness = () => ((s().talkLoud || 100) < 100 ? { loud: s().talkLoud / 100 } : {}); // how loud its own voice is
  /** How else the sentence of a moment ago can be read, when it could not be done as it was: [] when nothing is known any more. */
  let reads = null; function readings(id) { if (!engine || !ready || reads) return Promise.resolve([]); return new Promise((y) => { const late = setTimeout(() => { reads = null; y([]); }, 3000); if (late.unref) late.unref(); reads = { id, done: (l) => { clearTimeout(late); reads = null; y(l); } }; op('readings', id); }); }
  let lesson = null; // while it learns the user's voice: { voices, spelled, silent }
  const line = () => LINES[lesson.voices.length];
  /** The next sentence to read out. */
  function read(why = '') { emit({ kind: 'voice_teach', at: lesson.voices.length + 1, of: LINES.length, text: `Hey ${s().callName}, ${line()[0]}`, why }); start(); turn = { id: ++n, mode: 'tap', from: 'teach', at: now() }; op('teach', turn.id); sound(); tell({ text: '', ready }); }
  function taught(m) {
    if (!lesson) return; const like = (a, b) => a.reduce((q, x, i) => q + x * b[i], 0); const mean = (l) => { const v = l[0].map((_, i) => l.reduce((q, x) => q + x[i], 0)); const len = Math.hypot(...v) || 1; return v.map((x) => x / len); };
    if (!m.text || !m.voice || !m.voice.length) { if (++lesson.silent > 2) { unteach(m.text ? 'The part that tells voices apart did not answer. Try again.' : 'I heard nothing. Look whether the right microphone is on, and try again.'); return; } read('I did not hear that. Once more, please.'); return; }
    if (m.long < 1200) { read('That was very short. Read the whole sentence, please.'); return; }
    if (lesson.voices.length && like(m.voice, mean(lesson.voices)) < ALIKE && ++lesson.odd < 4) { read('That sounded different from the one before. Once more, a little closer to the microphone.'); return; }
    if (lesson.odd > 3) { unteach('The sentences sounded too different from each other. Try it in a quieter room.'); return; }
    const w = spelling(m.text, line()[1]); if (w) lesson.spelled.push(w); lesson.voices.push(m.voice); lesson.silent = 0; if (lesson.voices.length < LINES.length) { read(); return; }
    const usual = lesson.voices.reduce((q, x, i) => q + like(x, mean(lesson.voices.filter((_, k) => k !== i))), 0) / lesson.voices.length; // how alike they are to each other: so their voice usually is
    store.setVoice(mean(lesson.voices)); store.set({ voiceOnly: true, voiceUsual: Math.max(0, Math.min(1, Math.round(usual * 100) / 100)), nameSpelled: [...new Set([...s().nameSpelled, ...lesson.spelled])] }); lesson = null; known(); emit({ kind: 'voice_teach', ended: true, ok: true });
  }
  function unteach(error = '') { if (!lesson) return; lesson = null; if (turn && turn.from === 'teach') { op('cancel', turn.id); over(); tell({ text: '' }); } known(); emit({ kind: 'voice_teach', ended: true, error }); }
  const stop = async (text = '', from = '') => { await service.stop(); emit({ kind: 'voice_did', did: 'stop', text, from }); return { did: 'stop' }; };
  /** From now on only its name counts again, or the button. */
  function leave(text, from) { owed = ''; goes(false); emit({ kind: 'voice_did', did: 'bye', ok: true, text, from, why: s().voiceWake ? `Only my name counts now: say “Hey ${s().callName}” when you want something.` : 'The microphone is off. Click it when you want something.' }); return { did: 'bye' }; }
  /** What was said becomes what is done. It is never silent: the windows show what was heard, and when it cannot be done, why; that is said aloud too. */
  async function act(text, from = '', again = false, since = now(), other = null) {
    if (cards && card) { // a card asks: is that its answer?
      if (ours && ours.till >= since - 300 && ours.words.includes(flat(text))) { forCard(); return { did: 'own' }; } // it was our own voice, reading the question out
      const a = await card.answer(text, since, ours && ours.till >= since - 300); if (a && a.is && a.is !== 'stop' && !a.more) { emit({ kind: 'voice_did', did: 'card', ok: true, answer: a.is, text, from }); return { did: 'card', answer: a.is }; }
      if (from === 'card' && !(a && a.is === 'stop') && !isBusy()) { forCard(); if (!a || !a.more) return { did: 'nothing' }; }
    }
    owed = ''; asked = false; place = from === 'win' ? 'win' : 'next';
    const bare = called(text) || text; if ((stays() && isLeave(bare, isBusy())) || (keeps() && !isBusy() && isStop(bare))) return leave(text, from);
    if (keeps() && !isBusy() && again && isBye(text)) { owed = place; next(); return { did: 'nothing' }; } // a “thank you” ends no listening that is to go on
    if (!isBusy() && again && (isBye(text) || isStop(text))) { emit({ kind: 'voice_did', did: 'bye', ok: true, text, from }); return { did: 'bye' }; }
    if (isBusy() && nearlyStop(text)) return stop(text, from);
    if (!s().voiceAuto) { emit({ kind: 'voice_text', text, from }); return { did: 'text' }; }
    if (stays()) goes(true); spokenJob = true; asking++; said = ''; let r; if (isBusy() && aloudAsked(text)) wanted = true;
    try { r = await service.say(text, { spoken: true, heard: part.told(), open: again || from === 'card', ...(other ? { readings: other } : {}) }); } catch (e) { r = { ok: false, did: 'run', error: String((e && e.message) || e).slice(0, 200) }; } finally { asking--; }
    if (!isBusy() && !asking) spokenJob = false; setImmediate(more);
    emit({ kind: 'voice_did', from, ...r, text }); if ((r.error || ['memory', 'session', 'everyday', 'skill', 'plan', 'setting'].includes(r.did)) && s().talks !== 'off') say(r.error || r.why); if (!isBusy() && !r.needsKey && !r.needsAccess && !r.needsYes && r.did !== 'stop') { if (stays() && !going) goes(true); owed = place; if (!r.ok || r.did !== 'run') asked = /[?？؟]\W*$/.test(String(r.error || r.why || '')); next(); } return r;
  }
  /** While a card asks, the next words are heard without the name being called: only where the user has turned the voice on, never while our own voice is in the room, and not while they talk with somebody else or a job goes by what the computer plays: a voice from there is not theirs, unless it has learnt theirs. */
  let cards = false; let ours = null; // what our own voice said last, and until when
  function forCard() { if (!cards || turn || speaking || closed || lesson || !on() || (service.quiet && service.quiet()) || (service.byEar && service.byEar() && !s().voiceOnly)) return false; start(); turn = { id: ++n, mode: 'tap', from: 'card', at: now() }; op('begin', 'tap', turn.id, ANSWER, true); sound(); tell({ text: '', ready }); return true; }
  /** Our own voice stops the moment the user has something to say. */
  function quiet() { if (speaking) { part.breaks(); if (mouth) mouth.hush(); emit({ kind: 'hush' }); spoken(''); } }
  function spoken(text) {
    clearTimeout(hush); if (text && turn && turn.from === 'card' && !turn.spoke) { op('cancel', turn.id); over(); } // it listens again when that is said
    if (text) { speaking = String(text).slice(0, 8000); part.begins(speaking, tongue); op('speaking', speaking, freely(), tongue); hush = setTimeout(() => spoken(''), 4000 + speaking.length * 150); if (hush.unref) hush.unref(); return; } // the end may never be told
    if (!speaking) return; part.ends(); ours = { words: flat(speaking), till: now() }; hush = setTimeout(() => { speaking = false; op('speaking', null); next(); forCard(); }, 400); if (hush.unref) hush.unref(); // the room is still for a moment longer
  }

  const part = require('./heard').createHeard({ now }); let said = ''; let wanted = false; let short = false; const LET_GO = 'Let go of the mouse and the keyboard, then I go on.';
  const AT_WORK = new Set(['started', 'switched', 'ended', 'idle', 'paused', 'resumed', 'your_turn', 'confirm', 'confirm_pill', 'answered']); // after these it may be another matter whether a job can be added to without the name
  /** Reads aloud what the user has to know: the job's messages, its questions and its result. */
  function aloud(e) {
    if (AT_WORK.has(e.kind)) setImmediate(working);
    if (e.kind === 'say' && e.aloud) { say(e.text); return; } // a step of the user's own job says it: that is what the step is for
    if (e.kind === 'schedule') { if (e.text && s().talks !== 'off' && !(service.quiet && service.quiet())) say(e.text); return; } // a reminder is said, unless they are talking with somebody
    if (e.kind === 'ended') { setImmediate(improve); room = !!e.passed; asked = !e.passed && e.status === 'done' && /[?？؟]\W*$/.test(String(e.message || '')); if (e.quiet) { said = ''; return; } } // in a call nothing is said aloud: the other one would hear it
    if (e.kind === 'started' && reader) reader.look().catch(() => {}); if (e.kind === 'started') { said = ''; short = !!e.quick; wanted = aloudAsked(e.task); quiet(); if (mouth && !short && (s().talks === 'always' || spokenJob || wanted)) mouth.warm(); return; }
    if (e.kind === 'switched') short = false; if (e.kind === 'paused') { if (e.still && (s().talks === 'always' || (spokenJob && s().talks !== 'off'))) say(LET_GO); return; }
    if (e.lesson && e.kind === 'your_turn') { theirs = true; if (spokenJob) owed = place; if (e.what && !e.again && (s().talks === 'always' || (e.call && s().talks !== 'off') || (spokenJob && s().talks !== 'off'))) say(e.what); else next(); return; }
    if (e.lesson) { theirs = false; owed = ''; if (turn && turn.next && !turn.spoke) { op('cancel', turn.id); over(); tell({ text: '', final: true, rest: true, was: '' }); } return; }
    if (e.kind === 'ended') theirs = false;
    const why = ((spokenJob && s().talks !== 'off') || wanted) && e.kind === 'ended' && e.status !== 'stopped'; if (e.kind === 'ended') wanted = false; // spoken to, it answers; and what they asked to have read to them is said aloud, whatever is set
    if (e.kind === 'idle') { if (spokenJob || keeps()) owed = place; if (!asking) spokenJob = false; next(); } if (s().talks !== 'always' && !why) return;
    const t = e.kind === 'say' ? e.text : e.kind === 'confirm' ? e.reason || e.command : e.kind === 'confirm_pill' ? e.reason : e.kind === 'ended' && e.status !== 'stopped' && !(short && e.status === 'done') ? e.message : '';
    if (e.kind === 'say' && reader && reader.on()) return; // beside a screen reader only what needs them is said
    if (turn && e.kind === 'say') return; // while the user talks, a message is only written
    say(t);
  }
  function say(text) {
    const t = String(text || '').replace(/https?:\/\/(?:www\.)?([^/\s]+)\S*/g, '$1').replace(/[*_`#✓✕⏸▶]+/g, '').trim().slice(0, 8000);
    if (!t || t === said) return; if (reader && reader.on() && service.hush) service.hush();
    said = t; const lang = langOf(t, s().voiceLanguage || 'en'); tongue = lang; if (!mouth || !mouth.say({ text: t, lang })) { emit({ kind: 'speak', text: t, lang, ...loudness() }); lend(lang); } spoken(speaking ? `${speaking} ${t}` : t);
  }

  const comes = (k) => (models.busy() || {}).id === k || !!(models.waits && models.waits().includes(k));
  /** A download that was asked for by a sentence is over: that is said, too. One the user stopped needs no word. */
  const told = (r, fine) => { const why = r && r.ok ? fine : (r && r.error) || ''; if (why) emit({ kind: 'voice_did', from: 'win', ok: !!(r && r.ok), did: 'setting', ...(r && r.ok ? { why } : { error: why }) }); if (why && s().talks !== 'off' && !isBusy()) say(why); };
  /** All that hears and talks, one part after the other: whoever said yes to it on the first page has nothing more to do. A part that listens and is in use already stays. What breaks off is tried again, also after the next start; what the user stops or removes does not come back. */
  const loose = () => s().voiceModel === 'world' && (!s().voiceLanguage || ((models.list().find((m) => m.id === 'precise') || {}).languages || []).includes(s().voiceLanguage)); // “Worldwide” for a language that “Precise” knows better
  const lacks = () => ['talk', 'precise', 'india'].filter((id) => !models.has(id) && !(id === 'precise' && on() && !loose())); const sizeOf = (id) => (id === 'talk' ? models.talk() : id === 'india' ? models.india() : models.list().find((m) => m.id === id) || { bytes: 0 }).bytes; let filling = null; let later = null; let failed = false;
  const fill = (api) => { if (!s().voiceAll || closed || !models.talk || !models.india) return Promise.resolve(); if (filling) return filling; clearTimeout(later); const heard = on(); filling = (async () => { if (!heard && models.has('precise') && !s().voice) await service.call('set', { voice: true, voiceModel: 'precise' }); for (const id of lacks()) { if (closed || !s().voiceAll) return; if (comes(id)) continue; const r = await api.get(id); if (r.ok) continue; if (!r.error) { store.set({ voiceAll: false }); return; } if (!failed) told({ ok: false, error: `The voices are not all here yet: ${r.error} I go on by myself.` }); failed = true; later = setTimeout(() => fill(api), RETRY); if (later.unref) later.unref(); return; } if (!closed && !heard && on()) told({ ok: true }, `I am ready. Say “Hey ${s().callName}”, and tell me what to do.`); })().catch((e) => note('The voices did not come', String((e && e.message) || e))).finally(() => { filling = null; }); return filling; };

  /** Who has the natural voices gets the one for a language of India by itself, the first time it is needed: until it is there the computer's own voice reads. Not again when it was stopped or removed. */
  let gone = false; let lent = 0;
  function lend(lang) {
    if (closed || gone || filling || !models.india || !needsIndia(lang) || !models.has('talk') || models.has('india') || s().talkVoice === 'system' || comes('india') || (lent && now() - lent < RETRY)) return;
    lent = now(); self.get('india').then((r) => { if (r.ok) told(r, 'My natural voice for this language is here now.'); else if (!r.error) gone = true; else note('The voice for a language did not come', r.error); }).catch(() => {});
  }
  const self = {
    status, act, aloud,
    /** A typed wish about itself is answered aloud, too, where it always talks. */
    reply(r) { const why = r && r.ok ? r.said || (['setting', 'session', 'everyday'].includes(r.did) ? r.why : '') : ''; if (why && s().talks === 'always') say(why); },
    /** The voice that is chosen says a few words, so that the user can choose by ear. */
    sample() { quiet(); said = ''; say(`Hello, I am ${s().callName}. Your mail is ready. Shall I send it?`); return { ok: true }; },
    on, handsFree: () => !!hands() && micOn, ready: () => !!engine && ready,
    /** For a check: how often the engine was started, how many samples went to this one, and how many it listened to by its last answer. No words. */
    inner: () => ({ starts, ready: !!engine && ready, mic: micOn, misses, ...(engine ? { sent: engine.sent, took: engine.took, busy: engine.busy } : {}) }),
    /** Samples from the main window; only while the microphone is meant to be on. */
    /** A snap of the fingers or a clap, for a job that waits for one. `start({ onSnap, onLost })` → { ok, error }; nothing else is listened to for it, and nothing is kept. */
    snaps: {
      async start({ onSnap, onLost = () => {} }) { if (closed || !s().voice) return { ok: false, error: 'the voice is turned off in SwoopDive (Look and voice)' }; const d = createSnaps({ emit: onSnap }); forSnap({ hear: (x) => d.hear(x), lost: onLost }); return { ok: true }; },
      stop() { forSnap(null); }, on: () => !!sharp,
    },
    hear(samples) { if (samples instanceof Float32Array) for (let i = 0; i < samples.length; i++) if (!(Math.abs(samples[i]) < 8)) samples[i] = 0; /* a broken driver may send what is no number, and the engine ends at once over that */ if (sharp && samples instanceof Float32Array && samples.length && samples.length <= 16000) sharp.hear(samples); if (micOn && samples instanceof Float32Array && samples.length && samples.length <= 16000) { post(samples); if (engine) engine.sent += samples.length; heardAt = now(); flows = true; dead = 0; if (misses && ready && heardAt - since > STEADY) misses = 0; if (turn && !turn.heard) { turn.heard = true; tell({}); } } },
    /** `tap` ends by itself, `hold` when let go. */
    begin({ mode = 'tap', from = '' } = {}) {
      if (!on()) return { ok: false, error: 'Voice is off. Turn it on under Look and voice.', off: true };
      if (turn) { this.done(); return { ok: true, ended: true }; }
      quiet(); misses = 0; clearTimeout(again); if (engine && engine.uses !== s().voiceModel) quit(); start();
      turn = { id: ++n, mode: mode === 'hold' ? 'hold' : 'tap', from, at: now() }; op('begin', turn.mode, turn.id); sound(); warm(); tell({ text: '', ready }); return { ok: true };
    },
    /** A card has come, or is gone. */
    asks(on1) { cards = !!on1; if (cards) { if (turn && !turn.spoke && turn.next) { op('cancel', turn.id); over(); } return forCard(); } if (turn && turn.from === 'card') { op('cancel', turn.id); over(); tell({ text: '', final: true, rest: true, was: 'card' }); } resume(); return false; },
    /** A job begins in which a card may come: the engine is there in time. */
    near() { if (on() && !engine) { start(); sound(); } },
    speaking: () => !!speaking,
    /** Somebody is to be heard now, whether a microphone can be opened or not. */
    wants: () => !closed && !!(turn || hands()),
    /** “Turn on your microphone”: it can be talked to, and listens for its name. Null: that is so already. Otherwise { ok, why, error }, `why` only when a part has to be downloaded before. */
    async wakes() { if (hands() && s().voiceWake) return null; if (!s().voiceWake) { const r = await service.call('set', { voiceWake: true }); if (r && r.ok === false) return r; } return on() ? { ok: true, why: '' } : this.brings(s().voiceModel); },
    /** The key or button is still down. */
    hold() { if (turn && turn.mode === 'tap') { turn.mode = 'hold'; op('hold', turn.id); } },
    /** Key up: a short press, or a slow one before a word was said, was a tap, and goes on by itself. */
    release() { if (!turn || turn.ending) return; if (turn.mode === 'tap' && now() - turn.at < (turn.spoke ? 350 : 900)) return; this.done(); },
    done() { if (!turn || turn.ending) return; if (turn.next && !turn.spoke && keeps()) { this.cancel(); return; } /* a click ends the listening */ const { id } = turn; turn.ending = true; op('release', id); tell({ ending: true }); clearTimeout(ended); ended = setTimeout(() => op('finish', id), 400); if (ended.unref) ended.unref(); },
    cancel() { owed = ''; if (going) goes(false); if (!turn) return; if (turn.from === 'teach') { unteach(); return; } op('cancel', turn.id); over(); tell({ text: '' }); },
    micFailed(error) { if (sharp) { const x = sharp; sharp = null; x.lost(String(error || 'the microphone cannot be opened').slice(0, 200)); } if (!micOn) return; if (lesson) { lesson = null; emit({ kind: 'voice_teach', ended: true, error: String(error || 'The microphone cannot be opened.').slice(0, 200) }); known(); } op('cancel'); const was = turn; turn = null; clearTimeout(ended); wants = ''; one.drop('voice'); if (!hands()) sound(); broke(String(error || 'The microphone cannot be opened.').slice(0, 200), was); },
    /** The computer woke up, or another microphone is there: not after the next wait, now. */
    reopen() { if (closed || !(turn || hands())) return; clearTimeout(again); if (micOn) { mic(false); mic(true, !!sharp); heardAt = now(); } else { start(); sound(); tell({}); } },
    spoken,
    /** Learns the user's voice from four sentences they read out. The sound is gone as soon as each is over; a row of numbers stays, on this computer. */
    async teach() {
      if (!on()) return { ok: false, error: 'Turn on voice first.' }; if (lesson) return { ok: false, error: 'It is listening to you already.' }; if (isBusy()) return { ok: false, error: 'SwoopDive is working. Do this when it is done.' };
      if (!models.hasWho()) { let told = 0; try { await models.getWho((part) => { if (now() - told > 200) { told = now(); emit({ kind: 'voice_get', id: 'who', part }); } }); } catch (e) { emit({ kind: 'voice_get', id: 'who', ended: true }); return { ok: false, error: e.stopped ? '' : String((e && e.message) || e).slice(0, 200) }; } emit({ kind: 'voice_get', id: 'who', ended: true }); }
      if (closed || lesson) return { ok: false, error: '' }; if (turn) { op('cancel', turn.id); over(); } quiet(); start(); post({ op: 'who', file: models.whoFile }); if (engine.owned) op('owner', null); lesson = { voices: [], spelled: [], silent: 0, odd: 0 }; read(); return { ok: true };
    },
    stopTeach() { unteach(); return { ok: true }; },
    /** The voice is forgotten, and with it the part that tells voices apart. */
    forgetVoice() { unteach(); store.setVoice(null); store.set({ voiceOnly: false, voiceUsual: 0 }); known(); models.dropWho(); return { ok: true }; },
    /** After a change of settings, and at the start of the app. */
    apply() {
      if (engine && (engine.uses !== s().voiceModel || !on() || (engine.uses === 'precise' && (engine.calls !== s().callName || engine.names !== namesIn(speaks()).join())))) { if (turn) { turn = null; tell({ text: '' }); } quit(); } else if (engine) post({ op: 'language', precise: s().voiceModel === 'precise', lang: s().voiceLanguage });
      clearTimeout(again); misses = 0; known(); learnName(); if (hands()) start(); if (going && !stays()) { going = false; if (turn && turn.next && !turn.spoke && !theirs && !asked) { op('cancel', turn.id); over(); } } op('wake', !!hands()); sound(); changed(); tell({}); working(); resume();
    },
    /** The first page: how it is called from now on, and that all the voices come by themselves, or only the name. */
    async hello({ name = '', voices = true, language = '' } = {}) {
      const r = await service.call('set', { ...(String(name).trim() ? { callName: String(name) } : {}), welcomed: true, voiceAll: !!voices, ...(voices ? { voiceWake: true, ...(s().talks === 'off' ? { talks: 'always' } : {}) } : {}) }); if (r && r.ok === false) return r;
      if (voices) { const all = fill(this); if (LANGUAGES.includes(language) && language) Promise.resolve(all).then(() => (closed || s().voiceLanguage ? null : this.learns(language))).catch(() => {}); } return { ok: true, name: s().callName };
    },
    fill() { return fill(this); },
    info: () => ({ ...status(), whole: { on: !!s().voiceAll, left: s().voiceAll && models.talk && models.india ? lacks() : [], bytes: models.talk && models.india ? lacks().reduce((k, id) => k + sizeOf(id), 0) : 0 }, usable: on(), models: models.list(), getting: models.busy(), waits: models.waits ? models.waits() : [], natural: models.talk ? { ...models.talk(), voices: VOICES, india: models.india ? models.india() : null } : null, languages: LANGUAGES, name: s().callName, hearsName: s().callName === 'SwoopDive' || models.has('spot'), knowsMe: !!store.voice(), teaching: !!lesson }),
    /**
     * This language is understood from now on; '' finds out by itself which one is spoken. `least`: it need not be the only one, it only has to be one that is understood. A model that does not know it
     * gives way to one that does, and that one is fetched when it is not here yet.
     */
    async learns(lang, least = false) {
      const all = models.list(); const has = all.find((m) => m.id === s().voiceModel && m.has); const good = all.find((m) => m.id === 'precise'); const knows = (m) => (m.id === 'world' && good && good.has && (lang ? good.languages && good.languages.includes(lang) : least) ? false : lang ? !m.languages || m.languages.includes(lang) : least || !m.languages || m.languages.length > 30); const patch = least ? (s().voiceLanguage && lang && s().voiceLanguage !== lang ? { voiceLanguage: '' } : {}) : { voiceLanguage: lang };
      const to = has && knows(has) ? null : all.find((m) => m.has && knows(m)) || all.find((m) => m.id === 'precise' && knows(m)) || all.find(knows); if (to && to.has) Object.assign(patch, { voiceModel: to.id, voice: true });
      if (Object.keys(patch).length) { const r = await service.call('set', patch); if (r && r.ok === false) return r; } if (!to || to.has) return { ok: true };
      this.get(to.id).then((r) => told(r, `I am ready: ${lang ? 'I understand you in that language' : 'I understand 49 languages'} now.`)).catch(() => {});
      return { ok: true, why: `For that I need the listening part “${to.name}”. It is being downloaded now, ${Math.round(to.bytes / 1e6)} MB, once.` };
    },
    /**
     * This part is there from now on and in use: 'talk', the natural voices, or one that listens. What is missing is downloaded meanwhile, and the user hears when it is here. `lang`: the language it is wanted for, where
     * the settings name none; `only`: nothing is said when all of it was there.
     */
    async brings(id, { lang = '', only = false } = {}) {
      if (id !== 'talk') {
        const m = models.list().find((x) => x.id === (id || 'precise')); if (!m) return { ok: false, error: 'This version does not have that.' }; if (m.has) { const r = await service.call('set', { voice: true, voiceModel: m.id }); return r && r.ok === false ? r : { ok: true, why: '' }; }
        if (comes(m.id)) return { ok: true, why: 'That is being downloaded already.' }; this.get(m.id).then((r) => told(r, `The listening part “${m.name}” is ready.`)).catch(() => {}); return { ok: true, why: `I am downloading the listening part “${m.name}” now, ${mega(m)} MB, once.` };
      }
      if (!models.talk) return { ok: false, error: 'This version does not have that.' }; const tongue1 = s().answerLanguage || lang || s().voiceLanguage; const name = tongue1 ? languageOf(tongue1) || tongue1 : ''; const plain = tongue1 && !SPEAKS.has(tongue1) ? ` In ${name} the voice of this computer goes on reading, because the natural ones do not know it yet.` : '';
      const missing = [['talk', models.talk()], ...(models.india && needsIndia(tongue1) ? [['india', models.india()]] : [])].filter(([, m]) => !m.has); const r = await service.call('set', { ...(s().talks === 'off' ? { talks: 'always' } : {}), ...(s().talkVoice === 'system' ? { talkVoice: voiceFor(s().callName, VOICES[0].id, VOICES), voicePicked: false } : {}) }); if (r && r.ok === false) return r;
      if (!missing.length) return { ok: true, why: only ? '' : `I talk with a natural voice now.${plain}` }; if (missing.every(([k]) => comes(k))) return { ok: true, why: 'That is being downloaded already.' };
      Promise.all(missing.filter(([k]) => !comes(k)).map(([k]) => this.get(k))).then((all) => told(all.find((x) => !x.ok) || { ok: true }, HERE[tongue1] || 'The natural voices are here now. This is how I sound.')).catch(() => {}); const of = missing.some(([k]) => k === 'india') && missing.length === 1 ? `the natural voice for ${name}` : 'the natural voices';
      return { ok: true, why: `I am downloading ${of} now, ${missing.reduce((n, [, m]) => n + mega(m), 0)} MB, once.${missing.some(([k]) => k === 'talk') ? ' Using them means that you agree to their licence; it stands on the page Look and voice.' : ''}${plain}` };
    },
    natural: () => !!(models.talk && models.talk().has && s().talkVoice !== 'system'),
    /** `calls`: the natural voice is wanted for calls only; whether it talks back otherwise stays as the user has it. */
    async get(id, { calls = false } = {}) {
      let told = 0; get = models.get(id, (part) => { if (now() - told > 250) { told = now(); emit({ kind: 'voice_get', id, part }); } });
      try { await get; } catch (e) { emit({ kind: 'voice_get', id, ended: true }); return { ok: false, error: e.stopped ? '' : String((e && e.message) || e).slice(0, 200) }; }
      if ((id === 'talk' && calls) || id === 'india') { /* nothing else changes */ } else if (id === 'talk') { if (s().talks === 'off') store.set({ talks: 'always' }); if (s().talkVoice === 'system') store.set({ talkVoice: voiceFor(s().callName, VOICES[0].id, VOICES), voicePicked: false }); } else { store.set({ voice: true, voiceModel: id }); this.apply(); } emit({ kind: 'voice_get', id, ended: true }); return { ok: true };
    },
    stopGet(id) { models.stop(id || (models.busy() || {}).id); return { ok: true }; },
    drop(id) {
      if (id === 'india') gone = true; if (s().voiceAll) store.set({ voiceAll: false });
      if (id === 'talk' || id === 'india') { quiet(); if (mouth) mouth.quit(); models.drop(id); return { ok: true }; }
      if (s().voiceModel === id) { this.cancel(); quit(); }
      models.drop(id); const other = models.list().find((m) => m.has); if (s().voiceModel === id) store.set(other ? { voiceModel: other.id } : { voice: false }); this.apply(); return { ok: true };
    },
    close() { closed = true; if (sharp) forSnap(null); lesson = null; models.stop(); turn = null; quit(); if (mouth) mouth.close(); sound(); clearTimeout(later); clearTimeout(again); clearInterval(watch); clearTimeout(hush); clearTimeout(ended); },
  };
  return self;
}
/** What the precise model may expect to hear. A few words only: a long list makes it hear them everywhere. */
const HOTWORDS = 'SwoopDive, tab, Tab, Safari, Chrome';
/** The words the model listens for first: the name it answers to, and a few names it would write wrong. In a language with letters of its own the English ones only get in the way. */
const heeds = (name, lang, open = false) => { const own = namesIn(lang); return [...(own.length && !open ? [name] : [...(name === 'SwoopDive' ? [] : [name]), HOTWORDS]), ...own].join(', '); };
module.exports = { createVoice, mayListen, LANGUAGES };
