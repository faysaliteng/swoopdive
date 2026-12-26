'use strict';
/** Electron's side of tests/electron.rs: it opens the lines of SEAL_THEIRS, seals SEAL_TEXT, and on the Mac lets Rust look at it from inside. Made-up texts under a made-up name; no window. */
const { app, safeStorage } = require('electron'); const fs = require('fs'); const E = process.env;
if (!/^Seal Probe/.test(E.SEAL_NAME || '')) { process.stdout.write('{"e":"only for the tests"}\n'); process.exit(1); }
app.setName(E.SEAL_NAME); app.setPath('userData', E.SEAL_DATA); if (app.setActivationPolicy) app.setActivationPolicy('prohibited');
app.whenReady().then(() => {
  const r = { theirs: [] }; const open = (l) => { try { return safeStorage.decryptString(Buffer.from(l, 'base64')); } catch (e) { return `! ${e.message}`; } }; const lines = (f) => fs.readFileSync(f, 'utf8').split('\n').filter(Boolean);
  const first = () => { if (E.SEAL_INSIDE) process.dlopen({ exports: {} }, E.SEAL_INSIDE); };
  try {
    if (E.SEAL_RUST_FIRST) first(); // then the entry is made by Rust
    r.ok = safeStorage.isEncryptionAvailable(); r.store = safeStorage.getSelectedStorageBackend ? safeStorage.getSelectedStorageBackend() : ''; if (E.SEAL_THEIRS) r.theirs = lines(E.SEAL_THEIRS).map(open);
    r.sealed = [E.SEAL_TEXT, 'x'.repeat(4096), '0123456789abcdef'].map((t) => safeStorage.encryptString(t).toString('base64')); if (E.SEAL_IN) fs.writeFileSync(E.SEAL_IN, `${r.sealed.join('\n')}\n`);
    if (E.SEAL_INSIDE && !E.SEAL_RUST_FIRST) first(); if (E.SEAL_OUT) { r.inside = lines(E.SEAL_OUT); r.theirs.push(open(r.inside[r.inside.length - 1])); }
  } catch (e) { r.e = e.message; }
  process.stdout.write(`${JSON.stringify(r)}\n`, () => app.quit());
});
