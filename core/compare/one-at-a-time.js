'use strict';
/** The turn, with a clock and a sleep of ours: files of our own in the temporary folder, left behind in every way that can happen. */
const fs = require('fs'); const os = require('os'); const path = require('path');
module.exports = ({ pick, int, rnd }) => Array.from({ length: 150 }, (_, i) => {
  const s = { left: pick(['none', 'none', 'mine', 'dead', 'late', 'cold', 'broken', 'empty', 'old']), waitMs: pick([0, 200, 900]), stopAt: pick([0, 0, 2]), age: int(0, 90000), beat: rnd() < 0.5, step: pick([0, 40, 5000]), up: pick([1e6, 10]) };
  return { name: `turn ${JSON.stringify(s)}`, run: async (m) => {
    const file = path.join(os.tmpdir(), `swoopdive-compare-${process.pid}-${i}.turn`); let t = Date.now(); const start = t; let naps = 0; const pid = s.left === 'dead' ? 999999 : process.pid;
    if (s.left === 'broken') fs.writeFileSync(file, '{"pid":'); else if (s.left === 'empty') fs.writeFileSync(file, ''); else if (s.left !== 'none') fs.writeFileSync(file, JSON.stringify({ pid, id: 'x', until: s.left === 'late' ? t - 1 : t + 1e7, ...(s.beat ? { beat: 1 } : {}) }));
    if (s.left !== 'none' && ['cold', 'old', 'broken'].includes(s.left)) { const d = new Date(t - s.age); fs.utimesSync(file, d, d); }
    try {
      const give = await m.takeTurn({ file, waitMs: s.waitMs, now: () => t, up: () => s.up, sleep: async (ms) => { naps++; t += ms + s.step; }, stop: () => !!s.stopAt && naps >= s.stopAt }); let held = null;
      if (typeof give === 'function') { try { const j = JSON.parse(fs.readFileSync(file, 'utf8')); held = [Object.keys(j), j.pid === process.pid, /^\d+-[a-z\d]+$/.test(j.id), j.until - t, (fs.statSync(file).mode & 0o777).toString(8)]; } catch (e) { held = e.code || e.name; } give(); }
      return { got: typeof give, naps, held, there: fs.existsSync(file), passed: t - start };
    } finally { try { fs.unlinkSync(file); } catch (_) {} }
  } };
});
