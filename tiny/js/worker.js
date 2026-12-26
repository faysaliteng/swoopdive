'use strict';
/** worker_threads: one file of the engine in a worker of its own, over the same bridge (unpacking a speech model takes a while). */
function start(file, workerData, to) {
  const w = new Worker(`${self.location.pathname}?part`); let over = false; const { queue } = require('./bridge'); const end = (code) => { if (over) return; over = true; w.terminate(); queue(() => to.emit('exit', code)); };
  w.onmessage = (e) => { const m = e.data; if (m.over) { if (m.error) to.emit('error', new Error(m.error)); end(m.error ? 1 : 0); } else to.emit('message', m.m); }; w.onerror = (e) => { to.emit('error', new Error(e.message || 'the worker broke off')); end(1); }; w.postMessage({ file, workerData }); return { stop: () => end(1) };
}
module.exports = { start };
