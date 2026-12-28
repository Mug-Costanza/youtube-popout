// The few things the app's own window may ask for.
const { contextBridge, ipcRenderer } = require('electron');
const CALLS = ['search', 'play', 'do', 'panel', 'resize', 'set', 'ready', 'hints', 'warm', 'move', 'sounds', 'folder', 'extension', 'log', 'open'];
contextBridge.exposeInMainWorld('popout', {
  call: (name, ...args) => (CALLS.includes(name) ? ipcRenderer.invoke(name, ...args) : Promise.reject(new Error('no such call'))),
  on: (listener) => { ipcRenderer.on('news', (_e, name, value) => listener(name, value)); },
});
