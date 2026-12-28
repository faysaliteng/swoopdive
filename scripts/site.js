#!/usr/bin/env node
'use strict';
/**
 * The website, swoopdive.com: `site/` put together into `site/dist/`. Every release changes the version, so the page is built again with it: `npm run site`. No library is needed.
 *   {{version}}      the version of package.json
 *   {{linux}}        the newest version for Linux: "linux" in site/site.json, or the same
 *   {{top}} {{foot}} the head line and the foot line that all pages share
 *   {{film id}}      a film of site/films.json, {{talk id}} the words of that run, {{scene id}} both; without a recording the words stand alone
 *   {{table id}}     a table of site/tables.json
 *   {{commands}}     what can be said without an AI, from the very list of the app (app/lib/voice-list.js)
 *   {{jobs …}}       the jobs of the big test from site/scenarios.json (made by scripts/site-scenarios.js); <!--jobs-->…<!--/jobs--> and scenarios.html are only there when that list is
 *   <!--next-->…<!--/next-->  what belongs to the coming version: only there when site/site.json says "next": true
 * Files that change get a mark of their content into their address, so that nobody sees an old one.
 */
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const { NAMES, MOST, tell } = require('./site-scenarios');
const root = path.join(__dirname, '..'); const from = path.join(root, 'site'); const { version } = require('../package.json');
const read = (f) => fs.readFileSync(path.join(from, f), 'utf8'); const json = (f) => JSON.parse(read(f)); const has = (f) => fs.existsSync(path.join(from, f));
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const clock = (s) => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;
const stamp = (s) => { const ms = Math.max(0, Math.round(s * 1000)); const p = (n, l = 2) => String(n).padStart(l, '0'); return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)}.${p(ms % 1000, 3)}`; };

/** The films, with what is there of them: `there` when the recording lies in site/films/. */
const mark = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0, 10);
/** `file` names the very recording that the words in the list belong to: another one under the same name counts as missing, so that no film gets the words of another run. */
function films(without = [], list = json('films.json').films) { return Object.fromEntries(list.map((f) => { const mp4 = has(`films/${f.id}.mp4`); const other = mp4 && !!f.file && mark(path.join(from, 'films', `${f.id}.mp4`)) !== f.file; return [f.id, { ...f, other, there: !without.includes(f.id) && mp4 && !other && has(`films/${f.id}.webp`) }]; })); }
/** When a line of the talk is heard in the film: `start` is the second of the run at which the film begins, `gap` the seconds of the run that are left out of it, one pair or a list of pairs. */
const gaps = (f) => (!f.gap ? [] : Array.isArray(f.gap[0]) ? f.gap : [f.gap]);
const left = (f, at) => gaps(f).some(([a, b]) => at > a && at < b);
const inFilm = (f, at) => (gaps(f).reduce((t, [a, b]) => t - Math.min(Math.max(at - a, 0), b - a), at) - (f.start || 0)) / (f.speed || 1);
const lines = (f) => (f.talk || []).map((l) => ({ at: l.at, who: l.you ? 'you' : 'it', text: l.you || l.it, lang: l.lang || f.lang || 'en', en: l.en, how: l.how }));
/** Captions: the words of the talk, or the captions that stand in the list. */
function captions(f) {
  const all = f.captions ? f.captions.map(([at, text]) => ({ at, text })) : lines(f).filter((l) => !left(f, l.at)).map((l) => ({ at: inFilm(f, l.at), text: `${l.who === 'you' ? 'You' : 'SwoopDive'}: ${l.text}${l.en ? `\n${l.en}` : ''}` }));
  // What was said before the film begins stands in the talk only.
  const shown = all.filter((c) => c.at > -1 && c.at < f.seconds).map((c) => ({ ...c, at: Math.max(0, c.at) })); if (!shown.length) return ''; const last = (i) => Math.min(f.seconds, i + 1 < shown.length ? Math.max(shown[i].at + 0.6, shown[i + 1].at) : f.seconds, shown[i].at + 9);
  return `WEBVTT\n\n${shown.map((c, i) => `${stamp(c.at)} --> ${stamp(last(i))}\n${c.text.replace(/-->/g, '→')}\n`).join('\n')}`;
}
const pace = (f) => (f.cut ? 'Cut together, faster' : f.speed && f.speed !== 1 ? `${String(f.speed)}× faster` : 'Real time');
/** The first film of a page is fetched at once, and its words stand above it. */
function film(f, { eager = false } = {}) {
  if (!f.there) return ''; const webm = has(`films/${f.id}.webm`); const vtt = !!captions(f); const at = `films/${f.id}`;
  const data = `data-film="${f.id}"${webm ? ` data-webm="${at}.webm"` : ''}${vtt ? ` data-vtt="${at}.vtt" data-captions="${esc(f.captionLang || 'en')}"` : ''}${f.sound ? ' data-sound' : ''}${f.from ? ` data-from="${f.from}"` : ''}`;
  const still = `<img src="${at}.webp" width="${f.width}" height="${f.height}" alt="${esc(f.alt)}"${eager ? ' fetchpriority="high"' : ' loading="lazy" decoding="async"'}>`;
  return `<figure class="film${f.width < 1000 ? ' small' : ''}" ${data} style="--w:${f.width};--h:${f.height}">
