'use strict';
/**
 * How much of our own sentence somebody had heard when they began to speak over it. The time that ran says it, with the pace of the sentences before it that were said to
 * their end, for each language by itself. Without this the AI takes for known what was never heard.
 */
const PACE = 15; // letters in a second, until a sentence has been said to its end
function createHeard({ now = Date.now } = {}) {
  const paces = new Map(); let cur = null; let cut = null;
  return {
    begins(text, lang = '') { cur = { text: String(text || ''), lang, at: now() }; cut = null; },
    /** Said to its end: the pace is learned from it. */
    ends() { if (cur) { const s = (now() - cur.at) / 1000; const p = cur.text.length / s; if (cur.text.length > 30 && p > 4 && p < 40) paces.set(cur.lang, paces.has(cur.lang) ? paces.get(cur.lang) * 0.6 + p * 0.4 : p); } cur = null; },
    /** Broken off. */
    breaks() { if (!cur) return; const n = Math.floor(((now() - cur.at) / 1000) * (paces.get(cur.lang) || PACE)); cut = { text: cur.text, n, at: now() }; cur = null; },
    /** Told once, with what they said then. '' when nothing was broken off, or nearly all of it was heard. */
    told() {
      const c = cut; cut = null; if (!c || now() - c.at > 30000 || c.text.length < 40 || c.n >= c.text.length * 0.85) return '';
      const got = c.text.slice(0, c.n).replace(/\S*$/, '').trim(); const rest = c.text.slice(got.length).trim().slice(0, 300);
      return got ? `They spoke over you. Of what you were saying they had heard about as far as “…${got.slice(-80)}”. This they have not heard: “${rest}”. If it still matters, say it again in short.` : `They spoke over you before anything could be understood. They have not heard: “${rest}”.`;
    },
  };
}
module.exports = { createHeard };
