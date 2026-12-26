'use strict';
/**
 * What the log on the Job page is told of a job's steps. The engine says a step the moment it is done (`step`, for the box beside the work), and all steps of one answer of the AI once more
 * when that answer is through (`action`). The log takes each step when it happens, with the time it has then, and leaves out the second telling. What has no first telling (a plan, a mark) comes as it did.
 */
const verb = (t) => String(t || '').split(' ')[0].toLowerCase();
function createLiveLog() {
  let told = [];
  return (e) => {
    if (e.kind === 'started') told = [];
    if (e.kind === 'step') { if (!e.did) return null; told.push(e.did); return { at: e.at, kind: 'action', command: e.did, text: e.did, ms: null, ok: e.ok !== false, ...(e.why ? { why: e.why } : {}), ...(e.held ? { held: true } : {}) }; }
    if (e.kind === 'action') { const t = e.text || e.command; let i = told.indexOf(t); if (i < 0) i = told.findIndex((x) => verb(x) === verb(t)); if (i >= 0) { told.splice(i, 1); return null; } }
    return e;
  };
}
module.exports = { createLiveLog };