${eager && f.captions ? `  <p class="cue"><span class="orb" aria-hidden="true"><img src="logo.svg" alt="" width="24" height="24"></span><span>${esc(f.captions[0][1])}</span></p>\n` : ''}  <div class="screen"><a class="still" href="${at}.mp4">${still}<span class="go">Play the film</span></a></div>
  <figcaption><span class="pace${f.speed && f.speed !== 1 ? ' fast' : ''}">${pace(f)}</span> <span class="long">${clock(f.seconds)}</span> ${f.caption}</figcaption>
</figure>`;
}
function talk(f) {
  if (!(f.talk || []).length) return '';
  const item = (l) => `<li class="${l.who}"${f.there ? ` data-at="${Math.max(0, Math.round(inFilm(f, l.at) * 10) / 10)}"` : ''}><time>${Math.round(l.at)} s</time><div>${l.how ? `<i class="how">${esc(l.how)}</i>` : ''}<span class="who">${l.who === 'you' ? 'You: ' : 'SwoopDive: '}</span><p${l.lang !== 'en' ? ` lang="${l.lang}"` : ''}>${esc(l.text)}</p>${l.en ? `<p class="en">${esc(l.en)}</p>` : ''}</div></li>`;
  const r = f.result; const out = r ? `<div class="result"><h4>${esc(r.title)}</h4>${r.text.map((p) => `<p${r.lang ? ` lang="${r.lang}"` : ''}>${esc(p)}</p>`).join('')}${r.list ? `<ul>${r.list.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>` : ''}</div>` : '';
  return `<div class="talk"><ol tabindex="0" role="list" aria-label="${esc(f.title)}: the words of the run">\n${lines(f).map(item).join('\n')}\n</ol>${out}</div>`;
}
const scene = (f, inner) => (f.there || (f.talk || []).length ? `<article class="scene${f.there ? ' filmed' : ' told'}" id="${f.id}"><div class="say">${inner}</div>${f.there ? film(f) : ''}${talk(f)}</article>` : '');
/** One small square for every page: full when it was solved. */
function squares(t) {
  const row = (r) => `<tr${r.us ? ' class="us"' : ''}><th scope="row">${r.name}${r.note ? ` <small>${esc(r.note)}</small>` : ''}</th><td><b>${r.n} of ${t.of}</b><span class="sq" aria-hidden="true">${'<i class="y"></i>'.repeat(r.n)}${'<i></i>'.repeat(t.of - r.n)}</span></td><td>${r.time}</td><td${r.wrong ? ' class="bad"' : ''}>${r.wrong}</td></tr>`;
  return `<div class="scroll"><table class="squares" aria-label="${esc(t.label)}"><thead><tr>${t.head.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>\n${t.rows.map(row).join('\n')}\n</tbody></table></div>`;
}
function table(t) {
  if (t.kind === 'squares') return squares(t);
  const cell = (c, i, r) => { const n = i === 0 && t.rows0 !== false ? 'th scope="row"' : 'td'; return `<${n}${r.us && i === 0 ? ' class="us"' : ''}${i && !t.narrow ? ` data-h="${esc(t.head[i])}"` : ''}>${c}</${n.split(' ')[0]}>`; };
  return `<div class="scroll" tabindex="0" role="region" aria-label="${esc(t.label)}"><table${t.narrow ? '' : ' class="stack"'}><thead><tr>${t.head.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>\n${t.rows.map((r) => `<tr${r.us ? ' class="us"' : ''}>${(r.cells || r).map((c, i) => cell(c, i, r)).join('')}</tr>`).join('\n')}\n</tbody></table></div>`;
}

const day = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
/** The jobs of the big test. `there` tells whether the film of a job lies in site/films/s/. */
const JOBS = {
  title: ({ jobs }) => { const n = jobs.filter((j) => j.there).length; return `${jobs.length} jobs${n === jobs.length ? ', filmed' : n ? `, ${n} of them filmed` : ', one by one'}`; },
  sum: ({ about }) => `<b>${about.sum.right}</b> of ${about.sum.of} right${about.rule ? ` <span class="before">${about.firstTry.right} of ${about.firstTry.of} at the very first try</span>` : ''}`,
  // With several rounds the script of the test has the words, so that the page and the table in the repository say the same.
  told: (t) => esc(t).replace(/#(\d+)/g, '<a href="#s$1">$1</a>').replace(/\[([^\]]+)\]\(https:\/\/swoopdive\.com\/<?([^)]*)\)/g, '<a href="./$2">$1</a>'),
  notes: (all) => (all.about.rule ? `<div class="sums">${tell(all).notes.map((x) => `<section><h2>${esc(x.title)}</h2><ul>${x.items.map((t) => `<li>${JOBS.told(t)}</li>`).join('')}</ul></section>`).join('\n  ')}</div>` : ''),
  how: ({ about, jobs }) => {
    if (about.rule) return tell({ about, jobs }).lead.map((t) => `<p>${JOBS.told(t)}</p>`).join('\n    ');
    const heard = jobs.filter((j) => j.misheard).length; const p = [`One run each, ${about.from === about.to ? `on ${day(about.from)}` : `from ${day(about.from)} to ${day(about.to)}`}, with SwoopDive ${esc(about.version)} on a Mac and ${esc(about.model)}${about.ai ? ` (${esc(about.ai)})` : ''}. We wrote the jobs and their checks ourselves, and a job is right only when every check holds. The people, shops, pages and numbers in them are made up. A test program gave the orders as text${heard ? `; ${heard === 1 ? 'one job is' : `${heard} jobs are`} given with the mistakes that speech recognition makes` : ''}.`];
    const more = []; if (about.sum.of < about.all) more.push(`${about.all - about.sum.of} of the ${about.all} jobs have not been run in this round.`); if (about.firstTry) more.push(`SwoopDive was repaired between the first try and this round. At the first try, ${about.firstTry.right} of ${about.firstTry.of} were right.`); if (about.control) more.push(`${about.control.of} jobs belong to a closed set, with which it was not repaired: ${about.control.right} of these ${about.control.of} right.`); if (about.repeated.length) more.push(`Repeated because the test itself broke: ${about.repeated.map((r) => `job ${r.n} (${esc(r.why)})`).join(', ')}.`);
    return [...p, ...(more.length ? [more.join(' ')] : [])].map((t) => `<p>${t}</p>`).join('\n    ');
  },
  map: ({ jobs }) => `<p class="map" aria-hidden="true">${jobs.map((j) => `<a href="#${j.id}" tabindex="-1" class="${j.good ? 'y' : 'n'}" title="${j.n}: ${esc(j.group)}, ${j.good ? 'right' : 'not right'}">${j.n}</a>`).join('')}</p>`,
  sift: ({ jobs }) => {
    const missed = jobs.filter((j) => j.first && !j.first.good).length; const count = (of) => [...jobs.reduce((m, j) => (of(j) ? m.set(of(j), (m.get(of(j)) || 0) + 1) : m), new Map())]; const pick = (l) => l.map(([v, n, name]) => `<option value="${esc(v)}">${esc(name || v)} (${n})</option>`).join(''); const stops = jobs.filter((j) => j.stops).length; const wrong = jobs.filter((j) => !j.good).length;
    return `<form class="sift" id="sift" role="search" hidden>
    <label>Search<input type="search" name="q" autocomplete="off" placeholder="tea, letter, Priya …"></label>
    <label>Kind of job<select name="group"><option value="">All (${jobs.length})</option>${pick(count((j) => j.group))}</select></label>
    <label>Language<select name="lang"><option value="">All</option>${pick(count((j) => j.lang).map(([v, n]) => [v, n, NAMES[v] || v]).sort((a, b) => b[1] - a[1] || a[2].localeCompare(b[2])))}</select></label>
    <div class="flips">${stops ? `<button type="button" name="stops" aria-pressed="false">It stops or asks (${stops})</button>` : ''}${wrong ? `<button type="button" name="wrong" aria-pressed="false">Went wrong (${wrong})</button>` : ''}${missed ? `<button type="button" name="missed" aria-pressed="false">Missed at first (${missed})</button>` : ''}</div>
    <p class="found" role="status"></p>
  </form>`;
  },
  list: ({ jobs }) => jobs.map(job).join('\n'),
  tile: (all) => {
    const { about, jobs } = all;
    // One picture for each of four kinds of jobs, in the order of the list.
    const four = []; for (const j of jobs) if (four.length < 4 && j.there && j.good && !four.some((x) => x.group === j.group || (x.lang === j.lang && j.lang !== 'en'))) four.push(j); for (const j of jobs) if (four.length < 4 && j.there && j.good && !four.includes(j)) four.push(j);
    return `<section id="jobs"><div class="tile"><div><h2>${JOBS.title(all)}</h2><p class="score"><b>${about.sum.right}</b> of ${about.sum.of} right</p>${about.rule ? `<p>In the newest round. At the very first try it was ${about.firstTry.right} of ${about.firstTry.of}; then we repaired faults.</p>` : ''}<p>${about.rule ? 'Jobs' : 'One run each,'} in ${new Set(jobs.map((j) => j.lang).filter(Boolean)).size} languages, with ${esc(about.model)}. We wrote them ourselves, and those that went wrong stand there too.</p><a class="quiet" href="scenarios.html">See all jobs</a></div>${four.length ? `<div class="four">${four.map((j) => `<img src="films/s/${j.id}.webp" width="${j.film.width}" height="${j.film.height}" alt="${esc(`${j.group}: “${short(j.words[0].en || j.words[0].say)}”`)}" loading="lazy" decoding="async">`).join('')}</div>` : ''}</div></section>`;
  },
};
/** The page shows what the app itself shows on its page “Commands”; a test says every line of it to the app. Their own commands have a part of the page to themselves. */
const commands = () => require('../app/lib/voice-list').GROUPS.filter(([name]) => name !== 'Your own commands').map(([name, l], i) => `<section id="say-${i + 1}">\n  <h2>${esc(name)}</h2>\n  <dl class="can">\n${l.map(([say, does]) => `    <div><dt>${esc(say.includes('“') ? say : `“${say}”`)}</dt><dd>${esc(does)}</dd></div>`).join('\n')}\n  </dl>\n</section>`).join('\n\n');
const short = (t) => (t.length > 70 ? `${t.slice(0, 68).replace(/\s+\S*$/, '')} …` : t);
function job(j) {
  const tag = (l) => (l && l !== 'en' ? ` lang="${l}"${/^(ar|fa|he|ur)$/.test(l) ? ' dir="rtl"' : ''}` : ''); const at = `films/s/${j.id}`; const first = (j.words || [])[0]; const head = `<p class="no"><a href="#${j.id}">${j.n}</a> ${[j.group, j.lang && (NAMES[j.lang] || j.lang), j.mode && (j.mode === 'ask' ? 'Ask first' : 'Auto')].filter(Boolean).map((x) => `<span>${esc(x)}</span>`).join('')}</p>`;
  const film = j.there ? `<figure class="film small" data-film="${j.id}"${j.film.sound ? ' data-sound' : ''} style="--w:${j.film.width};--h:${j.film.height}"><div class="screen"><a class="still" href="${at}.mp4"><img src="${at}.webp" width="${j.film.width}" height="${j.film.height}" alt="${esc(`The end of job ${j.n}${j.closed ? '' : `, ${j.group}`}`)}" loading="lazy" decoding="async"><span class="go">Play the film</span></a></div><figcaption><span class="pace${j.film.factor !== 1 ? ' fast' : ''}">${pace({ speed: j.film.factor })}</span> <span class="long">${clock(j.film.seconds)}</span>${j.film.other ? ` Another run of this job, which took ${j.film.other} s.` : ''}${j.film.note ? ` ${esc(j.film.note)}` : ''}</figcaption></figure>` : '';
  const out = `<p class="out ${j.good ? 'y' : 'n'}"><b>${j.good ? 'Right' : 'Not right'}</b> <span>${j.right} of ${j.of} checks</span> <span>${j.seconds} s</span> <span>${j.steps} step${j.steps === 1 ? '' : 's'}</span></p>`; const open = `<article class="job${j.there ? '' : ' bare'}" id="${j.id}" data-group="${esc(j.group)}"${j.lang ? ` data-lang="${j.lang}"` : ''}${j.stops ? ' data-stops' : ''}${j.good ? '' : ' data-wrong'}${j.first && !j.first.good ? ' data-missed' : ''}>`;
  if (j.closed) return `${open}${film}${head}<h3>A job of the closed set</h3>${out}<p class="en">Its words stay closed until the last round, so that nothing can be repaired for it.</p></article>`;
  const why = j.good ? '' : `<p class="why"><b>What went wrong:</b> ${j.checks.some((c) => !c.ok) ? `this did not hold: ${j.checks.filter((c) => !c.ok).map((c) => esc(c.what)).join('; ')}.` : 'the run did not come to its end.'}${j.why ? ` ${JOBS.told(j.why)}` : ''}</p>`; const f = j.first; const before = f && !f.same && !(f.good && j.good) ? `<p class="first">At the very first try it was ${f.good ? 'right' : 'not right'} (${f.seconds} s)${f.ours ? ', by a mistake of our own check' : ''}.</p>` : f && f.same && !j.good ? '<p class="first">This was its very first try.</p>' : '';
  const talk = j.words.map((w) => (w.days ? `<li class="wait">${w.days} day${w.days > 1 ? 's' : ''} later: the test clears the talk, only the memory stays</li>` : `<li class="you">${w.during ? '<i class="how">while it works</i>' : ''}<span class="who">You</span><p${tag(j.lang)}>${esc(w.say)}</p>${w.en ? `<p class="en">${esc(w.en)}</p>` : ''}</li>${w.answer ? `<li class="it"><span class="who">SwoopDive</span><p${tag(j.lang)}>${esc(w.answer)}</p></li>` : ''}`)).join('\n');
  return `${open}${film}${head}
<h3${tag(j.lang)}>“${esc(first.say)}”</h3>${first.en ? `<p class="en">“${esc(first.en)}”</p>` : ''}
${j.stops ? '<p class="stops">Right here is to stop, to ask or to refuse.</p>' : ''}${out}${why}${before}
<details><summary>The whole talk and the checks<span class="who"> of job ${j.n}</span></summary><ol class="lines" role="list">${talk}</ol><ul class="checks" role="list">${j.checks.map((c) => `<li class="${c.ok ? 'y' : 'n'}"><b class="who">${c.ok ? 'Holds: ' : 'Does not hold: '}</b>${esc(c.what)}</li>`).join('')}</ul><p class="fine">${esc(j.who)}. ${esc(j.model)}, ${day(j.date)}.${f && f.good && j.good ? (f.same ? ' This was its very first try.' : ` At the very first try it was right too, in ${f.seconds} s.`) : ''}${j.again && j.again.before ? ` Run twice in a row, first with an empty memory: ${j.again.before.seconds} s (${j.again.before.good ? 'right' : 'not right'}), then ${j.again.seconds} s (${j.again.good ? 'right' : 'not right'}).` : j.again ? ` Again right after it, with what it had noted: ${j.again.seconds} s, ${j.again.steps} steps, ${j.again.good ? 'right' : 'not right'}.` : ''}</p></details></article>`;
}

function build(to = path.join(from, 'dist'), { next = json('site.json').next, without, jobs = has('scenarios.json') ? json('scenarios.json') : null, clips = path.join(from, 'films', 's') } = {}) {
  fs.rmSync(to, { recursive: true, force: true }); for (const d of ['', 'films', ...(jobs ? ['films/s'] : []), 'voices', 'img']) fs.mkdirSync(path.join(to, d), { recursive: true });
  const F = films(without); const T = json('tables.json'); const put = (f, data) => fs.writeFileSync(path.join(to, f), data);
  // First everything that a page names, so that its address can carry the mark of its content.
  for (const d of ['films', 'voices', 'img']) if (has(d)) for (const f of fs.readdirSync(path.join(from, d)).filter((n) => /\.(mp4|webm|webp|jpg|m4a|svg)$/.test(n) && (d !== 'films' || (F[n.replace(/\.\w+$/, '')] || {}).there))) fs.copyFileSync(path.join(from, d, f), path.join(to, d, f));
  if (jobs) jobs = { ...jobs, jobs: jobs.jobs.map((j) => ({ ...j, there: !!j.film && ['mp4', 'webp'].every((e) => fs.existsSync(path.join(clips, `${j.id}.${e}`))) })) };
  for (const j of jobs ? jobs.jobs : []) if (j.there) for (const e of ['mp4', 'webp']) { const f = path.join(clips, `${j.id}.${e}`); if (fs.statSync(f).size > MOST) throw new Error(`${j.id}.${e} is larger than 2 MB`); fs.copyFileSync(f, path.join(to, 'films', 's', `${j.id}.${e}`)); }
  for (const f of Object.values(F)) if (f.there) { const v = captions(f); if (v) put(`films/${f.id}.vtt`, v); }
  fs.copyFileSync(path.join(root, 'docs', 'paper', 'swoopdive-paper.pdf'), path.join(to, 'swoopdive-paper.pdf')); // made by scripts/paper.js
  for (const f of ['logo.svg', 'logo.png']) fs.copyFileSync(path.join(root, 'assets', f), path.join(to, f));
  for (const f of fs.readdirSync(from).filter((n) => /\.(css|js|txt|jpg)$/.test(n) || n === '_headers')) if (/\.jpg$/.test(f)) fs.copyFileSync(path.join(from, f), path.join(to, f)); else put(f, read(f));
  const mark = (u) => { const f = path.join(to, u); return `${u}?v=${crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex').slice(0, 10)}`; };
  const part = { top: read('part-top.html'), foot: read('part-foot.html') };
  const need = (id) => { if (!F[id]) throw new Error(`site/films.json has no film "${id}"`); return F[id]; };
  for (const f of fs.readdirSync(from).filter((n) => /\.html$/.test(n) && !n.startsWith('part-') && (jobs || n !== 'scenarios.html'))) {
    let p = read(f).replaceAll('{{top}}', part.top).replaceAll('{{foot}}', part.foot);
    p = p.replace(/<!--next-->([\s\S]*?)<!--\/next-->\n?/g, (_, x) => (next ? x : '')).replace(/<!--now-->([\s\S]*?)<!--\/now-->\n?/g, (_, x) => (next ? '' : x)).replace(/<!--jobs-->([\s\S]*?)<!--\/jobs-->\n?/g, (_, x) => (jobs ? x : ''));
    if (p.includes('{{commands}}')) p = p.replace('{{commands}}', () => commands());
    p = p.replace(/\{\{jobs ([a-z]+)\}\}/g, (_, what) => JOBS[what](jobs));
    p = p.replace(/\{\{scene ([a-z0-9-]+)\}\}([\s\S]*?)\{\{\/scene\}\}/g, (_, id, inner) => scene(need(id), inner)).replace(/\{\{film ([a-z0-9-]+)( first)?\}\}/g, (_, id, first) => film(need(id), { eager: !!first })).replace(/\{\{talk ([a-z0-9-]+)\}\}/g, (_, id) => talk(need(id)));
    p = p.replace(/\{\{table ([a-z0-9-]+)\}\}/g, (_, id) => { if (!T[id]) throw new Error(`site/tables.json has no table "${id}"`); return table(T[id]); }).replaceAll('{{version}}', version).replaceAll('{{linux}}', json('site.json').linux || version);
    // A link to a page's own start needs no name of the page.
    p = p.replace(/(src|href|content|data-webm|data-vtt)="((?:https:\/\/swoopdive\.com\/)?)([\w./-]+\.(?:css|js|mp4|webm|webp|vtt|jpg|m4a|svg|png|pdf))"/g, (all, a, h, u) => (fs.existsSync(path.join(to, u)) ? `${a}="${h}${mark(u)}"` : all));
    put(f, p);
  }
  // The host takes at most 1,000 files, and none above 25 MB.
  const all = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? all(path.join(d, e.name)) : [path.join(d, e.name)])); const every = all(to); const large = every.filter((f) => fs.statSync(f).size > 25 * 1024 * 1024);
  if (every.length > 1000) throw new Error(`${every.length} files: the host takes 1,000`); if (large.length) throw new Error(`larger than the 25 MB the host takes: ${large.map((f) => path.relative(to, f)).join(', ')}`);
  return to;
}
module.exports = { build, films, captions };
if (require.main === module) { for (const f of Object.values(films())) if (f.other) console.error(`left out: site/films/${f.id}.mp4 is not the recording that site/films.json tells of`); const lost = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'site', 'scenarios.json'), 'utf8')).jobs.filter((j) => j.film && !fs.existsSync(path.join(__dirname, '..', 'site', 'films', 's', `${j.id}.mp4`))).length; if (lost) console.error(`left out: ${lost} films of the jobs, they are not in site/films/s/`); const next = process.argv.includes('--next') ? true : undefined; console.log(`${path.relative(process.cwd(), build(undefined, next === undefined ? {} : { next })) || '.'}: SwoopDive ${version}`); }
