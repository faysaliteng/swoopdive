'use strict';
/** Electron's utilityProcess for a plain Node: the worker finds the port it knows. */
if (process.env.STEADY) { let n = 1; Date.now = () => ++n; } // see examples/steady.rs
process.parentPort = { on: (kind, f) => process.on(kind, (m) => f({ data: m })), postMessage: (m) => { if (process.connected) process.send(m); } }; process.on('disconnect', () => process.exit(0)); require(process.argv[2]);
