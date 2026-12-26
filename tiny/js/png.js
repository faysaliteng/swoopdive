'use strict';
/** The package `pngjs`, as far as src/perceive.js uses it: Rust reads and writes the pictures. */
const { bridge, buf } = require('./node');
module.exports = { PNG: { sync: {
  read: (b) => { const r = bridge.now('image.read', {}, new Uint8Array(b.buffer, b.byteOffset, b.byteLength)); return { width: r.v.width, height: r.v.height, data: buf(r.body), gamma: 0 }; },
  write: (p) => buf(bridge.now('image.png', { width: p.width, height: p.height }, new Uint8Array(p.data.buffer, p.data.byteOffset, p.data.byteLength)).body),
} } };
