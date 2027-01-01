'use strict';
/**
 * Ends a call that SwoopDive has made, and finds out whether it is gone. Between the press and the window of the call lies a second or more: a look that finds no call in that time proves nothing, and the other side would
 * be rung although the user has said stop. A window that could not be read proves nothing either.
 */
const SHOWS = 8000; // so long after the press the window of the call may still come
/**
 * `look`: → what stands on the screen: a state, '' for no call, null when it could not be read. `hangUp`: presses the button that ends it → { ok }. `at`: when the button for the call was pressed, 0: long ago.
 * `seen`: was the call on the screen? `other`: is what stood there in the last look somebody else who calls, and nothing of ours? → 'gone'; 'open': it is there and does not end; 'unsure': it could not be told.
 */
async function endCall({ look, hangUp, at = 0, seen = false, other = () => false, sleep, now = Date.now }) {
  const t0 = now(); let tries = 0; let last = 0; let hung = false; const press = async () => { tries++; last = now(); const r = await Promise.resolve().then(hangUp).catch(() => null); if (r && r.ok) seen = hung = true; };
  for (await press(); ;) {
    const s = await look(); if (s === '' && (seen || now() - at > SHOWS)) return 'gone'; if (s && hung && other()) return 'gone'; // ours was ended, and now somebody else calls
    if (s && !seen) { seen = true; tries = 0; await press(); } // it has only just come
    else if (seen && now() - last > 2500) { if (tries > 2) return s ? 'open' : 'unsure'; await press(); } else if (!seen && s === null && now() - Math.max(at, t0) > SHOWS) return 'unsure'; else await sleep(150);
  }
}
module.exports = { endCall, SHOWS };
