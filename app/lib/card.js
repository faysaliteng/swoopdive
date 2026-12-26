'use strict';
/**
 * The card at the top of the screen: one line with what is about to happen, "Don't" and "Allow". It is there for a question that waits, and for the seconds in which a step can be stopped. What it says comes from what the
 * code has read (`asks` of the event: { kind, title, detail, waits, ms, more }), not from the AI. One card at a time; an answer counts for the card that was seen, and only after it was there for a moment.
 */
const { answerOf } = require('./answers');
const SEEN = 300; // ms: a click that was meant for something else does not hit a card that has just come
const DOES = { Pay: 'Pays', Send: 'Sends', Delete: 'Deletes', Quit: 'Quits', Run: 'Runs', Post: 'Posts', Publish: 'Publishes', Submit: 'Submits', Order: 'Orders', Buy: 'Buys', Close: 'Closes', Empty: 'Empties', Remove: 'Removes', Replace: 'Replaces', Throw: 'Throws', Use: 'Uses', Go: 'Goes', Do: 'Does', Type: 'Types', Force: 'Force', Move: 'Moves', Share: 'Shares', Book: 'Books', Answer: 'Answers', Click: 'Clicks', Press: 'Presses' };
const cut = (t, n) => { const s = String(t || '').replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n - 1).replace(/[\s,;:.–-]+$/u, '')}…` : s; };
/** A title has room for a few lines, and the seconds stand at its end: a long subject in quotation marks gives way first, then a word longer than a line loses its middle. To whom it goes, and the type of a file, can always be read. */
const signs = (t) => [...new Intl.Segmenter().segment(t)].map((x) => x.segment); const mid = (w, n) => { const l = signs(w); return l.length > n ? `${l.slice(0, Math.ceil((n - 1) * 0.6)).join('')}…${l.slice(-Math.floor((n - 1) * 0.4)).join('')}` : w; };
const fits = (t) => { let s = String(t || '').replace(/\s+/g, ' ').trim(); if (signs(s).length > 76) s = s.replace(/“([^”]*)”/u, (_, q) => `“${cut(q, 30)}”`); return cut(s.split(' ').map((w) => mid(w, w.includes('@') ? 42 : 31)).join(' '), 92); };
const big = (t) => t.replace(/^\p{Ll}/u, (c) => c.toUpperCase()); const bare = (t, end = '?？؟।!！:：') => String(t || '').trim().replace(new RegExp(`[${end}]+$`, 'u'), '');

/** What the card says. Without a title nothing was read, because the AI asks before it is there: then its question itself is the title. */
function cardOf(e) {
  const a = e.asks || {}; const waits = a.waits === undefined ? !e.ms : !!a.waits; const ms = waits ? 0 : Number(a.ms || e.ms) || 3000; const kind = a.kind || e.waits || e.category || ''; const all = waits && a.more ? 'Yes to all' : '';
  if (!a.title && e.kind === 'ended') { const said = String(e.message || '').replace(/\s+/g, ' ').trim().split(/(?<=[.!?।？！。؟])\s+/u); const at = said.reduce((x, t, i) => (/[?？؟]["”»)]?$/u.test(t) ? i : x), -1); const own = at >= 0 && signs(said[at]).length <= 90; return { kind: 'asks', about: kind, title: own ? said[at] : { send: 'Send this?', pay: 'Pay this?', delete: 'Delete this?' }[kind] || 'Do this?', more: cut((own ? said.slice(Math.max(0, at - 2), at) : said.slice(-2)).join(' '), 160), ms: 0, no: 'Don’t', yes: 'Allow', all }; }
  const what = fits(big(a.title ? bare(a.title) : bare(String(e.reason || e.command || 'Do this').replace(/^About to /i, ''), '?？؟.।。!！:：')));
  return { kind: waits ? 'asks' : 'soon', about: kind, title: waits ? `${what}?` : `${what.replace(/^Force quit\b/, 'Force-quits').replace(/^\p{L}+/u, (w) => DOES[w] || w)} in {s} s`, more: cut(a.detail || '', 160), ms, no: 'Don’t', yes: waits ? 'Allow' : 'Allow now', all };
}

/**
 * show(card or null), ear(on): the microphone may listen for the answer; hint(): may the card say that it listens; sending: src/sending.js.
 */
function createCards({ show, ear = () => {}, sending = null, now = Date.now, timer = setTimeout }) {
  let card = null; let n = 0; let done = () => {}; let late = null; let others = 0;
  function close(answer = '') { if (!card) return false; clearTimeout(late); const f = done; card = null; done = () => {}; ear(false); show(null); f(answer); return true; }
  /** A new card takes the place of the one before, whose question is over then. `reads`: it goes by itself after so many ms, whatever it says. `failed`: it cannot be seen, so the question is asked in another way; nobody has answered it then. */
  function open(c, then = () => {}, { listens = true, reads = 0, where = null, failed = () => {} } = {}) { close(); const id = ++n; card = { ...c, id, at: now() }; done = then; others = 0; Promise.resolve(show(card, where)).then((ok) => { if (ok !== false || !card || card.id !== id) return; done = () => {}; close(); failed(); }); if (listens && c.no) ear(true); if (reads) { const mine = card.id; late = timer(() => { if (card && card.id === mine) close(); }, reads); if (late && late.unref) late.unref(); } return card.id; }
  /** A click on a button of the card with this number. */
  function press(id, what) { if (!card || card.id !== id) return { ok: false, why: 'gone' }; if (now() - card.at < SEEN) return { ok: false, why: 'new' }; if (!['yes', 'no', 'all'].includes(what) || !card[what]) return { ok: false, why: 'none' }; close(what); return { ok: true, answer: what }; }
  /** Something was said while a card is there; `since`: when it began, so that a "yes" to something before counts for nothing. Null: no card, or nothing for it. */
  function heard(text, since = now()) {
    if (!card || !card.no || !sending) return null; const a = answerOf(text, { kind: card.about, all: !!card.all, sending }); if (a.is === 'stop') { close('no'); return { is: 'stop', more: false }; }
    if (!a.is || (a.is !== 'no' && since < card.at)) { others++; return { is: '', more: a.more }; } close(a.is); return a;
  }
  const means = (t) => !!card && !!card.no && !!sending && !!answerOf(t, { kind: card.about, all: !!card.all, sending }).is;
  /** Somebody speaks: may that be for the card, so that its time stands still? The first sound of a voice may, and a few words; a whole sentence, and after one of those the next sound, is a talk, a song or the television: there only words that are an answer. */
  function meant(text = '') { if (!card || !card.no) return false; const t = String(text).trim(); if (t && means(t)) return true; if (others) return false; const long = /[\u0e00-\u0e7f\u3040-\u30ff\u3400-\u9fff]/.test(t) ? t.length / 2 : t.split(/\s+/).length; return long <= 6; }
  /** The card is on the screen now: from here on it counts how long it was seen. */
  function seen(id) { if (card && card.id === id) card.at = now(); }
  return { open, close, press, heard, seen, means, meant, kind: () => (card ? card.kind : ''), card: () => card, id: () => (card ? card.id : 0) };
}
/**
 * Has the card to show this event? 'soon': the seconds in which a step can be stopped, which the engine itself keeps; 'asks': a question that waits, and only one the user has chosen to be asked: with everything allowed no card
 * ever waits for them; 'tells': the computer's own question, where they want to answer that themselves; '' : it stays in the box and the bar, as what the AI itself announces does.
 */
function cardFor(e, s = {}) {
  if (e.kind === 'confirm_pill') return e.byAI ? '' : 'soon'; if (e.kind === 'system_asks') return s.systemQuestions === false ? 'tells' : ''; const kind = e.kind === 'ended' ? e.waits : (e.asks && e.asks.kind) || e.category; if (e.kind === 'confirm') return s.approvals === 'ask' || (['delete', 'quit'].includes(kind) && s.deleteAsk === 'always') ? 'asks' : '';
  if (e.kind !== 'ended' || !['send', 'pay', 'delete'].includes(e.waits)) return ''; if (s.approvals === 'ask' || e.careful) return 'asks'; return (kind === 'delete' ? s.deleteAsk === 'always' : s.sends === 'ask' || (kind === 'pay' && !!s.payAsk && s.payAsk !== 'never')) ? 'asks' : '';
}
module.exports = { createCards, cardOf, cardFor, SEEN };
