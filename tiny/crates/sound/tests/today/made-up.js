'use strict';
const { ipcRenderer } = require('electron'); const Real = window.AudioContext; const nowhere = { sinkId: { type: 'none' } }; // no loudspeaker is opened
window.AudioContext = class extends Real { constructor(o) { super({ ...o, ...nowhere }); } }; window.ear = { sound: (x) => ipcRenderer.send('sound', x), over: (why) => ipcRenderer.send('failed', why) };
let from = null; let to = null; const both = [100, 440, 1000, 2000, 3000, 4000, 5000, 6000, 7000, 7200, 7500, 8500, 9000, 10000, 12000]; const long = 0.5;
Object.defineProperty(navigator, 'mediaDevices', { value: { getDisplayMedia: async () => { from = new Real({ sampleRate: 48000, ...nowhere }); await from.resume(); to = from.createMediaStreamDestination(); const s = to.stream; return { getVideoTracks: () => [], getAudioTracks: () => s.getAudioTracks() }; } } });
window.play = () => {
  const tones = [...both.map((hz, i) => ({ at: i * long, hz, left: 0.5, right: 0.5 })), { at: both.length * long, hz: 1000, left: 0.5, right: 0 }, { at: (both.length + 1) * long, hz: 1000, left: 0, right: 0.5 }, { at: (both.length + 2) * long, hz: 1000, left: 0.5, right: -0.5 }]; const n = tones.length * long * 48000; const b = from.createBuffer(2, n, 48000);
  for (const t of tones) for (const [c, k] of [[0, t.left], [1, t.right]]) { const d = b.getChannelData(c); for (let i = 0; i < long * 48000; i++) d[Math.round(t.at * 48000) + i] = k * Math.sin((2 * Math.PI * t.hz * i) / 48000); }
  const s = from.createBufferSource(); s.buffer = b; s.connect(to); s.start(from.currentTime + 0.3); return { long: tones.length * long + 0.3, tones };
};
