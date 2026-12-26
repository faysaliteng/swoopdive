'use strict';
/** Node's `path` for both kinds of paths. */
function make(win, cwd) {
  const sep = win ? '\\' : '/'; const cut = win ? /[\\/]+/ : /\/+/; const isSep = (c) => c === '/' || (win && c === '\\');
  /** The root of a path ("/", "C:\", "\\server\share\", "C:" or "") and what comes after it. */
  const root = (p) => {
    if (!win) return p[0] === '/' ? ['/', p.replace(/^\/+/, '')] : ['', p]; const unc = /^[\\/]{2}([^\\/]+)[\\/]+([^\\/]+)[\\/]*/.exec(p); if (unc) return [`\\\\${unc[1]}\\${unc[2]}\\`, p.slice(unc[0].length)];
    const d = /^([a-zA-Z]:)([\\/]*)/.exec(p); if (d) return [d[1] + (d[2] ? '\\' : ''), p.slice(d[0].length)]; const s = /^[\\/]+/.exec(p); return s ? ['\\', p.slice(s[0].length)] : ['', p];
  };
  const isAbsolute = (p) => { const r = root(String(p))[0]; return win ? r.length > 0 && r !== '.' && /[\\]$/.test(r) : r === '/'; };
  const tidy = (rest, abs) => { const out = []; for (const x of rest.split(cut)) { if (!x || x === '.') continue; if (x === '..') { if (out.length && out[out.length - 1] !== '..') out.pop(); else if (!abs) out.push('..'); } else out.push(x); } return out.join(sep); };
  const check = (p) => { if (typeof p !== 'string') throw Object.assign(new TypeError(`The "path" argument must be of type string. Received ${p === null ? 'null' : typeof p}`), { code: 'ERR_INVALID_ARG_TYPE' }); return p; };
  const normalize = (p) => { check(p); if (!p) return '.'; const [r, rest] = root(p); const t = tidy(rest, /[\\/]$/.test(r)); const end = rest && isSep(p[p.length - 1]) && t ? sep : ''; return (r + t + end) || '.'; };
  const join = (...a) => { const l = a.map(check).filter(Boolean); let j = l.join(sep) || '.'; if (win && l.length && !/^[\\/]{2}[^\\/]/.test(l[0])) j = j.replace(/^[\\/]{2,}/, '\\'); return normalize(j); };
  const resolve = (...a) => {
    let at = ''; for (let i = a.length - 1; i >= -1; i--) { const p = i >= 0 ? check(a[i]) : cwd(); if (!p) continue; at = at ? p + sep + at : p; if (isAbsolute(p)) break; }
    const [r, rest] = root(at); const t = tidy(rest, true); return r + t || r;
  };
  const dirname = (p) => { check(p); const [r, rest] = root(p); const s = rest.replace(win ? /[\\/]+$/ : /\/+$/, ''); const i = Math.max(s.lastIndexOf('/'), win ? s.lastIndexOf('\\') : -1); return i < 0 ? r || '.' : r + s.slice(0, i).replace(win ? /[\\/]+$/ : /\/+$/, ''); };
  const basename = (p, ext) => { check(p); const s = root(p)[1].replace(win ? /[\\/]+$/ : /\/+$/, ''); const b = s.slice(Math.max(s.lastIndexOf('/'), win ? s.lastIndexOf('\\') : -1) + 1); return ext && b !== ext && b.endsWith(ext) ? b.slice(0, -ext.length) : b; };
  const extname = (p) => { const b = basename(p); const i = b.lastIndexOf('.'); return i <= 0 || /^\.+$/.test(b.slice(0, i + 1)) && i === b.length - 1 && b === '..' ? '' : b.slice(i); };
  const relative = (from, to) => { const a = resolve(from); const b = resolve(to); const same = (x, y) => (win ? x.toLowerCase() === y.toLowerCase() : x === y); if (same(a, b)) return ''; const [ra, sa] = root(a); const [rb, sb] = root(b); if (!same(ra, rb)) return b; const x = sa.split(sep).filter(Boolean); const y = sb.split(sep).filter(Boolean); let i = 0; while (i < x.length && i < y.length && same(x[i], y[i])) i++; return [...x.slice(i).map(() => '..'), ...y.slice(i)].join(sep); };
  const parse = (p) => { const base = basename(p); const ext = extname(p); const r = root(p)[0]; const d = dirname(p); return { root: r, dir: d === '.' && !p.startsWith('.') ? '' : d, base, ext, name: ext ? base.slice(0, -ext.length) : base }; };
  const format = (o) => { const d = o.dir || o.root || ''; const b = o.base || `${o.name || ''}${o.ext || ''}`; return !d ? b : d === o.root ? d + b : d + sep + b; };
  return { sep, delimiter: win ? ';' : ':', isAbsolute, normalize, join, resolve, dirname, basename, extname, relative, parse, format, toNamespacedPath: (p) => p };
}
module.exports = (win, cwd) => { const posix = make(false, () => (win ? '/' : cwd())); const win32 = make(true, () => (win ? cwd() : 'C:\\')); posix.posix = win32.posix = posix; posix.win32 = win32.win32 = win32; return win ? win32 : posix; };
