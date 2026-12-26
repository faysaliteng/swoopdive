// macOS only (tiny/src/mac.rs, asks): the page says that it asks for the microphone, and that it was answered. One word after the other, or an old "answered" could undo a new "asks".
(() => {
  const m = navigator.mediaDevices; if (!m || !m.getUserMedia) return; const real = m.getUserMedia.bind(m); let open = 0; let last = Promise.resolve();
  const tell = (on) => { last = last.then(() => fetch('/~mic', { method: 'POST', body: on ? '1' : '0' })).catch(() => {}); return last; };
  m.getUserMedia = async (c) => { open += 1; if (open === 1) await tell(true); try { return await real(c); } finally { open -= 1; if (!open) tell(false); } };
})();
