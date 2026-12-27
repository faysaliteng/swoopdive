'use strict';
/** The camera lives in this window, as the microphone does, and is open only while the app asks for a picture. What it sees goes in small pictures to the box beside the work, so that the user can see what they show. */
(() => {
  const api = window.swoopdive; let cam = null; const big = document.createElement('canvas'); const small = document.createElement('canvas'); const look = document.createElement('canvas');
  const put = (c, v, wide) => { const k = Math.min(1, wide / Math.max(v.videoWidth, v.videoHeight)); c.width = Math.max(1, Math.round(v.videoWidth * k)); c.height = Math.max(1, Math.round(v.videoHeight * k)); const g = c.getContext('2d', { willReadFrequently: c === look }); g.drawImage(v, 0, 0, c.width, c.height); return g; };
  /** How sharp the picture is, and how light: a hand that moves, or a camera that is still waking up, gives a worse one. */
  function worth(v) { const g = put(look, v, 320); const { width: w, height: h } = look; const d = g.getImageData(0, 0, w, h).data; let sum = 0; let light = 0; let n = 0; const at = (x, y) => { const i = (y * w + x) * 4; return d[i] * 0.3 + d[i + 1] * 0.6 + d[i + 2] * 0.1; }; for (let y = 1; y < h - 1; y += 2) for (let x = 1; x < w - 1; x += 2) { const c = at(x, y); const l = 4 * c - at(x - 1, y) - at(x + 1, y) - at(x, y - 1) - at(x, y + 1); sum += l * l; light += c; n++; } return { sharp: sum / Math.max(1, n), light: light / Math.max(1, n) }; }
  function shut() { if (!cam) return; const c = cam; cam = null; clearInterval(c.timer); if (c.stream) for (const t of c.stream.getTracks()) t.stop(); c.video.srcObject = null; c.video.remove(); }
  const why = (e) => (e.name === 'NotAllowedError' || e.name === 'SecurityError' ? 'SwoopDive may not use the camera. Turn it on under Permissions.' : e.name === 'NotFoundError' || e.name === 'OverconstrainedError' || e.name === 'NotSupportedError' ? 'This computer has no camera that I can use.' : e.name === 'NotReadableError' || e.name === 'AbortError' ? 'The camera is in use by another program.' : 'The camera cannot be opened.');
  const rest = (ms) => new Promise((r) => { setTimeout(r, ms); });
  async function open(id) {
    shut(); const video = document.createElement('video'); video.muted = true; video.playsInline = true; video.autoplay = true; video.className = 'eye'; const mine = cam = { id, video, stream: null, timer: null, ready: null };
    mine.ready = (async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw Object.assign(new Error(), { name: 'NotFoundError' });
      const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { width: { ideal: 1920 }, height: { ideal: 1080 }, facingMode: 'user' } }); if (cam !== mine) { s.getTracks().forEach((t) => t.stop()); return false; }
      mine.stream = s; document.body.append(video); video.srcObject = s; s.getVideoTracks()[0].addEventListener('ended', () => { if (cam === mine) { shut(); api.call('cameraFailed', { id, error: 'The camera was unplugged.' }); } }); video.play().catch(() => {});
      for (let i = 0; i < 160 && cam === mine && !(video.videoWidth && video.readyState >= 2); i++) await rest(50); if (cam !== mine) return false; if (!video.videoWidth) throw new Error();
      const send = () => { if (cam !== mine) return; put(small, video, 320); api.call('cameraSees', { id, frame: small.toDataURL('image/jpeg', 0.6) }); }; send(); mine.timer = setInterval(send, 160);
      // It begins dark and out of focus: it is waited for until the light stays as it is, at least a moment and at most a second and a half.
      let was = -1; for (let i = 0; i < 12 && cam === mine; i++) { await rest(120); const l = worth(video).light; if (i >= 3 && was >= 0 && l > 8 && Math.abs(l - was) < Math.max(2, was * 0.04)) break; was = l; } return cam === mine;
    })(); mine.ready.catch((e) => { if (cam !== mine) return; shut(); api.call('cameraFailed', { id, error: why(e || {}) }); });
  }
  /** The sharpest of a few pictures that come one after the other. */
  async function take(id) {
    const mine = cam; if (!mine || mine.id !== id) return; let ok = false; try { ok = await mine.ready; } catch (_) { return; } if (!ok) return; let best = null;
    for (let i = 0; i < 5 && cam === mine; i++) { if (i) await rest(80); const w = worth(mine.video); if (!best || w.sharp > best.sharp * 1.05) { put(big, mine.video, 1568); best = { sharp: w.sharp, data: big.toDataURL('image/jpeg', 0.9), width: big.width, height: big.height }; } }
    if (cam !== mine || !best) return; shut(); api.call('cameraTook', { id, data: best.data, width: best.width, height: best.height });
  }
  api.on((e) => { if (!e || e.kind !== 'camera') return; if (e.take) take(e.id); else if (e.on) open(e.id); else shut(); });
})();
