'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');
/** The user's own jobs, without an AI: each thing the page can ask for has a name of its own here, and nothing else can be asked. */
const OWN = ['list', 'get', 'read', 'save', 'copy', 'remove', 'run', 'goOn', 'tryStep', 'tryAll', 'example', 'practice', 'unpractise', 'back', 'choose', 'record', 'recordStop', 'keep', 'decided', 'eachRow', 'repair', 'inside', 'export', 'pick', 'look', 'unlock', 'accept', 'refuse', 'password', 'plan'];
const own = Object.fromEntries(OWN.map((action) => [action, (payload) => ipcRenderer.invoke('swoopdive', 'own', { ...(payload || {}), action })]));
contextBridge.exposeInMainWorld('swoopdive', {
  own,
  call: (op, payload) => ipcRenderer.invoke('swoopdive', String(op), payload || {}),
  /** Where a file lies that was dropped or pasted; '' when it lies nowhere. */
  pathOf: (file) => { try { return webUtils.getPathForFile(file) || ''; } catch (_) { return ''; } },
  on: (f) => { ipcRenderer.on('event', (_e, x) => f(x)); },
  sound: (samples) => { if (samples instanceof Float32Array) ipcRenderer.send('sound', samples); },
});
