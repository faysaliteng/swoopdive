'use strict';
/**
 * The bar, or the voice button, when nobody uses it: after the time the user has chosen it shrinks to a small round button at the edge, and is there again, whole, when the mouse comes to that. While it is written in,
 * spoken to, asks, works or stands by, it stays as it is.
 *
 * after() after how many ms, 0: never · used() it is in use now · seen() the window is there · small() it is the small button now · at() where the mouse is on it, or null · go(small) does it
 */
function makeShrink({ after, used, seen, small, at, go, now = Date.now, rest = 150 }) {
  let last = now(); let read = 0; let since = 0; let lies = null;
  /** Something happens in it; there is something to read for `ms`. */
  const use = (ms = 0) => { last = now(); read = Math.max(read, last + ms); };
  return {
    at, use,
    /** Asked about three times a second. */
    look() { if (!seen() || small()) { last = now(); return; } const ms = after(); if (!ms || used() || at()) { last = now(); return; } if (now() - last >= ms && now() >= read) { read = 0; go(true); } },
    /** It is the small button from now on. A mouse that lies there already, or has just put it there, has not come to it: it opens nothing until it moves, or the bar would come and go all night. */
    shrunk(p) { since = 0; lies = p || null; },
    /** Where the mouse is on the small button, or null: it opens where the mouse stays for a moment, not under one that only passes. */
    hover(p) { if (!p) { since = 0; lies = null; return; } if (lies) { if (Math.hypot(p.x - lies.x, p.y - lies.y) < 3) return; lies = null; } if (!since) { since = now(); return; } if (now() - since >= rest) { since = 0; go(false); } },
  };
}
module.exports = { makeShrink };
