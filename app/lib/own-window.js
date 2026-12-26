'use strict';
/**
 * What only the program with the windows can do for the jobs without an AI (own-host.js): the clipboard, a notification, the bin, choosing a file, the shortcuts of the jobs, their names in the menu,
 * and that a job which asks for something gets the window to ask in. Nothing here knows what is in a job.
 */
const path = require('path'); const os = require('os');
const MOST = 15; const FOLDERS = { downloads: 'downloads', desktop: 'desktop', documents: 'documents', pictures: 'pictures', movies: 'videos', music: 'music', home: 'home' };

/** `o`: electron, win() → the window, service(), show(page) brings the window with that page, ours(combo) → is it one of SwoopDive's own shortcuts?, taken(combo) → why it cannot be had, busy(f) runs a dialog, changed() → shortcuts and menus anew */
function createOwnWindow(o) {
  const { app, clipboard, dialog, Notification, shell } = o.electron; let jobs = []; let later = null; const host = () => o.service() && o.service().own;
  /** The names for the menu and the shortcuts, read again after every change. */
  function look() { const h = host(); try { jobs = h ? h.own.all().map((j) => ({ id: j.id, name: j.name, key: j.key || '' })) : []; } catch (_) { jobs = []; } }
  const run = (id, by) => o.service().call('own', { action: 'run', id, by }).then((r) => { if (r && !r.ok && !r.asks) o.tell({ kind: 'note', text: r.error }); });
  async function choose({ what }) {
    return o.busy(async () => {
      if (what === 'new') { const r = await dialog.showSaveDialog(o.win(), { title: 'A new file', defaultPath: path.join(app.getPath('documents'), 'list.csv') }); return r.canceled || !r.filePath ? { ok: true, none: true } : { ok: true, path: short(r.filePath) }; }
      const r = await dialog.showOpenDialog(o.win(), { title: what === 'folder' ? 'Choose a folder' : 'Choose a file', buttonLabel: 'Choose', properties: what === 'folder' ? ['openDirectory', 'createDirectory'] : ['openFile'] }); return r.canceled || !r.filePaths.length ? { ok: true, none: true } : { ok: true, path: short(r.filePaths[0]) };
    });
  }
  /** Job files: where to save one, and which to open. */
  const KIND = [{ name: 'Job files', extensions: ['akron'] }]; const saveJobs = ({ name }) => o.busy(async () => { const r = await dialog.showSaveDialog(o.win(), { title: 'Export', defaultPath: path.join(app.getPath('documents'), name), filters: KIND }); return r.canceled || !r.filePath ? { none: true } : { path: r.filePath }; }); const openJobs = () => o.busy(async () => { const r = await dialog.showOpenDialog(o.win(), { title: 'Import', buttonLabel: 'Open', filters: KIND, properties: ['openFile', 'multiSelections'] }); return r.canceled || !r.filePaths.length ? { none: true } : { paths: r.filePaths }; });
  /** As people read it: ~/Documents instead of the whole way to it. */
  const short = (p) => { const h = app.getPath('home'); return p === h ? '~' : p.startsWith(h + path.sep) ? `~${p.slice(h.length)}` : p; };
  return {
    options: {
      clipboard: { read: async () => clipboard.readText(), write: async (t) => { clipboard.writeText(String(t)); } }, trash: shell.trashItem ? (p) => shell.trashItem(p) : null, openFolder: (p) => shell.openPath(p), choose, saveJobs, openJobs, folders: (k) => { try { return FOLDERS[k] ? app.getPath(FOLDERS[k]) : ''; } catch (_) { return ''; } }, locale: () => app.getLocale() || 'en',
      notify: ({ title, text }) => { if (!Notification || !Notification.isSupported()) { if (shell.beep) shell.beep(); return; } // without the system's notifications it stands in the bar, and a sound says so
         const n = new Notification({ title, body: text, silent: false }); n.on('click', () => o.show('jobs')); n.show(); },
      /** A shortcut for a job: free, and not one of SwoopDive's own. '' is a yes. */
      ownKey: (combo) => (!combo ? '' : o.ours(combo) ? 'SwoopDive uses this shortcut itself.' : jobs.some((j) => j.key === combo) ? '' : o.taken(combo)),
    },
    look, keys: () => Object.fromEntries(jobs.filter((j) => j.key).map((j) => [j.key, () => run(j.id, 'key')])),
    menu: () => [{ label: 'Your jobs', submenu: [...jobs.slice(0, MOST).map((j) => ({ label: j.name.replace(/&/g, '&&'), enabled: !o.service().busy(), click: () => run(j.id, 'menu') })), ...(jobs.length ? [{ type: 'separator' }] : []), { label: jobs.length > MOST ? 'All of them…' : 'Your jobs…', click: () => o.show('jobs') }] }, host() && host().recording() ? { label: 'Stop recording', click: () => host().recordStop() } : { label: 'Record a job…', enabled: !o.service().busy(), click: () => o.record() }],
    /** Something about the jobs has changed, or one of them asks for a value. */
    event(e) { if (['own_ask', 'own_came'].includes(e.kind)) o.show('jobs'); if (e.kind === 'own_list' && !later) later = setTimeout(() => { later = null; look(); o.changed(); }, 50); },
    boot: () => (host() ? host().boot(os.uptime() * 1000) : Promise.resolve(0)),
  };
}
module.exports = { createOwnWindow };
