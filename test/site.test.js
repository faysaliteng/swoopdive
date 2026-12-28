'use strict';
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const os = require('os'); const path = require('path');
const { build, films, captions } = require('../scripts/site'); const { version } = require('../package.json'); const ROOT = path.join(__dirname, '..'); const site = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'site', f), 'utf8'));

/** Builds the site into a place of its own, hands it over, and takes it away again. */
const built = (options, look) => { const home = fs.mkdtempSync(path.join(os.tmpdir(), 'site-')); try { const dir = build(path.join(home, 'out'), options); const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8'); look(dir, read, fs.readdirSync(dir).filter((f) => /\.html$/.test(f))); } finally { fs.rmSync(home, { recursive: true, force: true }); } };
/** Every link of every page leads to something: a file that is there, and in it the place that is named. */
const links = (dir, read, pages) => {
  const missing = []; const ids = Object.fromEntries(pages.map((p) => [p, new Set([...read(p).matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]))]));
  for (const p of pages) for (const [, u] of read(p).matchAll(/\b(?:src|href|poster|data-webm|data-vtt)="([^"]+)"/g)) {
    if (/^(?:https:\/\/|mailto:)/.test(u)) continue; const [, file, , id] = /^([^?#]*)(\?[^#]*)?(?:#(.*))?$/.exec(u); const to = file === '' ? p : file === './' ? 'index.html' : file;
    if (!fs.existsSync(path.join(dir, to))) missing.push(`${p}: ${u}`); else if (id && !(ids[to] && ids[to].has(id))) missing.push(`${p}: ${u}`);
  }
  return missing;
};

test('the website is built with the version of the package, and no link in it is dead', () => built({}, (dir, read, pages) => {
  const page = read('index.html'); for (const f of ['index.html', 'privacy.html', 'support.html', 'languages.html', 'assist.html', 'safety.html', 'windows.html', 'first-steps.html', 'skills.html', 'voice-commands.html', 'story.html', 'films.html', 'paper.html']) assert.ok(pages.includes(f), f); for (const [, l] of require('../app/lib/voice-list').GROUPS.slice(0, -1)) for (const [say] of l) assert.ok(read('voice-commands.html').includes(say.replace(/&/g, '&amp;')), say);
  for (const f of fs.readdirSync(dir).filter((n) => /\.(html|css|js)$/.test(n))) assert.ok(!/\{\{|<!--\/?(?:next|now)-->/.test(read(f)), f);
  assert.deepEqual(links(dir, read, pages), []);
  // The pages for privacy and help, whose addresses stand in the app and at the Microsoft Store, work without any script.
  for (const f of ['privacy.html', 'support.html']) { assert.ok(page.includes(`href="${f}"`), f); assert.ok(!/<script/.test(read(f)), f); } assert.ok(read('support.html').includes('id="report"'));
  for (const f of ['mac-arm64.dmg', 'mac-x64.dmg']) assert.ok(page.includes(`/releases/download/v${version}/SwoopDive-${version}-${f}"`), f);
  assert.ok(page.includes('data-file="store" data-own="store" href="https://apps.microsoft.com/detail/9PF7ZT6XZHSL"')); const steps = read('first-steps.html'); for (const f of [`SwoopDive-${version}-win-x64.exe`, `SwoopDive-${version}-win-arm64.exe`, 'SwoopDive-certificate.cer']) assert.ok(steps.includes(`/releases/download/v${version}/${f}"`), f);
  // The installer is signed with a certificate of our own: it is offered only where that is explained, with its fingerprint.
  const print = require('crypto').createHash('sha256').update(fs.readFileSync(path.join(ROOT, 'assets', 'SwoopDive-certificate.cer'))).digest('hex').toUpperCase(); assert.ok(steps.includes(print) && fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8').includes(print)); for (const f of fs.readdirSync(dir).filter((n) => /\.(html|js)$/.test(n) && !['first-steps.html', 'index.html'].includes(n))) assert.ok(!/\.exe\b/.test(read(f)), f); /* the installer is offered on the start page too, always with the certificate and the way to install both */ const tile = /<li data-card="windows">[\s\S]*?<\/li>/.exec(page)[0]; for (const f of [`SwoopDive-${version}-win-x64.exe`, `SwoopDive-${version}-win-arm64.exe`, 'SwoopDive-certificate.cer', 'first-steps.html#windows']) assert.ok(tile.includes(f), f); assert.equal((page.match(/\.exe\b/g) || []).length, 2);
  for (const id of ['how', 'films', 'compare', 'download']) assert.ok(page.includes(`id="${id}"`), id);
}));

test('nothing is loaded from other places, and no two things on a page have one name', () => built({ next: true }, (dir, read, pages) => {
  for (const p of pages) {
    for (const [, u] of read(p).matchAll(/<(?:script|img|video|source|track|link rel="(?:icon|stylesheet|apple-touch-icon)")[^>]*?(?:src|href)="([^"]+)"/g)) assert.ok(!/^(?:https?:)?\/\//.test(u), u);
    assert.ok(!/<script(?![^>]*\bsrc=)|\son[a-z]+="/.test(read(p)), `${p}: a script inside the page, which the host's rules forbid`);
    const ids = [...read(p).matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]); assert.equal(new Set(ids).size, ids.length, p);
    for (const [img] of read(p).matchAll(/<img[^>]*>/g)) assert.ok(/\salt="/.test(img) && /\swidth="\d+"/.test(img) && /\sheight="\d+"/.test(img), img);
  }
  assert.ok(!/url\((?!#)|@import|@font-face/.test(read('style.css')), 'style.css loads something'); assert.deepEqual([...read('page.js').matchAll(/https:\/\/[a-z.]+/g)].map((m) => m[0]).filter((u) => !/^https:\/\/(?:api\.)?github\.com$/.test(u)), []);
}));

test('the list of films is in order', () => {
  const F = Object.values(films()); const page = fs.readdirSync(path.join(ROOT, 'site')).filter((f) => /\.html$/.test(f)).map((f) => fs.readFileSync(path.join(ROOT, 'site', f), 'utf8')).join('\n'); assert.equal(new Set(site('films.json').films.map((f) => f.id)).size, site('films.json').films.length);
  for (const f of F) {
    assert.match(f.id, /^[a-z0-9-]+$/); for (const k of ['title', 'alt', 'caption', 'made']) assert.ok(f[k], `${f.id}: ${k}`); assert.ok(new RegExp(`\\{\\{(?:film|scene|talk) ${f.id}[ }]`).test(page), `${f.id} is on no page`); assert.ok(!f.speed || f.speed >= 1, f.id);
    assert.ok(!/\b(?:\d[ -]?){12,}\b/.test(JSON.stringify(f.talk || [])), `${f.id}: a whole card number`); assert.ok(!/pass ?word|पासवर्ड|পাসওয়ার্ড/i.test(JSON.stringify(f.talk || [])), `${f.id}: a password`);
    for (let i = 1; i < (f.talk || []).length; i++) assert.ok(f.talk[i].at >= f.talk[i - 1].at, `${f.id}: ${f.talk[i].at}`);
    if (!f.there) continue; const size = (e) => fs.statSync(path.join(ROOT, 'site', 'films', `${f.id}.${e}`)).size; const newer = fs.existsSync(path.join(ROOT, 'site', 'films', `${f.id}.webm`));
    assert.ok(f.width > 300 && f.height > 200 && f.seconds > 1, `${f.id}: width, height and seconds belong into the list`); assert.ok(size('mp4') < 6 * 1024 * 1024, `${f.id}: ${size('mp4')}`); assert.ok(size('webp') < 90 * 1024, `${f.id}: its picture`); if (newer) assert.ok(size('webm') < size('mp4'), `${f.id}: the newer format is larger`);
    const v = captions(f); assert.match(v, /^WEBVTT\n\n/, f.id); const t = [...v.matchAll(/(\d+):(\d+):([\d.]+) --> (\d+):(\d+):([\d.]+)/g)].map((m) => [m[1] * 3600 + m[2] * 60 + +m[3], m[4] * 3600 + m[5] * 60 + +m[6]]); t.forEach(([a, b], i) => assert.ok(a < b && b <= f.seconds + 0.01 && (!i || a >= t[i - 1][0]), `${f.id}: ${a} to ${b}`));
  }
  assert.ok(F.some((f) => f.there), 'no film at all');
});

test('a film never carries the words of another run', () => {
  const one = Object.values(films()).find((x) => x.there); const now = films([], [{ ...one, file: '0000000000' }])[one.id]; assert.equal(now.there, false); assert.equal(now.other, true); assert.equal(films([], [{ ...one, file: undefined }])[one.id].there, true);
});

test('captions leave out what was said before the film, and in the seconds that are cut out of it', () => {
  const v = captions({ seconds: 20, start: 10, speed: 2, gap: [20, 30], talk: [{ at: 3, you: 'before' }, { at: 12, you: 'first' }, { at: 25, you: 'in the gap' }, { at: 32, it: 'after' }] });
  assert.ok(!/before|in the gap/.test(v), v); assert.match(v, /00:00:01\.000 --> 00:00:06\.000\nYou: first/); assert.match(v, /00:00:06\.000 --> .*\nSwoopDive: after/);
  const two = captions({ seconds: 20, start: 10, gap: [[12, 14], [20, 25]], talk: [{ at: 11, you: 'first' }, { at: 13, you: 'in a gap' }, { at: 16, it: 'between' }, { at: 24, you: 'in a gap' }, { at: 30, it: 'after both' }] });
  assert.ok(!/in a gap/.test(two), two); assert.match(two, /00:00:04\.000 --> 00:00:13\.000\nSwoopDive: between/); assert.match(two, /00:00:13\.000 --> .*\nSwoopDive: after both/);
});

test('a film says how fast it is shown, and the page is whole without any film', () => {
  built({}, (dir, read, pages) => { const whole = pages.map(read).join('\n'); for (const f of Object.values(films())) if (f.there) { const cut = whole.split(`data-film="${f.id}"`)[1].split('</figure>')[0]; assert.ok(cut.includes(f.cut ? '>Cut together, faster<' : f.speed > 1 ? `>${f.speed}× faster<` : '>Real time<'), f.id); assert.ok(fs.existsSync(path.join(dir, 'films', `${f.id}.vtt`)), f.id); } });
  built({ without: site('films.json').films.map((f) => f.id), jobs: null }, (dir, read, pages) => {
    const page = pages.map(read).join('\n'); assert.deepEqual(links(dir, read, pages), []); assert.ok(!page.includes('data-film=')); assert.deepEqual(fs.readdirSync(path.join(dir, 'films')), []);
    for (const f of site('films.json').films.filter((x) => (x.talk || []).length)) { assert.ok(page.includes(`id="${f.id}"`), f.id); assert.ok(page.includes('Checked'), f.id); } for (const f of site('films.json').films.filter((x) => x.id !== 'voice' && !(x.talk || []).length)) assert.ok(!new RegExp(`<article[^>]* id="${f.id}"`).test(page), `${f.id} has nothing to show`);
  });
});

test('what belongs to the next version is hidden by one switch', () => {
  assert.equal(site('site.json').next, true); const NEXT = ['files', 'standby'];
  built({ next: false }, (dir, read) => { for (const id of NEXT) assert.ok(!read('index.html').includes(`id="${id}"`), id); });
  built({ next: true }, (dir, read, pages) => { for (const id of NEXT) assert.ok(read('index.html').includes(`id="${id}"`), id); assert.deepEqual(links(dir, read, pages), []); });
});

test('the start page is light, and every file is small enough for the host', () => built({}, (dir, read) => {
  let sum = 0; const page = read('index.html'); const seen = new Set(['index.html', ...[...page.matchAll(/\b(?:src|href)="([\w./-]+\.(?:css|js|webp|svg|png|jpg))(?:\?[^"]*)?"/g)].map((m) => m[1])]); for (const f of seen) sum += fs.statSync(path.join(dir, f)).size;
  assert.ok(sum < 500 * 1024, `${Math.round(sum / 1024)} KB`);
  const all = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? all(path.join(d, e.name)) : [path.join(d, e.name)])); for (const f of all(dir)) assert.ok(fs.statSync(f).size < 25 * 1024 * 1024, f);
}));

test('the numbers of the tables are those of the README', () => {
  const rows = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8').split('\n').map((l) => l.trim()).filter((l) => /^\|/.test(l)).map((l) => l.replace(/\*\*/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')); const T = site('tables.json');
  const stands = (...parts) => assert.ok(rows.some((r) => parts.every((p) => r.includes(p))), parts.join(' / '));
  for (const r of T.draw26.rows) if (r.name !== 'ChatGPT Skydive') stands(r.name, `| ${r.n}`, /^\d/.test(r.time) ? r.time : 'stopped by itself', `| ${r.wrong}`); else stands('25 of 26', '251', '7');
  for (const [ai, , solved, , wrong] of T.pages30.rows) stands(ai, 'f100-12140662', solved, `| ${wrong} |`); for (const [language, a, b] of T.heard.rows) stands(`| ${language} | ${a.replace(/<\/?b>/g, '')} | ${b.replace(/<\/?b>/g, '')} |`); for (const [, ...n] of T.jobs.rows.slice(0, 7)) stands(...n.map((x) => x.replace(/<\/?b>/g, '')));
});

test('the pages say nothing that does not hold', () => built({ next: true }, (dir, read, pages) => {
  for (const p of pages) { const t = read(p).replace(/<div class="jobs"[\s\S]*<p class="none"/, '').replace(/<[^>]+>/g, ' '); assert.ok(!/undetect|no ban|never banned|100 ?%|guaranteed|number one|#1\b/i.test(t), p); assert.match(t, /not affiliated with OpenAI/, p); }
}));

test('README: every download button goes to a file of this version, and every picture is there', () => {
  const root = path.join(__dirname, '..'); const t = fs.readFileSync(path.join(root, 'README.md'), 'utf8'); const v = require('../package.json').version;
  const files = [...new Set([...t.matchAll(/releases\/download\/v[\d.]+\/SwoopDive-[\w.-]+/g)].map((m) => m[0]))]; const kinds = ['mac-arm64.dmg', 'mac-x64.dmg', 'win-x64.exe', 'win-arm64.exe', 'linux-amd64.deb', 'linux-arm64.deb', 'linux-x86_64.AppImage', 'linux-arm64.AppImage'];
  assert.deepEqual(files.sort(), kinds.map((k) => `releases/download/v${v}/SwoopDive-${v}-${k}`).sort()); const pics = [...t.matchAll(/src="(assets\/[^"]+)"/g)].map((m) => m[1]); assert.ok(pics.length > 30); for (const f of pics) assert.ok(fs.existsSync(path.join(root, f)), f);
});
