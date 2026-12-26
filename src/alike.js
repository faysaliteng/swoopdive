'use strict';
/**
 * A name that was spoken and heard almost right: "count op" for "Count up". Only one letter of one word may have been taken for another, the rest has to be as it stands on the button. What turns the meaning round ("volume off",
 * "unlock"), a number and a name ("Chat with Anna") are never guessed: rather nothing is pressed, and the user says it once more.
 */
const wordsOf = (t) => String(t || '').normalize('NFKC').split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean); const low = (t) => t.toLowerCase();
const SURE = new Set('on off of up down in out left right yes no not start stop next back more less first last open close show hide all none new old add lock mute join leave ten two one six'.split(' '));
const oneLetter = (a, b) => a.length === b.length && [...a].filter((c, i) => c !== b[i]).length === 1;
function alike(heard, label) {
  const a = wordsOf(heard).map(low); const b = wordsOf(label); if (a.length < 2 || a.length !== b.length) return false; // one word alone may be a name
  const other = a.map((w, i) => i).filter((i) => a[i] !== low(b[i])); if (other.length !== 1) return false; const i = other[0]; if (!b.some((w) => /^\p{Ll}/u.test(w)) || (i > 0 && !/^\p{Ll}/u.test(b[i]))) return false; // "Call Anne", "Anne Miller", "Chat with Anne"
  return !SURE.has(a[i]) && !/\p{N}/u.test(a[i] + b[i]) && oneLetter(a[i], low(b[i]));
}
// More that has to be heard exactly than what gate.js asks about: nobody should be signed out, hung up on or have a file replaced by a misheard word.
const EXACT = /\b(?:sign|log|replace|overwrite|sell|buy|order|cancel|hang|call|accept|approve|confirm|allow|agree|reject|decline|ban|block|report|leave|reset|erase|remove|discard|live|sync|install|uninstall|shut|close|end)\b/i;
/** The one of these names that was meant, or ''. `risky`: what must be said and heard exactly. */
function meantOf(heard, names, risky = () => false) { const l = [...new Set(names)].filter((n) => alike(heard, n)); return l.length === 1 && !EXACT.test(l[0]) && !risky(l[0]) ? l[0] : ''; }
module.exports = { alike, meantOf };
