// macOS only (tiny/src/mac.rs, asks): the page says that it asks for the microphone, and that it was answered. One word after the other, or an old "answered" could undo a new "asks".
(() => {
  // On the prototype: what is put on navigator.mediaDevices itself WebKit may forget while no script holds it.
  const p = window.MediaDevices && MediaDevices.prototype; if (!p || !p.getUserMedia) return; const real = p.getUserMedia; let open = 0; let last = Promise.resolve();
  const tell = (on) => { last = last.then(() => fetch('/~mic', { method: 'POST', body: on ? '1' : '0' })).catch(() => {}); return last; };
  p.getUserMedia = async function getUserMedia(c) { open += 1; if (open === 1) await tell(true); try { return await real.call(this, c); } finally { open -= 1; if (!open) tell(false); } };
})();
