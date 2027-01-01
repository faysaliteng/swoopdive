'use strict';
/**
 * A call whose button the AI of a job has pressed with the hands, for as long as no talk has taken it over: when the job is stopped, that call ends with it. The live hands tell of the press, and whether a call was on before (src/live-loop.js):
 * one that the user was in already is none of this job and stays. Where that could not be seen nothing is pressed, and the user is told.
 */
const { otherPage } = require('../../src/call-place');
/** `had`: what the job knew of such a call before. `e`: { app, page, on: a state, '' for no call, null when it could not be read, at }. `spoken`: on a page that is not for calls only a button that speaks of a call is pressed, for "Finish" or "Kapat" can belong to anything there. A second press on a call of our own ("Call", then "Voice call" in its menu) is still our own. */
const pressed = (had, e) => (had && had.on === '' && e.on !== '' ? { ...had, at: e.at } : { place: { app: String(e.app || ''), page: String(e.page || ''), ...(otherPage(e) ? { spoken: true } : {}) }, at: e.at, on: e.on === 'rings' ? null : e.on }); // somebody else rang just then: whose call is there later cannot be told
/** `end`: ends it and finds out whether it is gone → 'gone', 'open' or 'unsure' (call-voice.js). `tell`: for the user, when it is not known to be gone. `asked`: has the user spoken of a call at all? Otherwise a button that was only called like that is no reason to tell them of a call. */
async function hangUp(rung, { end, tell, asked = true }) { if (!rung || rung.on) return 'gone'; const how = rung.on === null ? 'unsure' : await Promise.resolve(end({ place: rung.place, at: rung.at })).catch(() => 'unsure'); if (how === 'open' || (how !== 'gone' && asked)) tell(how, `call in ${rung.place.app || 'the program'}`); return how; }
module.exports = { pressed, hangUp };
