// The start page without its show: the file for this computer, the newest version, the films, the voices and the model of the memory.
(() => {
  const all = (q, of = document) => [...of.querySelectorAll(q)]; const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const make = (tag, set = {}, ...inner) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(set)) if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v); e.append(...inner); return e; };

  // Downloads
  const repo = 'faysaliteng/swoopdive'; const ua = navigator.userAgent; const small = /iPhone|iPad|Android/i.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1);
  const files = all('[data-file]'); const heads = all('[data-get]'); const cards = all('[data-card]');
  // The button of the computer that looks at the page stands first and leads straight to its file; its card below stands first too.
  const choose = (sys, kind) => {
    const a = files.find((f) => f.dataset.file === kind); const card = cards.find((c) => c.dataset.card === sys); const b = heads.find((h) => h.dataset.get === sys);
    if (card) { for (const c of cards) c.classList.toggle('yours', c === card); card.parentNode.prepend(card); }
    if (!b) return; b.parentNode.prepend(b); if (sys === 'windows') return; // the Store's badge looks as Microsoft wants it
    b.className = 'button'; b.querySelector('span').textContent = sys === 'mac' ? 'Download for Mac' : 'Download for Linux'; const old = b.querySelector('small'); if (old) old.remove();
    if (a) { b.href = a.href; if (a.dataset.size) b.append(make('small', { textContent: a.dataset.size })); }
  };
  const own = async () => {
    if (small) return;
    if (/Windows/.test(ua)) return choose('windows', 'store');
    if (/Linux/.test(ua)) return choose('linux', /aarch64|arm64/i.test(ua) ? 'linux-arm64.deb' : 'linux-amd64.deb');
    if (!/Mac/.test(ua)) return;
    // Browsers do not say which chip a Mac has, except those that can be asked. Without an answer you choose below.
    const d = navigator.userAgentData && navigator.userAgentData.getHighEntropyValues ? await navigator.userAgentData.getHighEntropyValues(['architecture']).catch(() => null) : null;
    choose('mac', d && d.architecture === 'arm' ? 'mac-arm64.dmg' : d && d.architecture === 'x86' ? 'mac-x64.dmg' : '');
  };
  const newest = async () => {
    const r = await fetch(`https://api.github.com/repos/${repo}/releases/latest`); if (!r.ok) return; const v = await r.json(); const n = String(v.tag_name || '').replace(/^v/, ''); if (!/^\d+\.\d+\.\d+$/.test(n)) return;
    const live = files.filter((a) => !a.dataset.own); // a file with a version of its own stays where it points to
    for (const a of live) { const f = (v.assets || []).find((x) => x.name === `SwoopDive-${n}-${a.dataset.file}`); if (!f) return; a.dataset.next = f.browser_download_url; a.dataset.bytes = f.size; }
    for (const a of live) if (a.dataset.next.startsWith(`https://github.com/${repo}/`)) a.href = a.dataset.next;
    for (const s of all('[data-version]')) s.textContent = n;
    // How large each file is stands in the release, so nobody has to write it down.
    for (const a of live) { const n = a.dataset.bytes / 1e6; if (!(n > 0)) continue; a.dataset.size = `${n < 10 ? n.toFixed(1) : Math.round(n)} MB`; const s = a.querySelector('.size') || make('span', { className: 'size' }); s.textContent = a.dataset.size; a.append(s); }
  };
  if (heads.length) own().then(newest).then(own).catch(() => {});

  // Films: a picture first. The film itself is fetched when it is seen, or asked for.
  const saving = navigator.connection && navigator.connection.saveData; const seen = 'IntersectionObserver' in window;
  const open = (fig, asked) => {
    if (fig.video) return fig.video; const a = fig.querySelector('.still'); const img = a.querySelector('img'); const mp4 = a.getAttribute('href');
    const v = make('video', { muted: true, loop: true, playsInline: true, controls: true, preload: 'none', poster: img.currentSrc || img.src, width: img.width, height: img.height }); v.setAttribute('aria-label', img.alt);
    if (fig.dataset.webm) v.append(make('source', { src: fig.dataset.webm, type: 'video/webm; codecs="av01.0.08M.08"' })); v.append(make('source', { src: mp4, type: 'video/mp4' }));
    if (fig.dataset.vtt) { const t = make('track', { kind: 'captions', srclang: fig.dataset.captions || 'en', label: 'Captions', src: fig.dataset.vtt }); v.append(t); follow(fig, v, t); }
    if ('sound' in fig.dataset) { const b = make('button', { type: 'button', className: 'hear', textContent: 'Sound on' }); b.onclick = () => { v.muted = !v.muted; b.textContent = v.muted ? 'Sound on' : 'Sound off'; if (!v.muted) v.play(); }; a.after(b); }
    a.before(v); v.addEventListener('playing', () => fig.classList.add('playing'), { once: true }); fig.video = v; if (asked) v.focus({ preventScroll: true }); return v;
  };
  // The words go along: in the talk below the film, whose list follows unless the reader is in it, or in a line below it. Never over the picture, where the bar is.
  const follow = (fig, v, t) => {
    const said = all('.talk li[data-at]', fig.closest('.scene') || make('p')); t.track.mode = 'hidden';
    if (said.length) { const list = said[0].parentNode; let was = null; v.addEventListener('timeupdate', () => { let on = null; for (const l of said) if (Number(l.dataset.at) <= v.currentTime) on = l; if (on === was) return; was = on; for (const l of said) l.classList.toggle('now', l === on); if (on && !list.matches(':hover,:focus')) list.scrollTo({ top: on.offsetTop - 60, behavior: calm ? 'auto' : 'smooth' }); }); return; }
    const top = !!fig.closest('.hero'); const line = fig.querySelector('.cue') || make('p', { className: 'cue', ariaHidden: 'true' }); if (!line.parentNode) fig.querySelector('.screen').after(line); const words = top ? line.lastElementChild : line;
    t.track.addEventListener('cuechange', () => { const c = t.track.activeCues && t.track.activeCues[0]; if (c) words.textContent = c.text; });
    if (top) v.addEventListener('loadedmetadata', () => { v.currentTime = Number(fig.dataset.from) || 0; }, { once: true });
  };
  for (const fig of all('.film')) {
    const a = fig.querySelector('.still'); const alone = !fig.closest('.shelf, .jobs') && !calm && !saving && seen;
    a.addEventListener('click', (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); fig.stopped = false; open(fig, true).play().catch(() => {}); });
    if (!seen) continue;
    if (alone) { fig.classList.add('auto'); new IntersectionObserver(([e]) => { if (e.isIntersecting) { const v = open(fig); if (!fig.stopped) v.play().catch(() => fig.classList.remove('auto')); } else if (fig.video && !fig.video.paused) { fig.ours = true; fig.video.pause(); } }, { threshold: 0.3 }).observe(fig.querySelector('.screen')); fig.addEventListener('pause', () => { if (!fig.ours) fig.stopped = true; fig.ours = false; }, true); fig.addEventListener('play', () => { fig.stopped = false; }, true); }
    else new IntersectionObserver(([e]) => { if (!e.isIntersecting && fig.video) fig.video.pause(); }).observe(fig);
  }

  // The hero's film lies in the water at first and rises while you scroll.
  const hero = document.querySelector('.hero .screen');
  if (hero && !calm && innerWidth > 700) { const rise = () => hero.style.setProperty('--tilt', `${Math.max(0, 9 * (1 - scrollY / 320)).toFixed(2)}deg`); rise(); addEventListener('scroll', rise, { passive: true }); }

  // Voices: one at a time, and the ring shows the sound that you hear.
  const ring = document.getElementById('ring');
  if (ring) {
    const g = ring.getContext('2d'); const names = all('.names a'); let sound = null; let ear = null; let data = null; let on = null; let going = 0;
    const draw = (live) => {
      const w = ring.width; const c = w / 2; g.clearRect(0, 0, w, w); if (live) ear.getByteTimeDomainData(data);
      for (const [r, swing, line, light] of [[0.3, 0.5, 5, 0.95], [0.365, 0.95, 2.5, 0.5], [0.43, 1.35, 1.5, 0.28]]) {
        g.beginPath(); for (let i = 0; i <= 360; i += 2) { const k = i % 360; const s = live ? (data[Math.floor((k < 180 ? k : 360 - k) * data.length / 181)] - 128) / 128 : Math.sin(k * Math.PI / 20) * 0.02; const q = w * r * (1 + s * swing * 0.42); const a = (i - 90) * Math.PI / 180; g[i ? 'lineTo' : 'moveTo'](c + Math.cos(a) * q, c + Math.sin(a) * q); }
        g.closePath(); g.lineWidth = line; g.strokeStyle = `rgba(139,224,255,${light})`; g.stroke();
      }
    };
    const loop = () => { if (!on) { going = 0; draw(false); return; } draw(true); going = requestAnimationFrame(loop); };
    const quiet = () => { if (on) { on.classList.remove('on'); on.removeAttribute('aria-current'); on = null; } if (sound) sound.pause(); };
    draw(false);
    for (const a of names) a.addEventListener('click', async (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); const again = on === a; quiet(); if (again) return;
      if (!sound) { sound = new Audio(); sound.addEventListener('ended', quiet); const X = window.AudioContext; if (X && !calm) { const x = new X(); ear = x.createAnalyser(); ear.fftSize = 1024; data = new Uint8Array(ear.fftSize / 2); x.createMediaElementSource(sound).connect(ear); ear.connect(x.destination); sound.ctx = x; } }
      if (sound.ctx) await sound.ctx.resume(); sound.src = a.href; on = a; a.classList.add('on'); a.setAttribute('aria-current', 'true'); sound.play().catch(quiet); if (ear && !going) loop();
    });
  }

  // The model of the memory: what is forgotten does not go along any more.
  const recall = document.getElementById('recall');
  if (recall) for (const li of all('[data-note]', recall)) {
    const b = make('button', { type: 'button', textContent: 'Forget' }); const name = li.querySelector('b').textContent; b.setAttribute('aria-label', `Forget: ${name}`);
    b.onclick = () => { const gone = li.classList.toggle('gone'); for (const p of all(`[data-for="${li.dataset.note}"]`, recall)) p.hidden = gone; b.textContent = gone ? 'Remember' : 'Forget'; b.setAttribute('aria-label', `${b.textContent}: ${name}`); recall.querySelector('[role=status]').textContent = gone ? 'Forgotten. The next job goes without it.' : 'Remembered again.'; }; li.append(b);
  }
})();
